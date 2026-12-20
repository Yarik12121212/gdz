import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

const origin = "https://yarik12121212.github.io";
const url = "https://gdz.example.workers.dev/api/chat";
const question = { role: "user", content: "Что такое ток?" };
const headers = { origin, "Content-Type": "application/json" };
const post = (messages, env = {}) => worker.fetch(new Request(url, {
    method: "POST", headers, body: JSON.stringify({ messages })
}), env);

test("allow GitHub preflight and reject other origins", async () => {
    const preflight = await worker.fetch(new Request(url, { method: "OPTIONS", headers }));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
    const denied = await worker.fetch(new Request(url, { headers: { origin: "https://example.org" } }));
    assert.equal(denied.status, 403);
});

test("reject invalid roles and oversized messages before inference", async () => {
    for (const messages of [[], [question, question], [{ ...question, role: "system" }],
        [{ ...question, content: "a".repeat(1001) }]]) {
        assert.equal((await post(messages)).status, 400);
    }
    assert.equal((await post([{ ...question, content: "x".repeat(17000) }])).status, 413);
});

test("pass validated context to AI and stream the answer", async () => {
    const messages = [question, { role: "assistant", content: "Движение зарядов." }, question];
    const sse = 'data: {"response":"Ответ"}\n\ndata: [DONE]\n\n';
    let params;
    const response = await post(messages, {
        CHAT_LIMIT: { limit: async () => ({ success: true }) },
        AI: { run: async (_, input) => {
            params = input;
            return new Response(sse).body;
        } }
    });
    assert.equal(response.status, 200);
    assert.equal(params.stream, true);
    assert.equal(params.messages[0].role, "system");
    assert.deepEqual(params.messages.slice(1), messages);
    assert.equal(await response.text(), sse);
});

test("report rate limit and service failure", async () => {
    for (const success of [false, true]) {
        const response = await post([question], {
            CHAT_LIMIT: { limit: async () => ({ success }) },
            AI: { run: async () => { throw new Error("unavailable"); } }
        });
        assert.equal(response.status, success ? 503 : 429);
    }
});

const assist = (data, response) => worker.fetch(new Request(url, {
    method: "POST", headers, body: JSON.stringify(data)
}), {
    CHAT_LIMIT: { limit: async () => ({ success: true }) },
    AI: { run: async () => ({ response }) }
});

test("reader only returns examples from the passage, with explanations", async () => {
    const task = {task: "analyze", quote: "Словно птица в клетке"};
    const example = {name: "Сравнение", quote: "Словно птица", explanation: "Союз вводит сравнение."};
    for (const output of [{devices: [example, {...example, quote: "как зверь"}]},
        JSON.stringify({devices: [example, {...example, explanation: ""}]})]) {
        assert.deepEqual(await (await assist(task, output)).json(), {devices: [example]});
    }
    assert.deepEqual(await (await assist(task, {devices: []})).json(), {devices: []});
});

test("reader revisions and input limits are independent from chat", async () => {
    const task = {task: "revise", quote: "Словно птица", note: "Сравненее."};
    assert.deepEqual(await (await assist(task, "Сравнение.")).json(), {revision:"Сравнение."});
    for (const changes of [{task:"other"}, {quote:" "}, {quote:"a".repeat(3001)}, {note:""}, {note:"a".repeat(1601)}]) {
        assert.equal((await assist({...task, ...changes})).status, 400);
    }
});

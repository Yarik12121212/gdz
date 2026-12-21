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
    const output = "Сравнение | «Словно птица» | Союз вводит сравнение.\nЭпитет | как зверь | Выдумано.\nМетафора | птица | ";
    assert.deepEqual(await (await assist(task, output)).json(), {devices: [example]});
    assert.deepEqual(await (await assist(task, "НЕТ")).json(), {devices: []});
});

test("reader revisions and input limits are independent from chat", async () => {
    const task = {task: "revise", quote: "Словно птица", note: "Сравненее."};
    assert.deepEqual(await (await assist(task, "Сравнение.")).json(), {revision:"Сравнение."});
    for (const changes of [{task:"other"}, {quote:" "}, {quote:"a".repeat(3001)}, {note:""}, {note:"a".repeat(1601)}]) {
        assert.equal((await assist({...task, ...changes})).status, 400);
    }
});

test("rewrite validates mode and preserves original on invalid AI results", async () => {
    const data = {task: "rewrite", question: "Что такое рынок?", answer: "Система обмена товарами и услугами."};
    for (const [mode, output] of [
        ["shorten", "Система обмена."],
        ["expand", "Это система отношений, в которой покупатели и продавцы обмениваются товарами и услугами."],
        ["rephrase", "Рынок объединяет покупателей и продавцов."]
    ]) {
        const task = {...data, mode};
        assert.deepEqual(await (await assist(task, output)).json(), {answer: output});
        assert.equal((await assist(task, data.answer)).status, 502);
    }
    assert.equal((await assist({...data, mode: "bad"})).status, 400);
    assert.equal((await assist({...data, mode: "expand"}, "Мало.")).status, 502);
    assert.equal((await assist({...data, mode: "shorten"}, data.answer.repeat(2))).status, 502);
});
test("book questions use only the supplied passage and reject blank questions",async()=>{
    const ask=question=>worker.fetch(new Request(url,{method:"POST",headers,body:JSON.stringify({
        task:"book-question",quote:"На улице было жарко.",book:"Роман",question
    })}),{CHAT_LIMIT:{limit:async()=>({success:true})},AI:{run:async (_,params)=>{
        assert.equal(JSON.parse(params.messages[1].content).quote,"На улице было жарко.");
        return {response:"Жарко."};
    }}});
    assert.equal((await ask(" ")).status,400);
    assert.deepEqual(await (await ask("Какая погода?")).json(),{answer:"Жарко."});
});
test("reader sends the end of 20,000 Cyrillic characters to both AI actions",async()=>{
    const quote="Текст ".repeat(3331)+"Словно птица в";
    assert.equal(quote.length,20000);
    for(const task of ["book-question","analyze"]){
        const data={task,quote,book:"Книга",question:"Какое сравнение в конце?"};
        const response=await worker.fetch(new Request(url,{method:"POST",headers,body:JSON.stringify(data)}),{
            CHAT_LIMIT:{limit:async()=>({success:true})},
            AI:{run:async(_,params)=>{
                assert.ok(params.messages[1].content.includes(quote));
                return {response:"Сравнение | Словно птица | Прямое сравнение."};
            }}
        });
        assert.equal(response.status,200);
        assert.equal((await assist({...data,quote:quote+"а"})).status,400);
    }
});

test("social summaries can be expanded beyond the answer limit and edited again", async () => {
    const task = {task: "rewrite", mode: "expand", summary: true, question: "Рынок", answer: "Обмен товарами. ".repeat(120).trim()};
    const longer = task.answer + " Покупатели и продавцы.".repeat(60);
    assert.deepEqual(await (await assist(task, longer)).json(), {answer: longer});
    const next = {...task, answer: longer, mode: "shorten"};
    assert.deepEqual(await (await assist(next, task.answer)).json(), {answer: task.answer});
    assert.equal((await assist({...next, summary: false})).status, 400);
    assert.equal((await assist({...next, answer: "а".repeat(5001)})).status, 400);
});

const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const githubOrigin = "https://yarik12121212.github.io";
const system = {
    role: "system",
    content: "Ты школьный помощник ИИВАНЫЧ. Отвечай на русском языке, объясняй ход решения по шагам и проверяй результат. Уточняй недостающие данные. Если не уверен, скажи об этом. Используй обычный текст без Markdown."
};

// Accept up to two previous exchanges and one new question.
function readMessages(data) {
    const messages = data?.messages;
    if (!Array.isArray(messages) || ![1, 3, 5].includes(messages.length)) return null;
    const result = [];
    for (const [i, message] of messages.entries()) {
        const role = i % 2 ? "assistant" : "user";
        if (message?.role !== role || typeof message.content !== "string") return null;
        const content = message.content.trim();
        if (!content || content.length > (i === messages.length - 1 ? 1000 : 1600)) return null;
        result.push({ role, content });
    }
    if (result.slice(0, -1).reduce((n, m) => n + m.content.length, 0) > 1600) return null;
    return result;
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.pathname !== "/api/chat") return new Response(null, { status: 404 });

        const origin = request.headers.get("Origin");
        if (origin !== url.origin && origin !== githubOrigin) {
            return new Response(null, { status: 403 });
        }
        const headers = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Cache-Control": "no-store",
            "Vary": "Origin"
        };
        const empty = status => new Response(null, { status, headers });
        if (request.method === "OPTIONS") return empty(204);
        if (request.method !== "POST") return empty(405);
        if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
            return empty(415);
        }

        // Bound the body even when the client sends it without Content-Length.
        if (!request.body) return empty(400);
        const reader = request.body.getReader();
        const decoder = new TextDecoder();
        let body = "";
        let size = 0;
        let messages;
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                size += value.byteLength;
                if (size > 16384) {
                    await reader.cancel();
                    return empty(413);
                }
                body += decoder.decode(value, { stream: true });
            }
            messages = readMessages(JSON.parse(body + decoder.decode()));
        } catch {
            return empty(400);
        }
        if (!messages) return empty(400);

        try {
            const key = request.headers.get("CF-Connecting-IP") || "unknown";
            const { success } = await env.CHAT_LIMIT.limit({ key });
            if (!success) return empty(429);
            const stream = await env.AI.run(model, {
                messages: [system, ...messages],
                stream: true,
                max_tokens: 640,
                temperature: 0.3
            });
            return new Response(stream, {
                headers: { ...headers, "Content-Type": "text/event-stream; charset=utf-8" }
            });
        } catch (error) {
            return empty(error?.status === 429 ? 429 : 503);
        }
    }
};

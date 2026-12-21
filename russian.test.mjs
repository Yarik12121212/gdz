import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "./worker.mjs";
const {tasks,topics}=JSON.parse(readFileSync("russian/book.json","utf8"));

test("Gusarova 2024: complete navigation and valid page ranges",()=>{
    assert.equal(Object.keys(topics).length,99);
    assert.deepEqual(Object.values(topics).flatMap(t=>t.ex),Array.from({length:303},(_,i)=>i+1));
    for (const [id,t] of Object.entries(topics)) {
        assert.ok(t.note && t.title && t.page<=t.stop && t.stop<=432);
        for (const n of t.ex) {
            const x=tasks[n];
            assert.equal(x.sec,Number(id));
            assert.ok(x.page>=t.page && x.page<=x.stop && x.stop<=432);
            assert.ok(x.text.startsWith(n+". ") && x.text.length<=12000);
            assert.ok(x.gaps.every(w=>w.length<=100 && x.text.includes(w)));
            if(x.rules)assert.ok(x.rules.every(([word,rule])=>word && rule));
        }
    }
});

const ask=(fields,run)=>worker.fetch(new Request("https://gdz.example.workers.dev/api/chat",{
    method:"POST",headers:{origin:"https://yarik12121212.github.io","content-type":"application/json"},
    body:JSON.stringify({task:"russian",exercise:tasks[46].text,title:topics[12].title,theory:topics[12].text.slice(0,3200),word:"",...fields})
}),{CHAT_LIMIT:{limit:async()=>({success:true})},AI:{run}});

test("Russian assistant checks the selected gap, handles the largest task and rejects truncated results", async()=>{
    const word=tasks[46].gaps[0];
    const res=await ask({word},async(_,req)=>{
        const data=JSON.parse(req.messages[1].content);
        assert.equal(data.word,word);
        assert.equal(data.exercise,tasks[46].text);
        return {response:"Северо-запад."};
    });
    assert.equal(res.status,200);
    assert.equal((await res.json()).answer,"Северо-запад.");
    assert.equal((await ask({word:"неизвестное слово"})).status,400);
    assert.equal((await ask({exercise:"1. "+"А".repeat(12000)})).status,400);
    assert.equal((await ask({},async()=>({choices:[{finish_reason:"length",message:{content:"Часть"}}]}))).status,502);
});

test("ready solutions distinguish homophones and retain a rule per choice",()=>{
    for(const [id,count] of [[118,53],[119,12],[120,20],[121,17],[145,15],[251,38],[252,42],[253,29],[254,35],[255,36],[256,26]]) {
        const {answer,rules}=tasks[id];
        assert.equal(rules.length,count,"№ "+id);
        assert.doesNotMatch(answer,/…[а-яё]|\(н,нн\)/u);
        for(const [word] of rules)assert.ok(answer.includes(word),id+" "+word);
    }
    const checks=Object.fromEntries(tasks[255].rules);
    assert.match(checks["Спишите текст"],/пишет/);
    assert.match(checks["спешите увидеть"],/спешка/);
    for(const t of Object.values(tasks)){
        for(const [gap,word,reason] of t.hints||[])assert.ok(t.gaps.includes(gap) && word && reason);
    }
});

test("Russian assistant receives spelling examples as bounded data",async()=>{
    const hints="вскачь · наречие";
    assert.equal((await ask({hints},async(_,input)=>{
        assert.equal(JSON.parse(input.messages[1].content).hints,hints);
        return {response:"вскачь"};
    })).status,200);
    for(const bad of [false,{}, "а".repeat(6001)])assert.equal((await ask({hints:bad})).status,400);
});

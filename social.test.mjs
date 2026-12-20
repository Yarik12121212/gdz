import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = id => JSON.parse(readFileSync(new URL("./social/" + id + ".json", import.meta.url)));

test("all textbook units have numbered answers and page-linked summaries", () => {
    const contents = read("contents");
    assert.equal(new Set(contents.map(unit => unit.id)).size, 33);
    let numbered = 0, answers = 0, sections = 0;
    for (const {id, start, end} of contents) {
        const {items, summary} = read(id);
        if (summary.length) {
            const {mainIdea, example} = read(id);
            assert.ok(mainIdea.length > 120 && example.length > 120);
        }
        assert.equal(summary.length > 0, /^\d+$/.test(id));
        let number = 0;
        for (const item of items) {
            assert.ok(item.page >= start && item.page <= end);
            assert.ok(item.question.trim() && item.question.length <= 1600);
            assert.ok(item.answer.trim() && item.answer.length <= 2400);
            if (item.number) assert.equal(item.number, ++number);
        }
        for (const part of summary) {
            assert.ok(part.page >= start && part.page <= end && part.title && part.text);
        }
        numbered += number;
        answers += items.length;
        sections += summary.length;
    }
    assert.deepEqual([numbered, answers, sections], [330, 414, 134]);
});

test("home search distinguishes paragraph titles, numbers and questions", async () => {
    const { runInNewContext } = await import("node:vm");
    const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
    const search = html.slice(html.indexOf("function normalize(text)"), html.indexOf('document.getElementById("searchForm").onsubmit'));
    const {findMaterials, isQuestion} = runInNewContext(search + "\n({findMaterials, isQuestion})", {
        books: [{title: "Как закалялась сталь"}], subjects: [], document: {getElementById: () => null}
    });
    const units = read("contents");
    for (const unit of units.filter(u => /^§/.test(u.title))) {
        const name = unit.title.replace(/^§ \d+\. /, "");
        assert.equal(isQuestion(name, units), false);
        assert.ok(findMaterials(name, units).some(r => r.id === unit.id));
        const hits = findMaterials("§ " + unit.id, units);
        assert.equal(hits.length, 1);
        assert.equal(hits[0].id, unit.id);
    }
    assert.equal(isQuestion("Как закалялась сталь", units), false);
    for (const query of ["Что такое рынок?", "как найти площадь круга", "объясни закон Ома"]) {
        assert.equal(isQuestion(query, units), true);
    }
});

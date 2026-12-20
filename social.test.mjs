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

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";

const books = runInNewContext(readFileSync("library.js", "utf8") + "\nbooks");

test("library links and legacy bookmarks", () => {
    assert.deepEqual(Array.from(books.slice(0, 6), book => book.title), [
        "Преступление и наказание", "Война и мир", "Отцы и дети",
        "Мастер и Маргарита", "Обломов", "Вишнёвый сад"
    ]);
    for (const book of books) {
        assert.ok(book.author && book.title && [10, 11].includes(book.grade));
        assert.equal(book.question, undefined);
    }
    for (const grade of [10, 11]) {
        for (const poem of [true, false]) {
            assert.ok(books.some(b => b.grade === grade && b.poem === poem && b.text));
        }
    }
});

test("additional reading keeps existing IDs and includes ordered chapter sources", () => {
    assert.equal(books[236].title, "Я твой ровесник");
    const additions = books.slice(237, 272);
    assert.equal(additions.length, 35);
    const titles = new Set(books.slice(0, 237).map(book => book.title));
    for (const book of additions) {
        assert.ok(!titles.has(book.title), book.title);
        titles.add(book.title);
        const chapters = JSON.parse(readFileSync(`texts/${book.text}.json`, "utf8"));
        chapters.forEach((chapter, i) => {
            assert.equal(chapter.source, `https://ilibrary.ru/text/${book.text}/p.${i + 1}/index.html`);
            assert.ok(chapter.paragraphs.every(p => !/[{}�]/.test(p)), book.title);
        });
    }
});

test("each bundled work has readable chapters and a source", () => {
    const files = [];
    for (const book of books) {
        if (!book.text || book.text === 69) continue;
        const file = book.text + ".json";
        files.push(file);
        const chapters = JSON.parse(readFileSync("texts/" + file, "utf8"));
        assert.ok(chapters.length > 0, file);
        if (book.text === 11) assert.equal(chapters.length, 361);
        assert.equal(new Set(chapters.map(c => c.name)).size, chapters.length, file);
        for (const chapter of chapters) {
            assert.ok(chapter.name && chapter.paragraphs.length, file);
            assert.ok(chapter.paragraphs.every(p => p.trim() && !/<script|document\.write|mw-parser-output/i.test(p)), file);
            if (chapter.source || typeof book.text !== "number") {
                assert.equal(new URL(chapter.source).protocol, "https:", file);
            }
        }
    }
    assert.deepEqual(files.sort(), readdirSync("texts").sort());
});

test("every book has character profiles, including titles without bundled text", () => {
    const profiles = runInNewContext(readFileSync("characters.js", "utf8") + "\nbookCharacters");
    const titles = Array.from(books.filter(book => !book.poem), book => book.title);
    assert.deepEqual(Object.keys(profiles).sort(), titles.sort());
    for (const title of titles) {
        const entries = Object.entries(profiles[title]);
        assert.ok(entries.length > 0, title);
        for (const [name, description] of entries) {
            assert.ok(name.trim() && description.trim(), title);
        }
    }
    assert.ok(profiles["Преступление и наказание"]["Родион Раскольников"]);
    assert.ok(profiles["Мастер и Маргарита"]["Воланд"]);
});

test("bundled editions use Russian text and Russian-language sources", () => {
    const sources = new Set(["ilibrary.ru", "ru.wikisource.org", "lib.ru", "theatre-library.ru", "rustih.ru"]);
    for (const file of readdirSync("texts")) {
        const chapters = JSON.parse(readFileSync("texts/" + file, "utf8"));
        const text = chapters.flatMap(c => c.paragraphs).join(" ");
        assert.ok((text.match(/[А-Яа-яЁё]/g) || []).length > (text.match(/[a-z]/gi) || []).length, file);
        for (const chapter of chapters) {
            if (chapter.source) assert.ok(sources.has(new URL(chapter.source).hostname), file);
            for (const [index, translation] of Object.entries(chapter.translations || {})) {
                assert.ok(chapter.paragraphs[index] && /[А-Яа-я]/.test(translation), file);
            }
        }
    }
});

test("online editions preserve library IDs, trusted viewers and page ranges",()=>{
    const onlineEditions=runInNewContext(readFileSync("editions.js","utf8")+"\nonlineEditions");
    const reader=runInNewContext(readFileSync("online.js","utf8")+"\nonlineReader",{books,onlineEditions});
    const sites=new Set(["lib.ru","litresp.ru","militera.lib.ru","ruskazki.com","rustih.com","www.rusf.ru"]);
    for(const [id,entry] of Object.entries(onlineEditions)){
        assert.ok(books[id] && !books[id].text,id);
        assert.equal(reader.edition(books[id]),entry);
        if(entry.url) {
            const url=new URL(entry.url);
            assert.equal(url.protocol,"https:");
            if(entry.viewer)assert.ok(["view.officeapps.live.com","www.litres.ru"].includes(url.hostname));
            else assert.ok(sites.has(url.hostname));
            if(entry.count)assert.ok(Number.isInteger(entry.count) && entry.count>1);
        } else {
            const pages=reader.pages(books[id]);
            assert.ok(pages.length && pages.every(p=>/^https:\/\/litmir\.club\/br\/\?b=\d+(&p=\d+)?$/.test(p.source)));
            assert.equal(new Set(pages.map(p=>p.source)).size,pages.length);
        }
    }
    const master=reader.pages(books[3]);
    assert.equal(master.length,96);
    assert.ok(!onlineEditions[3].sample);
    assert.match(master.at(-1).source,/p=96$/);
});

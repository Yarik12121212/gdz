// НАСТРОЙКИ ЧИТАЛКИ

let currentChapter = 0;
let readerFontSize = 22;
let readingPosition = 0;

const reader = document.getElementById("bookReader");

const readerScroll = document.getElementById(
    "readerScroll"
);

const bookText = document.getElementById("bookText");

const questionDialog=document.getElementById("bookQuestions");
const passageLimit=20000;
const questionInput=document.getElementById("bookQuestion");
const questionAnswer=document.getElementById("bookAnswer");
const questionButton=document.getElementById("askSubmit");
let bookRequest;
function showBookQuestion(target=null){
    const chapter=novelChapters[currentChapter];
    let text;
    if(target) text=readerNotes.quote(target);
    else {
        const top=readerScroll.getBoundingClientRect().top;
        const index=Math.max(0,Array.from(bookText.children).findIndex(p=>p.getBoundingClientRect().bottom>top));
        text=chapter.paragraphs.slice(index).join("\n");
    }
    const source=[readingBook.author,readingBook.title,chapter.name].filter(Boolean).join(" · ").slice(0,300);
    document.getElementById("questionSource").textContent=source;
    text=text.trim();
    const excerpt=text.slice(0,passageLimit).replace(/[\uD800-\uDBFF]$/,"");
    document.getElementById("questionQuote").textContent=excerpt;
    questionDialog.querySelector("summary").textContent=(target?"Выделенный фрагмент":"С текущего места")+
        (text.length>excerpt.length?" · первые ":" · ")+excerpt.length.toLocaleString("ru-RU")+" зн.";
    questionDialog.querySelector("details").open=false;
    questionAnswer.textContent="";
    questionInput.value="";
    questionButton.disabled=false;
    questionDialog.showModal();
}
document.getElementById("askBook").onclick=()=>showBookQuestion(activeHighlight);
document.getElementById("askPassage").onclick=()=>showBookQuestion(activeHighlight);
document.getElementById("returnToBook").onclick=()=>questionDialog.close();
questionDialog.addEventListener("close",()=>{
    bookRequest?.abort();
    bookRequest=null;
});
reader.addEventListener("close",()=>questionDialog.close());
document.getElementById("bookQuestionForm").onsubmit=async event=>{
    event.preventDefault();
    const question=questionInput.value.trim();
    if(!question || bookRequest) return;
    const controller=new AbortController();
    bookRequest=controller;
    const timer=setTimeout(()=>controller.abort(),60000);
    questionButton.disabled=true;
    questionAnswer.textContent="Читаю отрывок…";
    try {
        const response=await fetch(endpoint,{
            method:"POST",credentials:"omit",referrerPolicy:"origin",
            headers:{"Content-Type":"application/json"},signal:controller.signal,
            body:JSON.stringify({task:"book-question",question,
                book:document.getElementById("questionSource").textContent,
                quote:document.getElementById("questionQuote").textContent})
        });
        if(!response.ok) throw Error(String(response.status));
        const {answer}=await response.json();
        if(!answer) throw Error();
        if(bookRequest===controller) questionAnswer.textContent=answer;
    }catch(error){
        if(bookRequest===controller) questionAnswer.textContent=error.message==="429"?
            "Слишком много запросов. Попробуй через минуту.":"Ответ не получен. Проверь соединение и повтори вопрос.";
    }finally{
        clearTimeout(timer);
        if(bookRequest===controller){
            questionButton.disabled=false;
            bookRequest=null;
            questionAnswer.scrollIntoView({block:"nearest"});
        }
    }
};

const chapterSelect = document.getElementById(
    "chapterSelect"
);

let readingStorageKey;
let readingBook;
let novelChapters;
let pageRequest;
let defaultStorageKey;

const russianEditions = new Set(["bovary", "ideal", "pygmalion", "blue", "zone", "bridge", "val", "tatar"]);
const sourceNames = {
    "litmir.club": "ЛитМир",
    "ilibrary.ru": "Библиотека Алексея Комарова",
    "ru.wikisource.org": "Русская Викитека",
    "lib.ru": "Библиотека Максима Мошкова",
    "theatre-library.ru": "Театральная библиотека Сергея Ефимова",
    "rustih.ru": "РуСтих"
};

function prepareReader(book, index) {
    readingBook = book;
    readingStorageKey = index === 0 ? "iivanych_dostoevsky" : "iivanych_book_" + index;
    // Offsets from previous editions would point to unrelated Russian passages.
    if (russianEditions.has(book.text)) readingStorageKey += "_ru";
    if (onlineReader.edition(book)) readingStorageKey = onlineReader.pageKey(book);
    defaultStorageKey = readingStorageKey;
    novelChapters = null;
    bookText.replaceChildren();
    chapterSelect.replaceChildren();
    document.getElementById("readerTitle").textContent = book.title;
    document.getElementById("readerAuthor").textContent = book.author;
    bookText.classList.toggle("verse", book.poem || book.genre === "Поэма" || book.text === 436);
    if (!book.text) {
        const input = document.getElementById("localText");
        const file = document.getElementById("localFile");
        file.onchange = () => { if (file.files.length) input.value = ""; };
        input.oninput = () => { file.value = ""; };
        const saved = document.getElementById("savedEdition");
        const detail = document.querySelector(".local-edition");
        const status = document.querySelector("#readingActions [role=status]");
        personalLibrary.ids().then(ids => {
            if (saved.isConnected && ids.includes(index)) {
                saved.hidden = false;
                if (!input.value && !file.files.length) detail.open = false;
            }
        }).catch(() => {});
        document.getElementById("deleteEdition").onclick = async () => {
            if (!confirm("Удалить сохранённый текст из браузера? Пометки останутся.")) return;
            try {
                await personalLibrary.remove(index);
                saved.hidden = true;
                detail.open = true;
                status.textContent = "Копия удалена.";
            } catch { status.textContent = "Не удалось удалить копию."; }
        };
    }
    updateReadingButtons();
}

async function personalText(book) {
    const file = document.getElementById("localFile").files[0];
    let text = document.getElementById("localText").value;
    if (file) {
        if (file.size > 16000000 || !/\.(txt|fb2)$/i.test(file.name)) {
            throw new Error("Выбери файл TXT или FB2 размером до 16 МБ.");
        }
        const data = await file.arrayBuffer();
        text = new TextDecoder().decode(data);
        if (text.includes("�")) text = new TextDecoder("windows-1251").decode(data);
        if (/\.fb2$/i.test(file.name)) {
            if (/<!DOCTYPE/i.test(text)) throw new Error("Используй FB2 без DOCTYPE или простой TXT.");
            const xml = new DOMParser().parseFromString(text, "application/xml");
            const body = xml.querySelector("FictionBook > body");
            if (!body || xml.querySelector("parsererror")) throw new Error("Не удалось прочитать FB2.");
            text = Array.from(body.querySelectorAll("p, v, subtitle"), el => el.textContent).join("\n");
        }
    }
    text = text.trim().replace(/\r\n?/g, "\n");
    if (!text) throw new Error("Вставь текст или выбери файл.");
    const paragraphs = text.split(book.poem ? /\n\s*\n/ : /\n+/).map(s => s.trim()).filter(Boolean);
    const chapters = [];
    for (let i = 0; i < paragraphs.length; i += 200) {
        chapters.push({ name: "Раздел " + (chapters.length + 1), paragraphs: paragraphs.slice(i, i + 200) });
    }
    // Different editions can have different note offsets.
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const key = "iivanych_local_" + books.indexOf(book) + "_" + Array.from(new Uint8Array(digest)).join("-");
    return {chapters, key};
}

function savedReading() {
    try {
        return JSON.parse(localStorage.getItem(readingStorageKey)) || {};
    } catch {
        return {};
    }
}

function updateReadingButtons() {
    const button = document.getElementById("readNovel");
    if (!button) return;
    const edition = onlineReader.edition(readingBook);
    readingStorageKey = defaultStorageKey;
    const saved = savedReading();
    const resume = saved.chapter > 0 || saved.position > 0;
    button.textContent = resume ? "Продолжить чтение" : edition?.sample ? "Читать фрагмент" :
        readingBook.poem ? "Читать стихотворение" : "Читать книгу";
    document.getElementById("restartNovel").hidden = !resume;
}

async function openReader(startFromBeginning = false, ask = false, localCopy = false) {
    const actions = document.getElementById("readingActions");
    if (!actions || reader.open) return;
    const edition = onlineReader.edition(readingBook);
    if (!localCopy && edition?.url) return onlineReader.showFrame(readingBook, startFromBeginning);
    const status = actions.querySelector('[role="status"]');
    status.textContent = "Загружаю текст…";
    const controls = actions.querySelectorAll("button, input, textarea");
    controls.forEach(control => control.disabled = true);
    const book = readingBook;
    try {
        let chapters = book.text ? novelChapters : null;
        readingStorageKey = defaultStorageKey;
        if (!localCopy && edition?.volumes) {
            chapters = onlineReader.pages(book);
            const saved = savedReading();
            const first = startFromBeginning ? chapters[0] : chapters[saved.chapter] || chapters[0];
            await onlineReader.readPage(first, AbortSignal.timeout(20000));
        } else if (!book.text) {
            const id = books.indexOf(book);
            const local = localCopy === "saved" ? await personalLibrary.get(id) : await personalText(book);
            if (!local?.chapters?.length) throw new Error("Сохранённая копия недоступна. Открой файл ещё раз.");
            if (!actions.isConnected) return;
            const saved = document.getElementById("savedEdition");
            const remember = document.getElementById("saveEdition");
            if (localCopy !== "saved" && remember.checked) {
                if (!saved.hidden && !confirm("Заменить сохранённый текст этого произведения?")) return;
                try {
                    await personalLibrary.save(id,local);
                    saved.hidden = false;
                    remember.checked = false;
                } catch {
                    throw new Error("Не удалось сохранить копию. Сними отметку сохранения, чтобы открыть файл без записи.");
                }
            }
            if (!actions.isConnected) return;
            chapters = local.chapters;
            readingStorageKey = local.key;
        } else if (!chapters) {
            if (book.text === 69) {
                chapters = (await import("./novel.js")).default;
            } else {
                const response = await fetch("./texts/" + book.text + ".json?v=ru1");
                if (!response.ok) throw new Error();
                chapters = await response.json();
            }
        }
        if (!actions.isConnected) return;
        chapterSelect.replaceChildren(...chapters.map((chapter, i) => new Option(chapter.name, i)));
        novelChapters = chapters;
        document.getElementById("bookQuery").placeholder = !localCopy && edition?.volumes
            ? "Поиск по открытым страницам" : "Поиск по всей книге";
        chapterSelect.hidden = chapters.length === 1;
        document.getElementById("chapterTitle").hidden = chapters.length === 1;
    } catch (error) {
        if (!actions.isConnected) return;
        status.textContent = !localCopy && edition ? "Страница библиотеки недоступна. Повтори попытку или открой свой текст." : book.text ? "Не удалось загрузить текст. Проверь интернет и обнови страницу." : error.message;
        return;
    } finally {
        controls.forEach(control => control.disabled = false);
    }
    status.textContent = "";
    const saved = savedReading();
    currentChapter = Number.isInteger(saved.chapter) && novelChapters[saved.chapter] ? saved.chapter : 0;
    readerFontSize = Number.isFinite(saved.fontSize) ? Math.min(36, Math.max(16, saved.fontSize)) : 22;
    readingPosition = Number.isFinite(saved.position) ? Math.min(1, Math.max(0, saved.position)) : 0;

    if (startFromBeginning) {
        currentChapter = 0;
        readingPosition = 0;
    }

    reader.showModal();

    document.body.style.overflow = "hidden";

    loadChapter(currentChapter, readingPosition);
    if(ask) showBookQuestion();
}

// Пометки храним как интервалы в тексте главы, без привязки к разметке и шрифту.
const highlightTools = document.getElementById("highlightTools");
const chapterNavigation = document.getElementById("chapterNavigation");
const eraseHighlight = document.getElementById("eraseHighlight");
const swatches = [...highlightTools.querySelectorAll("[data-color]")];
const highlightCache = new Map();
let highlights = [];
let activeHighlight = null;

function highlightsKey() {
    return readingStorageKey + "_marks_" + currentChapter;
}

function readHighlights(chapter) {
    const key = highlightsKey();
    if (highlightCache.has(key)) return highlightCache.get(key);
    try {
        const saved = JSON.parse(localStorage.getItem(key) || "[]");
        const length = chapter.paragraphs.join("").length;
        let last = 0;
        return saved.filter(({start, end, color}) => {
            if (!Number.isInteger(start) || !Number.isInteger(end) ||
                start < last || end <= start || end > length ||
                !swatches.some(button => button.dataset.color === color)) return false;
            last = end;
            return true;
        });
    } catch {
        return [];
    }
}

function renderParagraphs() {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    let index = 0;
    const chapter = novelChapters[currentChapter];
    for (const [number, text] of chapter.paragraphs.entries()) {
        const paragraph = document.createElement("p");
        // Keep editorial glosses out of the text offsets used by notes and search.
        const translation = chapter.translations?.[number];
        if (translation) paragraph.dataset.translation = translation;
        let cursor = 0;
        const limit = offset + text.length;
        while (index < highlights.length && highlights[index].start < limit) {
            const {start, end, color} = highlights[index];
            const from = Math.max(start - offset, 0);
            if (from > cursor) paragraph.append(text.slice(cursor, from));
            const mark = document.createElement("mark");
            mark.dataset.index = index;
            mark.dataset.color = color;
            mark.tabIndex = 0;
            mark.setAttribute("role", "button");
            mark.title = "Изменить выделение";
            cursor = Math.min(end, limit) - offset;
            mark.textContent = text.slice(from, cursor);
            paragraph.append(mark);
            if (end > limit) break;
            index++;
        }
        if (cursor < text.length) paragraph.append(text.slice(cursor));
        fragment.append(paragraph);
        offset = limit;
    }
    bookText.replaceChildren(fragment);
}

function showHighlightTools(target) {
    activeHighlight = target;
    highlightTools.hidden = !target;
    chapterNavigation.hidden = !!target;
    for (const mark of bookText.querySelectorAll("mark")) {
        mark.classList.toggle("is-editing", highlights[mark.dataset.index] === target);
    }
    if (!target) return;
    eraseHighlight.hidden = !highlights.some(h => h.start < target.end && h.end > target.start);
    for (const button of swatches) {
        button.setAttribute("aria-pressed", String(button.dataset.color === target.color));
    }
}

function dismissHighlight() {
    showHighlightTools(null);
    const selection = window.getSelection();
    if (bookText.contains(selection.anchorNode)) selection.removeAllRanges();
}

document.addEventListener("selectionchange", () => {
    if (!reader.open) return;
    const selection = window.getSelection();
    if (selection.isCollapsed || !selection.rangeCount) {
        if (activeHighlight && !activeHighlight.color) showHighlightTools(null);
        return;
    }

    const range = selection.getRangeAt(0);
    if (!bookText.contains(range.commonAncestorContainer) || !range.toString().trim()) {
        showHighlightTools(null);
        return;
    }
    const prefix = document.createRange();
    prefix.selectNodeContents(bookText);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    showHighlightTools({ start, end: start + range.toString().length });
});

function applyHighlight(color) {
    if (!activeHighlight) return;
    const {start, end} = activeHighlight;
    // Preserve the portions of previous highlights outside the new selection.
    const next = [];
    for (const item of highlights) {
        if (item.end <= start || item.start >= end) {
            next.push(item);
        } else {
            if (item.start < start) next.push({ ...item, end: start });
            if (item.end > end) next.push({ ...item, start: end });
        }
    }
    if (color) next.push({start, end, color});
    dismissHighlight();
    highlights = next.sort((a, b) => a.start - b.start);
    const key = highlightsKey();
    try {
        localStorage.setItem(key, JSON.stringify(highlights));
        highlightCache.delete(key);
    } catch {
        highlightCache.set(key, highlights);
        document.getElementById("highlightWarning").hidden = false;
    }
    renderParagraphs();
    readerNotes.decorate();
    bookSearch.paint();
    readerScroll.focus({preventScroll: true});
}

// Keep the browser selection while pressing a colour on the toolbar.
highlightTools.addEventListener("pointerdown", event => event.preventDefault());
for (const button of swatches) {
    button.onclick = () => applyHighlight(button.dataset.color);
}
eraseHighlight.onclick = () => applyHighlight(null);
document.getElementById("cancelHighlight").onclick = dismissHighlight;

reader.addEventListener("click", event => {
    if (highlightTools.contains(event.target) || !window.getSelection().isCollapsed) return;
    const mark = event.target.closest("mark");
    if (mark) showHighlightTools(highlights[mark.dataset.index]);
    else if (activeHighlight) dismissHighlight();
});

bookText.addEventListener("keydown", event => {
    if (event.target.matches("mark") && ["Enter", " "].includes(event.key)) {
        event.preventDefault();
        event.target.click();
        swatches[0].focus({preventScroll: true});
    }
});

// ЗАГРУЗКА ГЛАВЫ

async function loadChapter(index, position = 0) {
    const chapter = novelChapters[index];

    if (!chapter) {
        return;
    }

    if (!readerNotes.mayLeave()) {
        chapterSelect.value = currentChapter;
        return;
    }
    pageRequest?.abort();
    const indicator = document.getElementById("chapterCounter");
    if (!chapter.paragraphs) {
        const request = new AbortController();
        pageRequest = request;
        const timer = setTimeout(() => request.abort(), 20000);
        indicator.textContent = "Загрузка…";
        try {
            await onlineReader.readPage(chapter, request.signal);
            if (request !== pageRequest || !reader.open) return;
            if (!readerNotes.mayLeave()) {
                chapterSelect.value = currentChapter;
                indicator.textContent = (currentChapter + 1) + " из " + novelChapters.length;
                return;
            }
        } catch {
            if (request !== pageRequest || !reader.open) return;
            chapterSelect.value = currentChapter;
            indicator.textContent = "Не загружено. Повтори переход";
            return;
        } finally {
            clearTimeout(timer);
            if (request === pageRequest) pageRequest = null;
        }
    } else pageRequest = null;
    currentChapter = index;

    chapterSelect.value = index;

    document.getElementById("chapterTitle")
        .textContent = chapter.name;

    dismissHighlight();
    highlights = readHighlights(chapter);
    bookText.style.fontSize = readerFontSize + "px";
    renderParagraphs();
    readerNotes.load();
    bookSearch.onChapter();

    document.getElementById("chapterCounter")
        .textContent =
            (index + 1) +
            " из " +
            novelChapters.length;

    document.getElementById("previousChapter")
        .disabled = index === 0;

    document.getElementById("nextChapter")
        .textContent =
            index === novelChapters.length - 1
                ? "Закрыть"
                : "Далее →";

    const source = document.getElementById("bookSource");
    source.hidden = !readingBook.text && !chapter.source;
    if (!source.hidden) {
        source.href = chapter.source || "https://ilibrary.ru/text/" + readingBook.text + "/p." + (index + 1) + "/index.html";
        source.textContent = sourceNames[source.hostname] || "Источник текста";
    }

    const maxScroll = Math.max(
        0,
        readerScroll.scrollHeight -
        readerScroll.clientHeight
    );

    readerScroll.scrollTop = maxScroll * position;

    updateReadingProgress();
    saveReading();
}

// СЛЕДУЮЩАЯ ГЛАВА

function nextChapter() {
    if (
        currentChapter <
        novelChapters.length - 1
    ) {
        loadChapter(currentChapter + 1);
    } else {
        closeReader();
    }
}

// ПРЕДЫДУЩАЯ ГЛАВА

function previousChapter() {
    if (currentChapter > 0) {
        loadChapter(currentChapter - 1);
    }
}

// ИЗМЕНЕНИЕ РАЗМЕРА ШРИФТА

function changeFontSize(amount) {
    const oldScrollHeight =
        readerScroll.scrollHeight -
        readerScroll.clientHeight;

    const position = oldScrollHeight > 0
        ? readerScroll.scrollTop / oldScrollHeight
        : 0;

    readerFontSize = Math.min(
        36,
        Math.max(16, readerFontSize + amount)
    );

    bookText.style.fontSize =
        readerFontSize + "px";

    const newScrollHeight =
        readerScroll.scrollHeight -
        readerScroll.clientHeight;

    readerScroll.scrollTop =
        position * newScrollHeight;

    updateReadingProgress();
    saveReading();
}

// ПРОГРЕСС ЧТЕНИЯ

function updateReadingProgress() {
    const maxScroll =
        readerScroll.scrollHeight -
        readerScroll.clientHeight;

    readingPosition = maxScroll > 0
        ? readerScroll.scrollTop / maxScroll
        : 0;

    readingPosition = Math.max(
        0,
        Math.min(1, readingPosition)
    );

    document.getElementById("readingProgress")
        .style.width =
            readingPosition * 100 + "%";
}

// АВТОМАТИЧЕСКОЕ СОХРАНЕНИЕ

function saveReading() {
    try {
        localStorage.setItem(
            readingStorageKey,
            JSON.stringify({
                chapter: currentChapter,
                position: readingPosition,
                fontSize: readerFontSize
            })
        );
    } catch (error) {
        // Reading still works with storage disabled.
    }
}

let readingTimer;

readerScroll.addEventListener("scroll", () => {
    if (!reader.open) return;

    updateReadingProgress();

    clearTimeout(readingTimer);

    readingTimer = setTimeout(saveReading, 200);
});

// ЗАКРЫТИЕ ЧИТАЛКИ

function closeReader() {
    if (!reader.open || !readerNotes.mayLeave()) return;
    pageRequest?.abort();
    pageRequest = null;
    bookSearch.close();
    readerNotes.reset();

    updateReadingProgress();
    saveReading();

    clearTimeout(readingTimer);
    dismissHighlight();
    reader.close();
    updateReadingButtons();

    document.body.style.overflow = "";
}

reader.addEventListener("cancel", event => {
    event.preventDefault();
    if (activeHighlight) dismissHighlight();
    else if (readerNotes.isEditing() || readerNotes.isDrawerOpen()) readerNotes.close();
    else closeReader();
});

window.addEventListener("pagehide", () => {
    if (reader.open) {
        updateReadingProgress();
        saveReading();
    }
});

window.addEventListener("hashchange", () => {
    closeReader();
    if (reader.open) {
        // Keep the draft and the original work together if navigation was cancelled.
        history.replaceState(null, "", "#book?id=" + books.indexOf(readingBook));
    }
});

// УПРАВЛЕНИЕ СТРЕЛКАМИ КЛАВИАТУРЫ

document.addEventListener("keydown", event => {
    if (!reader.open || document.getElementById("bookQuestions").open) return;

    if (activeHighlight || event.shiftKey || readerNotes.isDrawerOpen() || event.target.closest("#readerNotes, #bookSearch")) return;
    if (event.target.tagName === "SELECT" || event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === "ArrowRight") {
        event.preventDefault();
        nextChapter();
    }

    if (event.key === "ArrowLeft") {
        event.preventDefault();
        previousChapter();
    }
});

// Поиск работает только с уже открытым романом. В индексе между абзацами один пробел.
const bookSearch = (() => {
    const byId = id => document.getElementById(id);
    const toggle = byId("toggleBookSearch");
    const panel = byId("bookSearch");
    const input = byId("bookQuery");
    const count = byId("bookCount");
    const prev = byId("bookPrev");
    const next = byId("bookNext");
    const list = byId("bookResults");
    const normalizeText = text => text.toLowerCase().replace(/ё/g, "е").replace(/\s/g, " ");
    let chapters;
    let hits = [];
    let current = -1;
    let ranges = new Map();

    function showList(show) {
        list.hidden = !show || !hits.length;
        count.setAttribute("aria-expanded", String(!list.hidden));
    }

    function updateCount() {
        count.textContent = !input.value.trim() ? "" : !hits.length ? "Не найдено" :
            current < 0 ? "Найдено " + hits.length : (current + 1) + " из " + hits.length;
        count.setAttribute("aria-label", count.textContent + ". Список совпадений");
        count.disabled = prev.disabled = next.disabled = !hits.length;
        list.querySelector("[aria-current]")?.removeAttribute("aria-current");
        list.querySelector('[data-hit="' + current + '"]')?.setAttribute("aria-current", "true");
    }

    // Walk the chapter once, even when a short search matches thousands of times.
    // A saved colour splits a paragraph into nodes but adds no characters.
    function paint() {
        ranges.clear();
        CSS.highlights?.delete("book-current");
        CSS.highlights?.delete("book-match");
        let i = hits.findIndex(hit => hit.chapter === currentChapter);
        if (i < 0) return;
        const walker = document.createTreeWalker(bookText, NodeFilter.SHOW_TEXT);
        let paragraph, range, offset = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const parent = node.parentElement.closest("p");
            if (paragraph && paragraph !== parent) offset++;
            paragraph = parent;
            const limit = offset + node.length;
            while (hits[i]?.chapter === currentChapter && hits[i].start < limit) {
                if (!range) {
                    range = document.createRange();
                    range.setStart(node, hits[i].start - offset);
                }
                if (hits[i].end > limit) break;
                range.setEnd(node, hits[i].end - offset);
                ranges.set(i++, range);
                range = null;
            }
            offset = limit;
        }
        if (CSS.highlights) {
            CSS.highlights.set("book-match", new Highlight(...ranges.values()));
            emphasize();
        }
    }

    function emphasize() {
        if (!CSS.highlights) return;
        const range = ranges.get(current);
        if (!range) return;
        const active = new Highlight(range);
        active.priority = 2;
        CSS.highlights.set("book-current", active);
    }

    function go(index) {
        if (!hits.length) return;
        const target = (index + hits.length) % hits.length;
        const { chapter } = hits[target];
        if (readerNotes.isDrawerOpen()) {
            readerNotes.close();
            if (readerNotes.isDrawerOpen()) return;
        }
        if (chapter !== currentChapter) {
            loadChapter(chapter);
            if (chapter !== currentChapter) return;
        }
        dismissHighlight();
        current = target;
        showList(false);
        updateCount();
        const range = ranges.get(current);
        if (CSS.highlights) emphasize();
        else {
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        }
        const box = range.getClientRects()[0];
        if (box) readerScroll.scrollTop += box.top - readerScroll.getBoundingClientRect().top -
            readerScroll.clientHeight * 0.35;
        if (matchMedia("(pointer: coarse)").matches) input.blur();
        updateReadingProgress();
        saveReading();
    }

    function appendResults(start) {
        const end = Math.min(start + 30, hits.length);
        for (let i = start; i < end; i++) {
            const hit = hits[i];
            const text = chapters[hit.chapter].text;
            const item = document.createElement("button");
            item.dataset.hit = i;
            const label = document.createElement("strong");
            label.textContent = novelChapters[hit.chapter].name;
            const match = document.createElement("mark");
            match.textContent = text.slice(hit.start, hit.end);
            item.append(label, hit.start > 45 ? "…" : "",
                text.slice(Math.max(0, hit.start - 45), hit.start), match,
                text.slice(hit.end, hit.end + 55), hit.end + 55 < text.length ? "…" : "");
            item.onclick = () => {
                go(i);
                if (list.hidden) next.focus({preventScroll: true});
            };
            list.append(item);
        }
        if (end < hits.length) {
            const more = document.createElement("button");
            more.textContent = "Показать ещё";
            more.onclick = () => {
                more.remove();
                appendResults(end);
            };
            list.append(more);
        }
    }

    function search() {
        const query = normalizeText(input.value).trim().replace(/ +/g, " ");
        hits = [];
        current = -1;
        if (query) {
            chapters ??= novelChapters.map(chapter => {
                const text = chapter.paragraphs?.join(" ") || "";
                return {text, index: normalizeText(text)};
            });
            chapters.forEach(({index}, chapter) => {
                let start = index.indexOf(query);
                while (start !== -1) {
                    const end = start + query.length;
                    hits.push({chapter, start, end});
                    start = index.indexOf(query, end);
                }
            });
        }
        list.replaceChildren();
        appendResults(0);
        list.scrollTop = 0;
        showList(true);
        updateCount();
        paint();
    }

    function open() {
        panel.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        input.focus();
        input.select();
    }

    function close() {
        chapters = null;
        if (panel.hidden) return;
        panel.hidden = true;
        if (!CSS.highlights && current >= 0) dismissHighlight();
        toggle.setAttribute("aria-expanded", "false");
        input.value = "";
        search();
        readerScroll.focus({preventScroll: true});
    }

    toggle.onclick = () => panel.hidden ? open() : close();
    byId("closeBookSearch").onclick = close;
    count.onclick = () => showList(list.hidden);
    prev.onclick = () => go(current < 0 ? -1 : current - 1);
    next.onclick = () => go(current + 1);
    input.oninput = search;
    input.onkeydown = event => {
        if (event.isComposing || !["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "ArrowUp" || event.shiftKey) prev.click();
        else next.click();
    };
    reader.addEventListener("pointerdown", event => {
        if (!panel.contains(event.target)) showList(false);
    });
    reader.addEventListener("keydown", event => {
        if ((event.ctrlKey || event.metaKey) && event.code === "KeyF") {
            event.preventDefault();
            open();
        } else if (event.key === "Escape" && !panel.hidden && !event.target.closest("#readerNotes")) {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    });

    function onChapter() {
        if (onlineReader.edition(readingBook)?.volumes) {
            chapters = null;
            if (!panel.hidden && input.value.trim()) search();
        }
        if (panel.hidden) return;
        current = -1;
        showList(false);
        updateCount();
        paint();
    }
    return { close, paint, onChapter };
})();

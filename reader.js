// НАСТРОЙКИ ЧИТАЛКИ

let currentChapter = 0;
let readerFontSize = 22;
let readingPosition = 0;

const reader = document.getElementById("bookReader");

const readerScroll = document.getElementById(
    "readerScroll"
);

const bookText = document.getElementById("bookText");

const chapterSelect = document.getElementById(
    "chapterSelect"
);

const readingStorageKey = "iivanych_dostoevsky";

let novelChapters;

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
    const saved = savedReading();
    const resume = saved.chapter > 0 || saved.position > 0;
    button.textContent = resume ? "Продолжить чтение" : "Читать книгу";
    document.getElementById("restartNovel").hidden = !resume;
}

async function openReader(startFromBeginning = false) {
    const actions = document.getElementById("readingActions");
    if (!actions || reader.open) return;
    const status = actions.querySelector('[role="status"]');
    status.textContent = "Загружаю книгу…";
    const buttons = actions.querySelectorAll("button");
    buttons.forEach(button => button.disabled = true);
    try {
        if (!novelChapters) {
            const { default: chapters } = await import("./novel.js");
            chapterSelect.replaceChildren(...chapters.map((chapter, i) => new Option(chapter.name, i)));
            novelChapters = chapters;
        }
    } catch {
        status.textContent = "Не удалось загрузить книгу. Проверь интернет и обнови страницу.";
        return;
    } finally {
        buttons.forEach(button => button.disabled = false);
    }
    // The visitor may have opened another book while the download was running.
    if (!actions.isConnected) return;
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
    for (const text of novelChapters[currentChapter].paragraphs) {
        const paragraph = document.createElement("p");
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

function loadChapter(index, position = 0) {
    const chapter = novelChapters[index];

    if (!chapter) {
        return;
    }

    if (!readerNotes.mayLeave()) {
        chapterSelect.value = currentChapter;
        return;
    }
    currentChapter = index;

    chapterSelect.value = index;

    document.getElementById("chapterTitle")
        .textContent = chapter.name;

    dismissHighlight();
    highlights = readHighlights(chapter);
    bookText.style.fontSize = readerFontSize + "px";
    renderParagraphs();
    readerNotes.load();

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

    document.getElementById("bookSource").href =
        "https://ilibrary.ru/text/69/p." +
        (index + 1) +
        "/index.html";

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

window.addEventListener("hashchange", closeReader);

// УПРАВЛЕНИЕ СТРЕЛКАМИ КЛАВИАТУРЫ

document.addEventListener("keydown", event => {
    if (!reader.open) return;

    if (activeHighlight || event.shiftKey || readerNotes.isDrawerOpen() || event.target.closest("#readerNotes")) return;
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

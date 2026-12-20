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

// ЗАГРУЗКА ГЛАВЫ

function loadChapter(index, position = 0) {
    const chapter = novelChapters[index];

    if (!chapter) {
        return;
    }

    currentChapter = index;

    chapterSelect.value = index;

    document.getElementById("chapterTitle")
        .textContent = chapter.name;

    bookText.replaceChildren();

    bookText.style.fontSize = readerFontSize + "px";

    const fragment = document.createDocumentFragment();

    chapter.paragraphs.forEach(text => {
        const paragraph = document.createElement("p");

        paragraph.textContent = text;

        fragment.appendChild(paragraph);
    });

    bookText.appendChild(fragment);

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
    if (!reader.open) return;

    updateReadingProgress();
    saveReading();

    clearTimeout(readingTimer);
    reader.close();
    updateReadingButtons();

    document.body.style.overflow = "";
}

reader.addEventListener("cancel", event => {
    event.preventDefault();
    closeReader();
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

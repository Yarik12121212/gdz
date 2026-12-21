// Notes use chapter offsets just like highlights, but survive colour changes and erasing.
const readerNotes = (() => {
    const byId = id => document.getElementById(id);
    const panel = byId("readerNotes");
    const toggle = byId("toggleNotes");
    const editor = byId("noteEditor");
    const input = byId("noteText");
    const status = byId("noteStatus");
    const analysis = byId("analysisResult");
    const revision = byId("revisionResult");
    const narrow = matchMedia("(max-width: 959px)");
    const memory = new Map();
    let notes = [];
    let editing = null;
    let request = null;
    let devices = [];

    function key() {
        return readingStorageKey + "_notes_" + currentChapter;
    }

    function quote(note) {
        // The highlight offsets exclude paragraph separators. Restore them for the model.
        let offset = 0;
        const lines = [];
        for (const paragraph of novelChapters[currentChapter].paragraphs) {
            if (offset >= note.end) break;
            if (offset + paragraph.length > note.start) {
                lines.push(paragraph.slice(Math.max(0, note.start - offset), note.end - offset));
            }
            offset += paragraph.length;
        }
        return lines.join("\n").trim();
    }

    function visible(show) {
        const height = readerScroll.scrollHeight - readerScroll.clientHeight;
        const progress = height > 0 ? readerScroll.scrollTop / height : 0;
        panel.hidden = !show;
        toggle.setAttribute("aria-expanded", String(show));
        if (!narrow.matches) readerScroll.scrollTop = progress * (readerScroll.scrollHeight - readerScroll.clientHeight);
    }

    // Rebuild ranges after a colour change replaces the chapter's text nodes.
    function rangeFor(note) {
        const walker = document.createTreeWalker(bookText, NodeFilter.SHOW_TEXT);
        let offset = 0;
        const range = document.createRange();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const next = offset + node.length;
            if (note.start >= offset && note.start < next) range.setStart(node, note.start - offset);
            if (note.end <= next) {
                range.setEnd(node, note.end - offset);
                return range;
            }
            offset = next;
        }
    }

    function decorate(focus = editing) {
        if (!CSS.highlights) return;
        CSS.highlights.set("note-anchor", new Highlight(...notes.map(rangeFor).filter(Boolean)));
        if (focus) CSS.highlights.set("note-focus", new Highlight(rangeFor(focus)));
        else CSS.highlights.delete("note-focus");
    }

    // Match clicks on underlined passages without changing the existing colour controls.
    bookText.addEventListener("click", event => {
        if (event.target.closest("mark") || !window.getSelection().isCollapsed || editing) return;
        const {clientX: x, clientY: y} = event;
        const note = notes.find(item => [...rangeFor(item).getClientRects()].some(rect =>
            x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom));
        if (note) open(note);
    });

    function jump(note) {
        if (narrow.matches) visible(false);
        const range = rangeFor(note);
        const box = range.getClientRects()[0];
        if (box) readerScroll.scrollTop += box.top - readerScroll.getBoundingClientRect().top - 65;
        decorate(note);
        if (!CSS.highlights) {
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        }
    }

    function element(tag, text, className = "") {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        return el;
    }

    function renderDevices(container, items) {
        for (const device of items) {
            container.append(element("h4", device.name), element("q", device.quote),
                element("p", device.explanation));
        }
    }

    function list(focus = null) {
        editor.hidden = true;
        byId("notesOverview").hidden = false;
        byId("notesHeading").textContent = "Пометки к главе";
        toggle.textContent = notes.length ? "Пометки · " + notes.length : "Пометки";
        const container = byId("noteList");
        container.replaceChildren();
        for (const note of notes) {
            const card = element("article", "", "note-card");
            const link = element("button", quote(note), "note-link");
            link.title = "Перейти к цитате";
            link.onclick = () => jump(note);
            const edit = element("button", "Изменить");
            edit.onclick = () => {
                jump(note);
                open(note);
            };
            card.append(link);
            if (note.text) card.append(element("p", note.text));
            renderDevices(card, note.devices);
            card.append(edit);
            container.append(card);
            if (note === focus) panel.scrollTop = card.offsetTop - container.offsetTop;
        }
        decorate(focus);
    }

    function store(next, focus) {
        notes = next.sort((a, b) => a.start - b.start);
        try {
            localStorage.setItem(key(), JSON.stringify(notes));
            memory.delete(key());
        } catch {
            memory.set(key(), notes);
        }
        byId("noteStorageWarning").hidden = !memory.size;
        reset();
        list(focus);
    }

    function reset() {
        request?.abort();
        request = null;
        editing = null;
        devices = [];
        status.textContent = "";
        input.value = "";
        revision.hidden = analysis.hidden = true;
    }

    function mayLeave() {
        if (!editing) return true;
        const changed = input.value !== editing.text || devices !== editing.devices;
        return !changed || confirm("Закрыть без сохранения изменений в пометке?");
    }

    function load() {
        reset();
        const chapterLength = bookText.textContent.length;
        try {
            const saved = memory.get(key()) || JSON.parse(localStorage.getItem(key()) || "[]");
            notes = saved.filter(n => n && Number.isInteger(n.start) && Number.isInteger(n.end) &&
                n.start >= 0 && n.end > n.start && n.end <= chapterLength &&
                typeof n.text === "string" && Array.isArray(n.devices) &&
                n.devices.every(d => d && ["name", "quote", "explanation"].every(k => typeof d[k] === "string")));
        } catch {
            notes = [];
        }
        if (narrow.matches) visible(false);
        panel.scrollTop = 0;
        list();
    }

    function sync() {
        byId("saveNote").disabled = !!request || (!input.value.trim() && !devices.length);
        byId("reviseNote").disabled = !!request || !input.value.trim();
        byId("analyzeNote").disabled = !!request;
        byId("removeAnalysis").disabled = !!request;
    }

    function displayAnalysis() {
        analysis.hidden = !devices.length;
        const container = byId("deviceList");
        container.replaceChildren();
        renderDevices(container, devices);
    }

    function open(target, analyze = false) {
        if (!target || !mayLeave()) return;
        const {start, end} = target;
        reset();
        dismissHighlight();
        editing = notes.find(n => n.start === start && n.end === end) || {start, end, text: "", devices: []};
        const existing = notes.includes(editing);
        byId("notesHeading").textContent = existing ? "Пометка" : "Новая пометка";
        byId("notesOverview").hidden = true;
        editor.hidden = false;
        byId("noteQuote").textContent = quote(editing);
        byId("deleteNote").hidden = !existing;
        input.value = editing.text;
        devices = editing.devices;
        displayAnalysis();
        visible(true);
        panel.scrollTop = 0;
        decorate();
        sync();
        if (analyze) assist("analyze");
        else if (!devices.length) input.focus({preventScroll: true});
    }

    async function assist(task) {
        if (request || !editing) return;
        const revise = task === "revise";
        const passage = quote(editing);
        if (!revise && passage.length > passageLimit) {
            status.textContent = "Для разбора выдели отрывок до "+passageLimit.toLocaleString("ru-RU")+" символов.";
            status.scrollIntoView({block: "nearest"});
            return;
        }
        const original = input.value.trim();
        const controller = new AbortController();
        request = controller;
        const timer = setTimeout(() => controller.abort(), 60000);
        status.textContent = revise ? "Проверяю пометку…" : "Ищу выразительные средства…";
        revision.hidden = true;
        sync();
        status.scrollIntoView({block: "nearest"});
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                credentials: "omit",
                referrerPolicy: "origin",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify(revise
                    ? {task, quote: passage.slice(0, 1200), note: original}
                    : {task, quote: passage}),
                signal: controller.signal
            });
            if (!response.ok) throw new Error(String(response.status));
            const data = await response.json();
            if (request !== controller) return;
            status.textContent = "";
            if (revise) {
                if (original !== input.value.trim()) {
                    status.textContent = "Текст изменился. Запусти проверку ещё раз.";
                } else if (data.revision === original) {
                    status.textContent = "ИИ не предложил изменений.";
                } else {
                    byId("revisedText").textContent = data.revision;
                    revision.hidden = false;
                    revision.scrollIntoView({block: "nearest"});
                }
            } else if (data.devices.length) {
                devices = data.devices;
                displayAnalysis();
                analysis.scrollIntoView({block: "start"});
            } else {
                status.textContent = "ИИ не нашёл явных приёмов с точными цитатами. Попробуй выделить больше контекста.";
            }
        } catch (error) {
            if (request !== controller) return;
            status.textContent = error.message === "429"
                ? "Достигнут лимит запросов. Попробуй позже."
                : "ИИ сейчас не ответил. Можно повторить запрос или сохранить свою пометку.";
        } finally {
            clearTimeout(timer);
            if (request === controller) {
                request = null;
                sync();
                if (status.textContent) status.scrollIntoView({block: "nearest"});
            }
        }
    }

    function close() {
        if (!mayLeave()) return;
        reset();
        list();
        visible(false);
        readerScroll.focus({preventScroll: true});
    }

    toggle.onclick = () => panel.hidden ? visible(true) : close();
    byId("closeNotes").onclick = close;
    byId("newNote").onclick = () => open(activeHighlight);
    byId("analyzeSelection").onclick = () => open(activeHighlight, true);
    byId("analyzeNote").onclick = () => assist("analyze");
    byId("removeAnalysis").onclick = () => {
        devices = [];
        displayAnalysis();
        sync();
    };
    byId("reviseNote").onclick = () => assist("revise");
    input.oninput = () => {
        revision.hidden = true;
        sync();
    };
    byId("acceptRevision").onclick = () => {
        input.value = byId("revisedText").textContent;
        revision.hidden = true;
        sync();
    };
    byId("rejectRevision").onclick = () => { revision.hidden = true; };
    byId("saveNote").onclick = () => {
        const note = {...editing, text: input.value.trim(), devices};
        store([...notes.filter(n => n !== editing), note], note);
    };
    byId("deleteNote").onclick = () => {
        if (confirm("Удалить пометку и её разбор?")) store(notes.filter(n => n !== editing));
    };
    byId("cancelNote").onclick = () => {
        if (mayLeave()) {
            reset();
            list();
        }
    };
    narrow.onchange = () => visible(!!editing || !narrow.matches);
    visible(!narrow.matches);
    return {load, decorate, mayLeave, reset, close, quote, isEditing: () => !!editing,
        isDrawerOpen: () => narrow.matches && !panel.hidden};
})();

// Online editions are requested by the reader only after the user presses Read.
const onlineReader = (() => {
    const edition = book => onlineEditions[books.indexOf(book)];
    const pageKey = book => "iivanych_online_" + books.indexOf(book);

    function pages(book) {
        const {volumes} = edition(book);
        const chapters = [];
        for (const [index, volume] of volumes.entries()) {
            for (let n = volume.first; n <= volume.last; n++) {
                const title = volume.sections?.[n];
                const prefix = volumes.length > 1 ? "Том " + (index + 1) + " · " : "";
                const name = prefix + "Стр. " + n + (title ? " · " + title : "");
                chapters.push({
                    name, source: "https://litmir.club/br/?b=" + volume.id + (n > 1 ? "&p=" + n : ""),
                    start: n === volume.first && volume.start,
                    stop: n === volume.last && volume.stop
                });
            }
        }
        return chapters;
    }

    async function readPage(chapter, signal) {
        if (chapter.paragraphs) return;
        const response = await fetch(chapter.source, {
            signal, referrerPolicy: "no-referrer", credentials: "omit", redirect: "error"
        });
        if (!response.ok) throw new Error("Не удалось открыть страницу.");
        // Inert template: never insert third-party nodes, URLs, scripts or styles in the app.
        const template = document.createElement("template");
        template.innerHTML = await response.text();
        const text = template.content.querySelector(".page_text");
        const paragraphs = [];
        if (text) {
            let include = !chapter.start;
            for (const block of text.children) {
                if (chapter.start && block.getAttribute("name") === chapter.start) include = true;
                if (chapter.stop && block.getAttribute("name") === chapter.stop) break;
                if (!include || !block.matches("p, a.fb2-title, a.fb2-title-main, div[class^=fb2-]")) continue;
                block.querySelectorAll("script,style,noscript,iframe").forEach(el => el.remove());
                block.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
                const lines = block.querySelectorAll("p");
                for (const line of lines.length ? lines : [block]) {
                    const value = line.textContent.trim();
                    if (value) paragraphs.push(value);
                }
            }
        }
        if (!paragraphs.length) throw new Error("В этой версии страница недоступна.");
        chapter.paragraphs = paragraphs;
    }

    function showFrame(book, restart) {
        const {url, count = 1, unit = "Страница", viewer} = edition(book);
        const dialog = document.createElement("dialog");
        dialog.className = "edition-view";
        dialog.setAttribute("aria-label", book.title);
        dialog.innerHTML = `<header><strong></strong><a target="_blank" rel="noopener noreferrer">Источник ↗</a>
            <button type="button" class="study-control">Закрыть</button></header>
            <div class="edition-sheet"><p role="status">Открываю издание…</p></div>
            <footer><button class="study-control">Назад</button>
            <select aria-label="Выбрать страницу"></select>
            <button class="study-control">Далее</button></footer>`;
        dialog.querySelector("strong").textContent = book.title;
        const sheet = dialog.querySelector(".edition-sheet");
        const link = dialog.querySelector("a");
        const [close, prev, next] = dialog.querySelectorAll("button");
        const select = dialog.querySelector("select");
        dialog.querySelector("footer").hidden = count === 1;
        for (let i = 1; i <= count; i++) select.add(new Option(unit + " " + i + " из " + count, i));
        function go(n) {
            if (n < 1 || n > count) return;
            const target = new URL(url.replace("{n}", n).replace("{nn}", String(n).padStart(2, "0")));
            if (n > 1 && !url.includes("{")) target.pathname += n + "/";
            const frame = document.createElement("iframe");
            frame.title = book.title + " · " + unit + " " + n;
            frame.referrerPolicy = "no-referrer";
            frame.setAttribute("sandbox", viewer ? "allow-scripts allow-same-origin allow-forms" : "");
            frame.src = link.href = target.href;
            sheet.querySelector("iframe")?.remove();
            sheet.append(frame);
            select.value = String(n);
            prev.disabled = n === 1;
            next.disabled = n === count;
            try { localStorage.setItem(pageKey(book) + "_page", n); } catch {}
        }
        prev.onclick = () => go(+select.value - 1);
        next.onclick = () => go(+select.value + 1);
        select.onchange = () => go(+select.value);
        const dismiss = () => dialog.close();
        close.onclick = dismiss;
        window.addEventListener("hashchange",dismiss);
        const overflow = document.body.style.overflow;
        dialog.onclose = () => {
            window.removeEventListener("hashchange",dismiss);
            document.body.style.overflow = overflow;
            dialog.remove();
        };
        document.body.append(dialog);
        dialog.showModal();
        document.body.style.overflow = "hidden";
        let n = 1;
        try { if (!restart) n = Number(localStorage.getItem(pageKey(book) + "_page")); } catch {}
        go(Number.isInteger(n) && n > 0 && n <= count ? n : 1);
    }
    return {edition, pageKey, pages, readPage, showFrame};
})();

// Store only an explicitly saved personal edition on this browser's origin.
// IDs match the permanent library IDs. Reading progress uses the text digest.
const personalLibrary = (() => {
    function run(mode, operation) {
        return new Promise((resolve,reject) => {
            const open = indexedDB.open("iivanych-personal-library",1);
            open.onupgradeneeded = () => open.result.createObjectStore("books");
            open.onblocked = open.onerror = () => reject(new Error("Хранилище недоступно."));
            open.onsuccess = () => {
                const db = open.result;
                try {
                    const tx = db.transaction("books",mode);
                    const request = operation(tx.objectStore("books"));
                    tx.oncomplete = () => resolve(request.result);
                    tx.onabort = () => reject(new Error("Не удалось обновить библиотеку."));
                } catch (e) { reject(e); }
                finally { db.close(); }
            };
        });
    }
    return {
        ids: () => run("readonly",s => s.getAllKeys()),
        get: id => run("readonly",s => s.get(id)),
        save: (id,value) => run("readwrite",s => s.put(value,id)),
        remove: id => run("readwrite",s => s.delete(id))
    };
})();

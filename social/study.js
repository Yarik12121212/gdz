const SocialStudy = (() => {
    const modes = [
        ["rephrase", "Перефразировать", "✦"],
        ["shorten", "Уменьшить", "−"],
        ["expand", "Увеличить", "+"]
    ];

    function el(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    }

    function link(id, label, cls = "") {
        const node = el("a", cls, label);
        node.href = id ? "#social?id=" + id : "#social";
        return node;
    }

    function book(compact = false) {
        const panel = compact ? el("div", "ss-book compact") : link(null, "", "ss-book");
        const cover = el("img");
        cover.src = "social/cover.jpg";
        cover.alt = "Обложка учебника «Обществознание», 10 класс";
        const info = el("div");
        info.append(el("small", "", "10 класс   /   2026   /   Базовый уровень"),
            el("h2", "", "Обществознание"),
            el("p", "", "П. В. Андреев, В. А. Кононов, В. Р. Мединский и др. Под редакцией Д. А. Медведева."),
            el("p", "ss-meta", "28 параграфов · Ответы и краткие пересказы"));
        if (!compact) info.append(el("span", "ss-cta", "Открыть оглавление  →"));
        panel.append(cover, info);
        return panel;
    }

    function contents(root, units) {
        const search = el("input", "ss-search");
        search.type = "search";
        search.placeholder = "Номер или название параграфа";
        search.setAttribute("aria-label", "Поиск по оглавлению");
        const list = el("div", "ss-list");
        root.replaceChildren(book(true), search, list);
        const normalize = s => s.toLowerCase().replaceAll("ё", "е").replace(/§\s*/g, "").trim();
        function filter() {
            list.replaceChildren();
            const query = normalize(search.value);
            let section, chapter;
            for (const unit of units) {
                if (/^\d+$/.test(query) ? unit.id !== query :
                    !normalize(unit.chapter + " " + unit.title).includes(query)) continue;
                if (chapter !== unit.chapter) {
                    chapter = unit.chapter;
                    section = el("section", "ss-section");
                    const [number, ...name] = chapter.split(". ");
                    const title = el("h2", "", name.join(". "));
                    title.prepend(el("small", "", number));
                    section.append(title);
                    list.append(section);
                }
                const numbered = /^\d+$/.test(unit.id);
                const row = link(unit.id, "", numbered ? "ss-row" : "ss-row ss-review");
                row.append(el("b", "", numbered ? "§ " + unit.id : "✓"),
                    el("span", "", unit.title.replace(/^§ \d+\. /, "")),
                    el("small", "", "с. " + unit.start), el("i", "", "→"));
                section.append(row);
            }
            if (!list.childElementCount) list.append(el("p", "", "Ничего не найдено. Попробуйте другое название."));
        }
        search.oninput = filter;
        filter();
    }

    function answerCard(item, endpoint) {
        const card = el("article", "ss-answer");
        const number = item.number ? "Задание " + item.number + "  ·  " : "";
        const example = ["Рассуждаем", "Исследуем", "Вопросы для обсуждения"].includes(item.group);
        const meta = el("small", "", number + "С. " + item.page + (example ? "  ·  Пример ответа" : ""));
        const heading = el("h3", "", item.question);
        const answer = el("p", "", item.answer);
        const controls = el("div", "ss-actions");
        const status = el("span");
        status.setAttribute("role", "status");
        const reset = el("button", "ss-reset", "Вернуть оригинал");
        reset.hidden = true;
        reset.onclick = () => {
            answer.textContent = item.answer;
            status.textContent = "";
            reset.hidden = true;
        };
        card.append(meta, heading, answer, controls);
        const foot = el("div", "ss-status");
        foot.append(status, reset);
        card.append(foot);
        if (item.links) {
            const sources = el("div", "ss-sources");
            for (const [label, url] of item.links) {
                const a = el("a", "", label + " ↗");
                a.href = url;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                sources.append(a);
            }
            card.append(sources);
        }
        for (const [mode, label, sign] of modes) {
            const button = el("button", "", label);
            const icon = el("span", "", sign);
            icon.setAttribute("aria-hidden", "true");
            button.prepend(icon);
            button.onclick = async () => {
                const current = answer.textContent;
                const buttons = card.querySelectorAll("button");
                buttons.forEach(b => b.disabled = true);
                status.textContent = "ИИВАНЫЧ готовит ответ…";
                try {
                    const response = await fetch(endpoint, {
                        method: "POST",
                        headers: {"Content-Type": "application/json"},
                        body: JSON.stringify({task: "rewrite", mode, question: item.question, answer: current}),
                        signal: AbortSignal.timeout(45000)
                    });
                    if (!response.ok) {
                        status.textContent = response.status === 429 ? "Лимит запросов. Попробуйте через минуту."
                            : response.status === 502 ? "Не удалось изменить текст. Попробуйте ещё раз."
                            : "ИИ сейчас недоступен. Попробуйте позже.";
                        return;
                    }
                    const result = await response.json();
                    if (typeof result.answer !== "string" || !result.answer.trim()) throw new Error();
                    answer.textContent = result.answer;
                    status.textContent = "Версия ИИ · Сверьте факты";
                    reset.hidden = false;
                } catch {
                    status.textContent = "Нет ответа от ИИ. Проверьте соединение и повторите.";
                } finally {
                    buttons.forEach(b => b.disabled = false);
                }
            };
            controls.append(button);
        }
        return card;
    }

    function lesson(root, units, index, data, endpoint) {
        const unit = units[index];
        const pages = unit.start === unit.end ? unit.start : unit.start + "–" + unit.end;
        const title = el("header", "ss-heading");
        title.append(el("small", "", unit.chapter + "   /   с. " + pages), el("h2", "", unit.title));
        const jumps = el("nav", "ss-jumps");
        jumps.setAttribute("aria-label", "Разделы урока");
        title.append(jumps);
        root.replaceChildren(title);
        function group(label, cls) {
            const section = el("section", cls);
            const h = el("h2", "", label);
            h.tabIndex = -1;
            const button = el("button", "", label);
            button.onclick = () => {
                h.focus({preventScroll: true});
                section.scrollIntoView({block: "start"});
            };
            jumps.append(button);
            section.append(h);
            root.append(section);
            return section;
        }
        let current, section;
        for (const item of data.items) {
            if (item.group !== current) {
                current = item.group;
                section = group(current, "ss-group");
            }
            section.append(answerCard(item, endpoint));
        }
        if (data.summary.length) {
            const summary = group("Краткий пересказ", "ss-summary");
            for (const part of data.summary) {
                const h = el("h3", "", part.title);
                h.append(el("small", "", "с. " + part.page));
                summary.append(h, el("p", "", part.text));
            }
        }
        const nav = el("nav", "ss-nav");
        if (index) nav.append(link(units[index - 1].id, "← Назад"));
        nav.append(link(null, "Оглавление"));
        if (index + 1 < units.length) nav.append(link(units[index + 1].id, "Далее →"));
        root.append(nav);
        const top = el("button", "ss-up", "↑");
        top.setAttribute("aria-label", "К началу урока");
        top.onclick = () => window.scrollTo(0, 0);
        root.append(top);
    }

    async function read(name) {
        const response = await fetch("social/" + name + ".json");
        if (!response.ok) throw new Error();
        return response.json();
    }

    async function open(parent, id, endpoint) {
        const root = el("div", "ss", "Загружаем учебник…");
        parent.replaceChildren(root);
        try {
            const units = await read("contents");
            if (!id) return contents(root, units);
            const index = units.findIndex(unit => unit.id === id);
            if (index === -1) return root.replaceChildren(link(null, "Такого раздела нет. Открыть оглавление"));
            const data = await read(units[index].id);
            if (root.isConnected) lesson(root, units, index, data, endpoint);
        } catch {
            const retry = el("button", "ss-cta", "Не удалось загрузить. Повторить");
            retry.onclick = () => open(parent, id, endpoint);
            root.replaceChildren(retry);
        }
    }

    return {book, open};
})();

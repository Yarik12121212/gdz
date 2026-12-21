const SocialStudy = (() => {
    const modes = [
        ["rephrase", "Перефразировать", "↻"],
        ["shorten", "Уменьшить", "−"],
        ["expand", "Увеличить", "+"]
    ];

    function el(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    }

    function link(id, label, cls = "study-control") {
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
        if (!compact) info.append(el("span", "ss-cta study-control", "Открыть оглавление"));
        panel.append(cover, info);
        return panel;
    }

    const normalize = s => s.toLowerCase().replaceAll("ё", "е").trim();
    const cache = new Map();
    function loadUnit(unit) {
        if (!cache.has(unit.id)) {
            cache.set(unit.id, read(unit.id).catch(error => {
                cache.delete(unit.id);
                throw error;
            }));
        }
        return cache.get(unit.id);
    }

    function parts(data, unit) {
        if (!data.summary.length) return [];
        return [
            {title: "Главная мысль", text: data.mainIdea, page: unit.start},
            ...data.summary,
            {title: "Пример", text: data.example, page: unit.start}
        ];
    }

    function lookup(units, initial, local = false) {
        const panel = el("div", "ss-lookup");
        const search = el("input", "ss-search");
        search.type = "search";
        search.placeholder = "Тема, вопрос или § 13";
        search.setAttribute("aria-label", "Поиск по учебнику");
        search.value = initial;
        const status = el("div", "ss-count");
        status.setAttribute("role", "status");
        const list = el("div", "ss-list");
        panel.append(search, status, list);
        let timer, revision = 0;
        function update() {
            const query = search.value.trim();
            const token = ++revision;
            clearTimeout(timer);
            list.replaceChildren();
            status.textContent = "";
            if (!local) {
                const hash = "#social" + (query ? "?q=" + encodeURIComponent(query) : "");
                history.replaceState(null, "", hash);
            }
            if (!query && local) return;
            const number = query.match(/^(?:§|№|параграф)?\s*(\d+)$/i)?.[1];
            const page = query.match(/^(?:с|стр|страница)\.?\s*(\d+)$/i)?.[1];
            const words = normalize(query).match(/[а-яa-z0-9]+/g) || [];
            const matches = text => {
                const value = normalize(text);
                return words.length && words.every(w => value.includes(w));
            };
            let section, chapter, count = 0;
            for (const unit of units) {
                if (query && !(number ? unit.id === number : page ?
                    unit.start <= +page && unit.end >= +page : matches(unit.chapter + " " + unit.title))) continue;
                if (chapter !== unit.chapter) {
                    chapter = unit.chapter;
                    section = el("section", "ss-section");
                    const [label, ...name] = chapter.split(". ");
                    const title = el("h2", "", name.join(". "));
                    title.prepend(el("small", "", label));
                    section.append(title);
                    list.append(section);
                }
                const numbered = /^\d+$/.test(unit.id);
                const row = link(unit.id, "", numbered ? "ss-row" : "ss-row ss-review");
                row.append(el("b", "", numbered ? "§ " + unit.id : "✓"),
                    el("span", "", unit.title.replace(/^§ \d+\. /, "")),
                    el("small", "", "с. " + unit.start), el("i", "", "→"));
                section.append(row);
                count++;
            }
            if (!query) return;
            const report = () => status.textContent = count ? "Найдено совпадений — " + count :
                "Ничего не найдено. Попробуйте другое слово или номер параграфа.";
            if (number || page || !words.length) return report();
            status.textContent = "Ищем в вопросах, ответах и пересказах…";
            timer = setTimeout(async () => {
                const results = await Promise.allSettled(units.map(loadUnit));
                if (revision !== token || !panel.isConnected) return;
                const hits = [];
                function hit(unit, target, label, text) {
                    if (!matches(text)) return;
                    const pos = normalize(text).indexOf(words[0]);
                    const offset = Math.max(0, pos - 55);
                    const row = link(unit.id, "", "ss-hit");
                    row.href += "&at=" + target + "&q=" + encodeURIComponent(query);
                    row.append(el("small", "", unit.title + " · " + label));
                    const snippet = el("span");
                    snippet.append((offset ? "…" : "") + text.slice(offset, pos),
                        el("mark", "", text.slice(pos, pos + words[0].length)),
                        text.slice(pos + words[0].length, pos + 135) + (text.length > pos + 135 ? "…" : ""));
                    row.append(snippet);
                    hits.push(row);
                }
                results.forEach((result, i) => {
                    if (result.status !== "fulfilled") return;
                    const data = result.value, unit = units[i];
                    data.items.forEach((item, n) => {
                        const ref = item.number ? " № " + item.number : "";
                        hit(unit, "q" + n, "Вопрос" + ref, item.question);
                        hit(unit, "a" + n, "Ответ" + ref, item.answer);
                    });
                    parts(data, unit).forEach((part, n) =>
                        hit(unit, "s" + n, "Пересказ", part.title + ". " + part.text));
                });
                count += hits.length;
                report();
                if (results.some(r => r.status === "rejected")) status.textContent += " Часть материалов недоступна.";
                const more = el("button", "ss-cta study-control", "Показать ещё");
                list.append(more);
                more.onclick = () => {
                    more.before(...hits.splice(0, 20));
                    more.hidden = !hits.length;
                };
                more.onclick();
            }, 200);
        }
        search.oninput = update;
        update();
        return panel;
    }

    function answerCard(item, endpoint) {
        const card = el("article", "ss-answer");
        const number = item.number ? "Задание " + item.number + "  ·  " : "";
        const example = ["Рассуждаем", "Исследуем", "Вопросы для обсуждения"].includes(item.group);
        const meta = el("small", "", number + "С. " + item.page + (example ? "  ·  Пример ответа" : ""));
        const heading = el("h3", "", item.question);
        const answer = el("p", "", item.answer);
        card.append(meta, heading, answer);
        addEditor(card, endpoint, item.question, () => answer.textContent, text => {
            answer.textContent = text ?? item.answer;
        });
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
        return card;
    }

    function addEditor(card, endpoint, question, getText, render, summary = false) {
        const controls = el("div", "ss-actions");
        controls.setAttribute("role", "group");
        controls.setAttribute("aria-label", question);
        const status = el("span");
        status.setAttribute("role", "status");
        const reset = el("button", "ss-reset study-control", card.classList.contains("ss-summary") ? "Вернуться к пунктам" : "Вернуть оригинал");
        reset.hidden = true;
        reset.onclick = () => {
            render(null);
            status.textContent = "";
            reset.hidden = true;
        };

        const foot = el("div", "ss-status");
        foot.append(status, reset);
        card.append(controls, foot);
        for (const [mode, label, sign] of modes) {
            const button = el("button", "study-control", label);
            const icon = el("span", "", sign);
            icon.setAttribute("aria-hidden", "true");
            button.prepend(icon);
            button.onclick = async () => {
                const current = getText();
                if (summary && current.length > 5000) {
                    status.textContent = "В пересказе больше 5 000 знаков. Сократите отдельные пункты.";
                    return;
                }
                const buttons = summary ? card.closest(".ss-summary").querySelectorAll("button") : [...controls.children, reset];
                buttons.forEach(b => b.disabled = true);
                status.textContent = summary ? "ИИВАНЫЧ готовит пересказ…" : "ИИВАНЫЧ готовит ответ…";
                try {
                    const response = await fetch(endpoint, {
                        method: "POST",
                        headers: {"Content-Type": "application/json"},
                        body: JSON.stringify({task: "rewrite", mode, question, answer: current, summary}),
                        signal: AbortSignal.timeout(summary ? 90000 : 45000)
                    });
                    if (!response.ok) {
                        status.textContent = response.status === 429 ? "Лимит запросов. Попробуйте через минуту."
                            : response.status === 502 ? "Не удалось изменить текст. Попробуйте ещё раз."
                            : "ИИ сейчас недоступен. Попробуйте позже.";
                        return;
                    }
                    const result = await response.json();
                    if (typeof result.answer !== "string" || !result.answer.trim()) throw new Error();
                    render(result.answer);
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
    }

    function lesson(root, units, index, data, endpoint, at, query) {
        const unit = units[index];
        const pages = unit.start === unit.end ? unit.start : unit.start + "–" + unit.end;
        const title = el("div", "ss-heading");
        title.append(el("small", "", unit.chapter + "   /   с. " + pages), el("h2", "", unit.title));
        const jumps = el("nav", "ss-jumps");
        jumps.setAttribute("aria-label", "Разделы урока");
        title.append(jumps);
        root.replaceChildren(title, lookup(units, "", true));
        const targets = new Map();
        function group(label, cls) {
            const section = el("section", cls);
            const h = el("h2", "", label);
            h.tabIndex = -1;
            const button = el("button", "study-control", label);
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
        for (const [i, item] of data.items.entries()) {
            if (item.group !== current) {
                current = item.group;
                section = group(current, "ss-group");
            }
            const card = answerCard(item, endpoint);
            section.append(card);
            targets.set("q" + i, card.querySelector("h3"));
            targets.set("a" + i, card.querySelector("p"));
        }
        if (data.summary.length) {
            const summary = group("Краткий пересказ", "ss-summary");
            const sections = parts(data, unit);
            const paragraphs = sections.map(part => el("p", "", part.text));
            const getSummary = () => version.textContent || sections.map((part, i) =>
                part.title + "\n" + paragraphs[i].textContent).join("\n\n");
            const version = el("p");
            version.hidden = true;
            const source = [];
            addEditor(summary, endpoint, unit.title, getSummary, text => {
                source.forEach(node => node.hidden = text !== null);
                version.textContent = text ?? "";
                version.hidden = text === null;
            }, true);
            summary.append(version);
            for (const [i, part] of sections.entries()) {
                const h = el("h3", "", part.title);
                if (i && i <= data.summary.length) h.append(el("small", "", "с. " + part.page));
                targets.set("s" + i, h);
                const block = el("div", "ss-part");
                const paragraph = paragraphs[i];
                block.append(paragraph);
                addEditor(block, endpoint, unit.title + " · " + part.title, () => paragraph.textContent, text => {
                    paragraph.textContent = text ?? part.text;
                }, true);
                source.push(h, block);
            }
            summary.append(...source);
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
        const target = targets.get(at);
        if (target) {
            target.classList.add("ss-found");
            if (query) {
                const back = link(null, "← К результатам поиска", "ss-return");
                back.href += "?q=" + encodeURIComponent(query);
                target.before(back);
            }
            requestAnimationFrame(() => target.scrollIntoView({block: "start"}));
        }
    }

    async function read(name) {
        const response = await fetch("social/" + name + ".json?v=2");
        if (!response.ok) throw new Error();
        return response.json();
    }

    let catalog;
    function contents() {
        catalog ??= read("contents").catch(error => {
            catalog = null;
            throw error;
        });
        return catalog;
    }

    async function open(parent, id, endpoint) {
        const root = el("div", "ss", "Загружаем учебник…");
        parent.replaceChildren(root);
        try {
            const params = new URLSearchParams(location.hash.split("?")[1]);
            const query = params.get("q") || "";
            const units = await contents();
            if (!root.isConnected) return;
            if (!id) return root.replaceChildren(book(true), lookup(units, query));
            const index = units.findIndex(unit => unit.id === id);
            if (index === -1) return root.replaceChildren(link(null, "Такого раздела нет. Открыть оглавление"));
            const data = await loadUnit(units[index]);
            if (root.isConnected) lesson(root, units, index, data, endpoint, params.get("at"), query);
        } catch {
            const retry = el("button", "ss-cta study-control", "Не удалось загрузить. Повторить");
            retry.onclick = () => open(parent, id, endpoint);
            root.replaceChildren(retry);
        }
    }

    return {book, open, contents};
})();

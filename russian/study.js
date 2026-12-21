const RussianStudy = (() => {
    const base = "russian/";
    const pdf = base + "gusarova.pdf";
    let bookData, documentPromise;
    const node = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    };
    function link(label, url, cls = "") {
        const a = node("a", cls, label);
        a.href = url;
        if (!url.startsWith("#")) {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
        }
        return a;
    }
    function action(text, handler, cls) {
        const button = node("button", cls, text);
        button.classList.add("study-control");
        button.type = "button";
        button.onclick = handler;
        return button;
    }
    const route = (tab, id, q) => "#russian?" + new URLSearchParams({
        tab, ...(id ? {id} : {}), ...(q ? {q} : {})
    });
    function tabs(selected) {
        const nav = node("nav", "ru-tabs");
        nav.setAttribute("aria-label", "Учебник Гусаровой");
        for (const [tab, title] of [["tasks","Упражнения"],["topics","Теория"],["read","Читать учебник"]]) {
            const a = link(title,route(tab),"study-control");
            if (selected === tab) a.setAttribute("aria-current","page");
            nav.append(a);
        }
        return nav;
    }
    function book() {
        const root = node("article","ru-book");
        const block = node("div","ru-cover");
        const cover = link("",route("tasks"));
        const image = node("img");
        image.src = base + "cover.png";
        image.alt = "Открыть учебник русского языка И. В. Гусаровой";
        cover.append(image);
        const info = node("div");
        info.append(node("span","ru-label","10 КЛАСС  /  2024"),node("h2","","Русский язык"),
            node("p","","И. В. Гусарова · Просвещение"),node("small","","Базовый и углублённый уровни"));
        block.append(cover,info,tabs("tasks"));
        root.append(block);
        return root;
    }
    const normalize = s => s.toLowerCase().replace(/ё/g,"е").replace(/[\s\u0301]+/g," ").trim();
    function catalog(root, data, tab, query) {
        const theory = tab === "topics";
        const input = node("input");
        input.type = "search";
        input.placeholder = theory ? "Тема, § или страница" : "Номер, слово из задания или страница";
        input.setAttribute("aria-label",input.placeholder);
        input.value = query;
        const results = node("div","ru-index");
        const status = node("small");
        status.setAttribute("role","status");
        const entries = Object.entries(data[tab]).map(([id,t]) =>
            [id,t,normalize((theory ? t.title : data.topics[t.sec].title) + " " + t.text)]);
        function draw() {
            const q = normalize(input.value);
            const pg = /^(?:с|стр|страница)\.?\s*(\d+)$/.exec(q);
            const n = /^(?:№|упр\.?|упражнение|§)?\s*(\d+)$/.exec(q);
            const rows = entries.filter(([id,t,text]) => pg ? t.page<=+pg[1] && t.stop>=+pg[1] :
                n ? +id===+n[1] : text.includes(q));
            status.textContent = rows.length ? "Найдено " + rows.length : "Совпадений нет. Попробуй номер или часть названия.";
            const body = document.createDocumentFragment();
            let grid;
            for (const [id,t] of rows) {
                if (!theory && !q) {
                    if ((id-1)%50===0) {
                        grid = node("div","ru-grid");
                        body.append(node("h3","","Упражнения " + id + "–" + Math.min(+id+49,303)),grid);
                    }
                    const a=link(id,route(tab,id),"ru-chip study-control");
                    a.setAttribute("aria-label","Упражнение " + id);
                    a.title=data.topics[t.sec].title;
                    grid.append(a);
                } else {
                    const a = link("",route(tab,id,input.value),"ru-row");
                    a.append(node("b","",(theory?"§ ":"№ ")+id),node("strong","",theory?t.title:data.topics[t.sec].title),
                        node("small","","с. "+t.page));
                    body.append(a);
                }
            }
            results.replaceChildren(body);
        }
        input.oninput = draw;
        input.onkeydown = e => { if(e.key==="Enter") results.querySelector("a")?.click(); };
        root.append(input,status,results);
        draw();
    }
    async function loadPDF() {
        const lib = await import("./pdfjs/pdf.min.mjs");
        lib.GlobalWorkerOptions.workerSrc = new URL(base+"pdfjs/pdf.worker.min.mjs",document.baseURI).href;
        return lib.getDocument({url:pdf, isEvalSupported:false}).promise;
    }
    function viewer(root,start,stop,y=0) {
        const controls = node("div","ru-pager");
        const area = node("div","ru-page");
        const number = node("input");
        number.type="number"; number.min=start; number.max=stop;
        number.setAttribute("aria-label","Страница");
        let page=start;
        const before = action("Назад",()=>show(page-1));
        const after = action("Далее",()=>show(page+1));
        const zoom = action("Увеличить",()=> {
            zoom.textContent=area.classList.toggle("zoom")?"Уместить":"Увеличить";
        });
        const direct=link("Открыть PDF",pdf);
        const tools=node("div","ru-tools");
        tools.append(zoom,direct);
        const label=node("label","","С. ");
        label.append(number);
        if(start!==stop) controls.append(before,label,node("small","","из "+stop),after);
        root.append(controls,area,tools);
        async function show(n) {
            page=Math.max(start,Math.min(stop,Math.round(n)||start));
            number.value=page;
            before.disabled=page===start;
            after.disabled=page===stop;
            direct.href=pdf+"#page="+(page+1);
            const current=page;
            area.replaceChildren(node("p","","Загружаем страницу…"));
            try {
                documentPromise ??= loadPDF().catch(e=>{documentPromise=null;throw e;});
                const doc=await documentPromise;
                const src=await doc.getPage(current+1);
                const canvas=node("canvas");
                const viewport=src.getViewport({scale:2.8});
                canvas.width=viewport.width; canvas.height=viewport.height;
                canvas.setAttribute("aria-label","Учебник, страница "+current);
                await src.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
                if(page!==current) return;
                area.replaceChildren(canvas);
                area.scrollTop=current===start?Math.max(0,y-30)*canvas.clientHeight/src.view[3]:0;
                area.scrollLeft=0;
            } catch {
                if(page===current) area.replaceChildren(link("Открыть страницу в PDF",direct.href));
            }
        }
        number.onchange=()=>show(+number.value);
        show(start);
    }
    function helpBox(panel, task, topic, endpoint, id) {
        const output=node("div","ru-response");
        output.setAttribute("role","status");
        const controls=node("div","ru-tools");
        const words=node("div","ru-tools");
        const cache=new Map();
        async function solve(word="") {
            if(cache.has(word)) return display(word,cache.get(word));
            const buttons=panel.querySelectorAll("button");
            buttons.forEach(b=>b.disabled=true);
            output.textContent="ИИВАНЫЧ разбирает задание…";
            try {
                const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
                    body:JSON.stringify({task:"russian",exercise:task.text,title:topic.title,word,
                        theory:topic.text.slice(0,3200)}),signal:AbortSignal.timeout(115000)});
                if(!res.ok) {
                    output.textContent=res.status===429?"Лимит запросов. Повтори через минуту.":"Разбор не получен. Попробуй ещё раз или открой решение по ссылке.";
                    return;
                }
                const answer=(await res.json()).answer;
                if(!answer) throw new Error();
                cache.set(word,answer);
                display(word,answer);
            } catch {
                output.textContent="Не удалось загрузить разбор. Проверь соединение и повтори.";
            } finally {buttons.forEach(b=>b.disabled=false);}
        }
        function display(word,text) {
            output.replaceChildren(node("h3","",word||"Разбор № "+id),
                node("small","","Ответ ИИ. Сверь с учебником и готовым решением."),node("p","ru-result",text));
        }
        controls.append(action("Разобрать задание с ИИ",()=>solve(),"ru-main"));
        panel.append(controls);
        if(task.gaps.length) {
            const detail=node("details");
            detail.append(node("summary","","Разобрать отдельное слово с ИИ"),words);
            for(const word of task.gaps) words.append(action(word,()=> {
                for(const b of words.children)b.setAttribute("aria-pressed",b.textContent===word);
                solve(word);
                output.scrollIntoView({block:"nearest"});
            },"ru-word"));
            panel.append(detail);
        }
        panel.append(output);
    }
    function lesson(root,data,tab,id,q,endpoint) {
        const t=data[tab][id], theory=tab==="topics";
        const topic=theory?t:data.topics[t.sec];
        const panel=node("section","ru-panel");
        root.append(panel);
        panel.append(node("span","ru-label",(theory?"ТЕОРИЯ":"УПРАЖНЕНИЕ № "+id)+"  /  С. "+t.page),
            node("h2","","§ "+(theory?id:t.sec)+". "+topic.title));
        if(theory) {
            panel.append(node("p","",t.note));
            const list=node("div","ru-tools");
            for(const n of t.ex) list.append(link("№ "+n,route("tasks",n),"ru-chip study-control"));
            panel.append(list);
            viewer(panel,t.page,t.stop,t.y);
        } else {
            panel.append(link("Открыть теорию",route("topics",t.sec)));
            const original=node("details");
            original.append(node("summary","","Задание на странице "+t.page));
            original.ontoggle=()=>{
                if(original.open && original.childElementCount===1) viewer(original,t.page,t.stop,t.y);
            };
            panel.append(original);
            original.open = !t.answer;
            const ready=node("section","ru-panel");
            root.append(ready);
            if(t.answer)ready.append(node("h3","","Вариант решения"),node("p","ru-result",t.answer));
            if(t.rules?.length) {
                ready.append(node("h3","","Почему так пишется"));
                for(const [w,r] of t.rules){
                    const row=node("div","ru-rule");
                    row.append(node("b","",w),node("span","",r));
                    ready.append(row);
                }
            }
            ready.append(node("h3","","Готовые решения на других сайтах"));
            const sources=node("div","ru-tools");
            sources.append(link("Помогалка ↗","https://pomogalka.me/10-klass/russkij-yazyk/gusarova/uprazhnenie-"+id+"/","ru-chip study-control"),
                link("Мегарешеба ↗","https://megaresheba.ru/gdz/russkij-yazyk/10-klass/gusarova/"+id+"-nomer","ru-chip study-control"));
            ready.append(sources,node("small","","Сверь условие с учебником 2024 года. В других изданиях оно может отличаться."));
            helpBox(ready,t,topic,endpoint,id);
        }
        const nav=node("nav","ru-tools");
        if(id>1)nav.append(link("Назад · "+(id-1),route(tab,id-1,q),"ru-chip study-control"));
        nav.append(link("К списку",route(tab,null,q),"ru-chip study-control"));
        if(data[tab][id+1])nav.append(link("Далее · "+(id+1),route(tab,id+1,q),"ru-chip study-control"));
        root.append(nav);
    }
    async function open(parent,params,endpoint,back) {
        const tab=["topics","read"].includes(params.get("tab"))?params.get("tab"):"tasks";
        const id=Number(params.get("id")),q=params.get("q")||"";
        const root=node("div","ru-book");
        parent.replaceChildren(root);
        back.onclick=()=>location.hash=id?route(tab,null,q):"#subject?id=0";
        root.append(node("span","ru-label","И. В. ГУСАРОВА  /  10 КЛАСС  /  2024"),tabs(tab));
        if(tab==="read")return viewer(root,1,480);
        const status=node("p","","Загрузка учебника…");
        root.append(status);
        try {
            bookData ??= fetch(base+"book.json?v=2").then(r=>{
                if(!r.ok)throw new Error();
                return r.json();
            }).catch(e=>{bookData=null;throw e;});
            const data=await bookData;
            if(!root.isConnected)return;
            status.remove();
            if(data[tab][id])lesson(root,data,tab,id,q,endpoint);
            else catalog(root,data,tab,q);
        } catch {root.append(node("p","","Не удалось открыть учебник. Обнови страницу."));}
    }
    return {book,open};
})();

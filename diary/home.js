let diaryTimer;
function mountDiary(root,getRows) {
    const paths={
        sun:"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
        book:"M12 7Q10 4 2 5v14q8-1 10 2 2-3 10-2V5q-8-1-10 2v14",
        file:"M5 2h10l5 5v15H5zM14 2v6h6M9 12h7M9 16h7M9 8h1",
        star:"M12 2l3.2 6.4 7 1-5.1 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5.1-5 7-1z",
        absent:"M15 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0M2 21a8 8 0 0 1 12-7m2 2 6 6m0-6-6 6",
        graph:"M3 20v-3m4 3v-6m4 6v-4m4 4v-7m4 7V9M2 13l7-7 4 4 9-9",
        menu:"M3 5h18M3 12h18M3 19h18",
        home:"M3 21V10l9-8 9 8v11h-6v-8H9v8z",
        notes:"M15 3H5v18h14v-7M2 7h5M2 12h5M2 17h5M11 14l1-4 8-8 3 3-8 8z",
        calendar:"M10 21H3V5h17v5M7 3v4m9-4v4M3 10h8m11 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0m-5-3v3l2 1",
        report:"M5 2h15v20H5zM2 7h5M2 12h5M2 17h5M10 7h6m-6 5h6m-6 5h4",
        more:"M10 2h4l1 3 2 1 3-1 2 4-2 2v2l2 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2-2v-2L2 9l2-4 3 1 2-1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0"
    };
    const icon=id=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
    const card=(id,title,symbol,target,hint="Подключить")=>`
        <button class="metric m-${id}" data-go="${target}">
          <b>${title}</b><span class="values"><span id="dv-${id}">–</span>
          <span id="dv-${id==="count"?"next":id+"Hint"}">${hint}</span></span>
          <span class="stamp">${icon(symbol)}</span>
        </button>`;
    const tabs=[["menu","Меню","menu"],["overview","Главная","home"],["tasks","Дневник","notes"],["plan","Расписание","calendar"],["reports","Отчёты","report"],["options","Ещё","more"]];
    root.insertAdjacentHTML("afterbegin",`
      <div class="diary-tools">
        <button class="holiday" data-go="holidays">${icon("sun")}<span id="holidayLabel"></span></button>
      </div>
      <section id="overview">
        <button class="phone-link" data-go="options">Сетевой город · Перенести данные</button>
        <div class="metrics">
          ${card("count","Уроков сегодня","book","plan")}
          ${card("tasks","Домашние задания","file","tasks","")}
          ${card("grades","Оценки","star","reports")}
          ${card("missed","Пропуски","absent","reports")}
          ${card("average","Средний балл","graph","reports")}
          <button class="metric" data-go="events"><b>События</b><span id="eventLabel"></span></button>
        </div>
      </section>
      <section id="plan">
        <h2 id="planTitle"></h2>
        <div class="periods"><div><button data-period="today">Сегодня</button><button data-period="tomorrow">Завтра</button></div><button data-period="all">Все уроки <span>›</span></button></div>
        <div id="dv-today"></div><div id="dv-tomorrow"></div><div id="dv-all"></div>
        <button class="d-link" data-go="options">Настроить расписание</button>
      </section>
      <section hidden id="reports"><h2>Отчёты</h2><button class="d-link" data-go="options">Подключить «Сетевой город»</button>
        <p>На телефоне открой «Ещё» и вставь таблицу или загрузи файл. На компьютере можно использовать расширение.</p>
        <svg style="position:absolute;width:0;height:0" aria-hidden="true">
          <filter id="diaryLegacyInk" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
            <feColorMatrix type="luminanceToAlpha"/>
            <feComponentTransfer result="mask"><feFuncA type="linear" slope="1.45" intercept="-0.14"/></feComponentTransfer>
            <feFlood flood-color="var(--text)" result="ink"/>
            <feComposite in="ink" in2="mask" operator="in" result="letters"/>
            <feFlood flood-color="var(--card)" result="paper"/>
            <feComposite in="letters" in2="paper" operator="over"/>
          </filter>
        </svg>
        <div id="extensionDiary"></div>
        <details id="filePanel"><summary>Загрузить личный отчёт</summary>
          <p>Выбери файл TSV с названиями месяцев и числами в двух верхних строках. Копия сохранится в этом браузере отдельно от дополнения.</p>
          <input type="file" id="reportFile" accept=".tsv,.txt" aria-label="Личный отчёт">
          <p id="fileStatus" role="status"></p>
        </details>
        <div id="fileTable"></div>
        <button id="forgetReport" class="d-link" hidden>Удалить личный отчёт</button><p>Сводка показывает оценки и пропуски за перенесённый период. Средний балл считается без весов по числовым оценкам.</p>
      </section>
      <section hidden id="planner">
        <h2 id="plannerTitle"></h2>
        <form id="newItem">
          <label id="itemLabel">Запись<input name="note" maxlength="180" required></label>
          <label>Дата<input name="date" type="date" required></label>
          <button class="d-action">Сохранить</button>
        </form>
        <div id="entries"></div><div id="dv-schoolTasks" hidden></div>
        <p>Записи сохраняются только в этом браузере.</p>
      </section>
      <nav class="diary-nav" aria-label="Дневник">${tabs.map(([id,text,symbol])=>`<button data-go="${id}" ${id==="options"?'id="moreTab"':""}>${icon(symbol)}${text}</button>`).join("")}</nav>`);
    const themeButton=document.querySelector("header [data-open-themes]").cloneNode(true);
    themeButton.className="diary-theme";
    root.querySelector(".diary-tools").append(themeButton);
    const el=id=>root.querySelector("#"+id);
    el("options").insertAdjacentHTML("afterbegin",'<button class="d-link" id="exitDiary">Вернуться на главную сайта</button>');
    el("exitDiary").onclick=()=>document.getElementById("backButton").click();
    const reportKey="iivanychTermReport";
    function fileStats(rows){
        const values=rows && DiaryDashboard.stats(rows);
        ["grades","missed","average"].forEach((id,index)=>{
            el("dv-"+id).textContent=values?.[index]??"–";
            el("dv-"+id+"Hint").textContent=rows?"из файла":"Подключить";
        });
    }
    function showFile(text){
        const rows=Array.isArray(text)?text:DiaryTables.parse(text.split(/\r?\n/).map(line=>line.split("\t"))).grades;
        if(!rows.length || rows.length>150) throw Error();
        const title=document.createElement("h2");
        title.textContent="Личный отчёт · "+rows.length+" предметов";
        el("fileTable").replaceChildren(title,DiaryReport.view(rows));
        fileStats(rows);
        el("forgetReport").hidden=false;
        el("filePanel").open=false;
    }
    try {
        const text=localStorage.getItem(reportKey);
        if(text) showFile(text.startsWith("[")?JSON.parse(text):text);
    } catch {}
    el("reportFile").onchange=async e=>{
        const file=e.target.files[0];
        if(!file) return;
        e.target.value="";
        try {
            if(file.size>250000) throw Error();
            const text=await file.text();
            showFile(text);
            el("fileStatus").textContent="";
            try {localStorage.setItem(reportKey,text);}
            catch {alert("Отчёт открыт без сохранения.");}
        } catch {el("fileStatus").textContent="Проверь заголовки таблицы и размер файла до 250 КБ.";}
    };
    el("forgetReport").onclick=()=>{
        localStorage.removeItem(reportKey);
        fileStats(null);
        el("fileTable").replaceChildren();
        el("forgetReport").hidden=true;
    };
    const key="iivanychPlanner";
    let items=[],current="overview";
    try {
        const saved=JSON.parse(localStorage.getItem(key));
        if (Array.isArray(saved)) items=saved.filter(i=>i && typeof i.note==="string" && /^\d{4}-\d\d-\d\d$/.test(i.date));
    } catch {}
    const today=()=>DiaryDashboard.clock().day;
    const dateText=date=>new Date(date+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short"});
    const groups={holidays:"Начало каникул",tasks:"Домашние задания",events:"События"};
    const form=el("newItem");
    function store(next){
        try {localStorage.setItem(key,JSON.stringify(next));}
        catch {alert("Браузер не разрешил сохранить записи.");return;}
        items=next;
        summary();
        entries();
    }
    function entries(){
        el("entries").replaceChildren();
        for(const item of items.filter(i=>i.type===current)){
            const line=document.createElement("div");
            const remove=document.createElement("button");
            remove.textContent=current==="tasks"?"Выполнено":"Удалить";
            remove.onclick=()=>store(items.filter(i=>i!==item));
            line.append(dateText(item.date)+" "+item.note,remove);
            el("entries").append(line);
        }
    }
    function summary(){
        const count=items.filter(i=>i.type==="tasks").length+getRows().filter(r=>r.homework).length;
        if(el("dv-tasks").textContent!==String(count)){
            el("dv-tasks").textContent=count;
            document.dispatchEvent(new Event("diary-task-change"));
        }
        const event=items.find(i=>i.type==="events" && i.date>=today());
        el("eventLabel").textContent=event?dateText(event.date)+" · "+event.note:"Событий нет";
        const holiday=items.find(i=>i.type==="holidays");
        const days=holiday?(Date.parse(holiday.date)-Date.parse(today()))/86400000:-1;
        const unit=({one:"день",few:"дня",many:"дней"})[new Intl.PluralRules("ru").select(days)];
        el("holidayLabel").innerHTML=days<0?"Указать дату каникул":days===0?"Сегодня начинаются каникулы":`До каникул <b>${days} ${unit}</b>`;
    }
    form.onsubmit=e=>{
        e.preventDefault();
        const note=form.elements.note.value.trim();
        if(current!=="holidays" && !note) return;
        const next=items.filter(i=>current!=="holidays" || i.type!==current);
        next.push({type:current,date:form.elements.date.value,note});
        store(next.sort((a,b)=>a.date.localeCompare(b.date)));
        form.elements.note.value="";
        if(current==="holidays") openPanel("overview");
    };
    function period(id){
        const titles={today:"Расписание на сегодня",tomorrow:"Расписание на завтра",all:"Все уроки"};
        el("planTitle").textContent=titles[id];
        for(const btn of root.querySelectorAll("[data-period]")){
            btn.setAttribute("aria-pressed",btn.dataset.period===id);
            el("dv-"+btn.dataset.period).hidden=btn.dataset.period!==id;
        }
    }
    function openPanel(id){
        if(id==="menu") return document.getElementById("catalogButton").click();
        current=id;
        root.querySelector(".holiday").hidden=id!=="overview";
        for(const section of root.querySelectorAll(":scope > section")){
            section.hidden=!(section.id===id || (id==="overview" && section.id==="plan") || (groups[id] && section.id==="planner"));
        }
        for(const btn of root.querySelectorAll("nav button")) btn.setAttribute("aria-current",btn.dataset.go===(groups[id]?"tasks":id)?"page":"false");
        if(groups[id]){
            el("plannerTitle").textContent=groups[id];
            el("dv-schoolTasks").hidden=id!=="tasks";
            el("itemLabel").hidden=form.elements.note.disabled=id==="holidays";
            form.reset();
            form.elements.date.min=id==="holidays"?today():"";
            form.elements.date.value=today();
            entries();
        }
        period("today");
        window.scrollTo(0,0);
    }
    root.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>openPanel(b.dataset.go));
    root.querySelectorAll("[data-period]").forEach(b=>b.onclick=()=>period(b.dataset.period));
    openPanel("overview");
    function update(){
        summary();
        el("dv-schoolTasks").replaceChildren();
        for(const row of getRows().filter(r=>r.homework)){
            const line=document.createElement("p");
            line.textContent=[row.day,row.title,row.homework].join(" · ");
            el("dv-schoolTasks").append(line);
        }
        DiaryDashboard.paint({lessons:{rows:getRows()}});
    }
    update.report=showFile;
    clearInterval(diaryTimer);
    diaryTimer=setInterval(()=>{
        if(!root.isConnected) return clearInterval(diaryTimer);
        update();
        document.dispatchEvent(new Event("diary-minute"));
    },60000);
    return update;
}

(() => {
    const key="iivanychTimetable";
    const {days,short,parse}=Schedule;
    let saved=[];
    function valid(row) {
        return row && ["day","time","no","title","room"].every(k=>typeof row[k]==="string" && row[k].length<=200)
            && (short.includes(row.day) || /^\d{4}-\d\d-\d\d$/.test(row.day));
    }
    try {
        const rows=JSON.parse(localStorage.getItem(key));
        if (Array.isArray(rows) && rows.every(valid)) saved=rows;
    } catch {}
    function render(target, rows) {
        target.replaceChildren();
        const keys=[...new Set(rows.map(r=>r.day))].sort((a,b)=>short.indexOf(a)-short.indexOf(b)||a.localeCompare(b));
        for (const id of keys) {
            const section=document.createElement("section");
            const heading=document.createElement("h3");
            heading.textContent=days[short.indexOf(id)] || new Date(id+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
            section.append(heading);
            for (const row of rows.filter(r=>r.day===id)) {
                const line=document.createElement("div");
                for (const value of [row.no,row.time,row.title,row.room]) {
                    const cell=document.createElement("span");
                    cell.textContent=value;
                    line.append(cell);
                }
                section.append(line);
            }
            target.append(section);
        }
    }

    window.showDiary=()=>{
        const root=document.getElementById("pageContent");
        document.getElementById("pageTitle").textContent="Электронный дневник";
        root.innerHTML=`
        <div class="diary">
          <section id="options" hidden><h2>Подключение дневника</h2>
          <section class="portal">
            <div><strong>Сетевой город. Образование</strong><p>Волгоградская область · sgo.volganet.ru</p></div>
            <a class="primary-button" href="https://sgo.volganet.ru/authorize/login" target="_blank" rel="noopener noreferrer">Войти в дневник ↗</a>
          </section>
          <p>Войди на официальном сайте и открой расписание или оценки. Логин и пароль остаются в «Сетевом городе».</p>
          <section class="phone-import">
            <h2>Перенос на телефон</h2>
            <p>Скопируй из «Сетевого города» таблицу одного ученика вместе с датами и заголовками. Вставь её ниже. Если столбцы потерялись, выбери файл iivanych.json из меню расширения на компьютере.</p>
            <textarea id="phoneText" rows="3" maxlength="250000" aria-label="Таблица из Сетевого города" placeholder="Вставь дневник, расписание или отчёт"></textarea>
            <button type="button" class="d-action" id="phoneRead">Проверить таблицу</button>
            <label>Или загрузить файл<input type="file" id="phoneFile" accept=".json,.tsv,.txt,.csv"></label>
            <p id="phoneStatus" role="status"></p>
            <div id="phonePreview"></div>
            <button class="d-action" id="phoneSave" hidden>Сохранить на устройстве</button>
            <p>Копия хранится в этом браузере. Для обновления повтори перенос. На общем устройстве не сохраняй личные данные.</p>
          </section>
          <details>
            <summary>Расширение для компьютера</summary>
            <p>Скачай и распакуй <a href="./diary/${location.pathname.startsWith("/iivanych/") ? "Расписание.zip?v=212" : "legacy-211.zip"}" download>дополнение для Chrome</a>. На компьютере открой <code>chrome://extensions</code>, включи режим разработчика, нажми «Загрузить распакованное расширение» и выбери папку с manifest.json. Обнови эту страницу.</p>
            <p>Если дополнение уже установлено, замени файлы в его папке и нажми «Обновить» на карточке расширения.</p>
            <p>Войди на sgo.volganet.ru и оставь открытыми страницы одного ученика. Нажми «Сканировать все разделы» в дополнении. Дождись проверки вкладок и ссылок меню, проверь результат и сохрани его один раз.</p>
            <p>На личном компьютере можно включить «Обновлять при посещении». При посещении портала дополнение проверит вкладки, дневник, расписание и доступные личные отчёты. Дополнение заменяет последнюю копию каждого раздела видимыми данными. Оно рассчитано на одного ученика. Удалить копии можно в меню дополнения.</p>
          </details>
          <h2>Расписание без дополнения</h2>
          <p id="diaryState" role="status"></p>
          <div class="lessons" id="savedLessons"></div>
          <button type="button" class="secondary-button" id="clearLessons">Удалить расписание</button>
          <details id="scheduleImport">
            <summary>Вставить расписание</summary>
            <label for="lessonText"><b>Или вставь таблицу с телефона или компьютера</b></label>
            <p>Скопируй строки вместе с заголовками. Дни недели без даты сохраняются как шаблон. Разделяй столбцы табуляцией или точкой с запятой.</p>
            <textarea id="lessonText" rows="4" maxlength="150000" placeholder="День;№;Время;Предмет;Кабинет&#10;Пн;1;08:00-08:45;Математика;203"></textarea>
            <button type="button" class="secondary-button" id="parseLessons">Показать уроки</button>
          </details>
          <section id="checkLessons" hidden>
            <h2>Проверь расписание</h2>
            <p id="checkState" role="status"></p>
            <div class="lessons" id="pendingLessons"></div>
            <p>Сохранение заменит данные показанных дней только в этом браузере. На общем устройстве удали расписание после просмотра.</p>
            <button class="primary-button" id="saveLessons">Сохранить</button>
            <button class="secondary-button" id="cancelLessons">Отмена</button>
          </section>
          </section>
        </div>`;
        const el=id=>root.querySelector("#"+id);
        let pending=[];
        const updateHome=mountDiary(root.querySelector(".diary"),()=>saved);
        let mobile;
        const status=el("phoneStatus"), box=el("phonePreview");
        function resetPhone(){
            mobile=null;
            box.replaceChildren();
            el("phoneSave").hidden=true;
            status.textContent="";
        }
        function checkPhone(text){
            resetPhone();
            try{
                const data=PhoneDiary.parse(text);
                if(!data.lessons.every(valid)) throw Error();
                if(data.lessons.length){
                    const list=document.createElement("div");
                    list.className="lessons";
                    render(list,data.lessons);
                    box.append(list);
                }
                if(data.grades.length) box.append(DiaryReport.view(data.grades));
                status.textContent="Уроков "+data.lessons.length+" · Строк с оценками и посещаемостью "+data.grades.length+". Сохранение заменит "+[data.lessons.length?"расписание показанных дней":"",data.grades.length?"личный отчёт":""].filter(Boolean).join(" и ")+".";
                mobile=data;
                el("phoneSave").hidden=false;
            } catch {status.textContent="Не удалось прочитать данные. Проверь заголовки и столбцы или выбери файл из расширения.";}
        }
        el("phoneText").oninput=resetPhone;
        el("phoneRead").onclick=()=>checkPhone(el("phoneText").value);
        el("phoneFile").onchange=async e=>{
            const file=e.target.files[0];
            if(!file) return;
            resetPhone();
            e.target.value="";
            el("phoneText").value="";
            try{
                if(file.size>5000000) throw Error();
                checkPhone(await file.text());
            } catch {status.textContent="Не удалось открыть файл. Максимальный размер 5 МБ.";}
        };
        el("phoneSave").onclick=()=>{
            if(!mobile) return;
            const {lessons,grades}=mobile;
            const dates=new Set(lessons.map(row=>row.day));
            const merged=saved.filter(row=>!dates.has(row.day)).concat(lessons);
            const reportKey="iivanychTermReport";
            try{
                const previous=localStorage.getItem(reportKey);
                if(grades.length) localStorage.setItem(reportKey,JSON.stringify(grades));
                try {if(lessons.length) localStorage.setItem(key,JSON.stringify(merged));}
                catch(error){
                    if(grades.length){
                        if(previous===null) localStorage.removeItem(reportKey);
                        else localStorage.setItem(reportKey,previous);
                    }
                    throw error;
                }
            } catch {status.textContent="Не удалось сохранить данные. Проверь свободное место в браузере.";return;}
            saved=merged;
            if(grades.length) updateHome.report(grades);
            refresh();
            resetPhone();
            el("phoneText").value="";
            root.querySelector(grades.length?".m-grades":".m-count").click();
            if(!grades.length) root.querySelector('[data-period="all"]').click();
        };
        function refresh(){
            updateHome();
            render(el("savedLessons"),saved);
            el("diaryState").textContent=saved.length ? "Сохранённая копия · Без автоматического обновления" : "Расписание ещё не перенесено.";
            el("clearLessons").hidden=!saved.length;
            el("scheduleImport").open=false;
        }
        function preview(rows) {
            pending=rows;
            el("checkLessons").hidden=false;
            el("saveLessons").hidden=!rows.length;
            el("checkState").textContent=rows.length ? "Распознано уроков — "+rows.length : "Уроки не найдены. Проверь заголовки и разделители.";
            render(el("pendingLessons"),rows);
            el("checkLessons").scrollIntoView();
        }
        function cancel(){
            pending=[];
            el("pendingLessons").replaceChildren();
            el("checkLessons").hidden=true;
        }
        el("parseLessons").onclick=()=>{
            const lines=el("lessonText").value.split(/\r?\n/).map(line=>line.split(/\t|;/));
            preview(parse(lines));
        };
        el("cancelLessons").onclick=cancel;
        el("saveLessons").onclick=()=>{
            const dates=new Set(pending.map(r=>r.day));
            const merged=saved.filter(r=>!dates.has(r.day)).concat(pending);
            try {localStorage.setItem(key,JSON.stringify(merged));}
            catch {el("checkState").textContent="Браузер не разрешил сохранить расписание.";return;}
            saved=merged;
            cancel();
            el("lessonText").value="";
            refresh();
            el("diaryState").scrollIntoView();
        };
        el("clearLessons").onclick=()=>{
            if (!confirm("Удалить сохранённое расписание из этого браузера?")) return;
            try {localStorage.removeItem(key);} catch {el("diaryState").textContent="Не удалось удалить расписание.";return;}
            saved=[];
            refresh();
        };
        el("scheduleImport").preview=rows=>{ el("moreTab").click(); refresh(); preview(rows); };
        document.dispatchEvent(new Event("diary-ready"));
        refresh();
    };
    document.addEventListener("iivanych-lessons", event=>{
        const panel=document.getElementById("scheduleImport");
        if (!panel || typeof event.detail!=="string" || event.detail.length>1500000) return;
        let rows;
        try { rows=JSON.parse(event.detail); } catch { return; }
        if (Array.isArray(rows) && rows.length<=2000 && rows.every(valid)) panel.preview(rows);
    });
})();

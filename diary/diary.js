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
          <section class="portal">
            <div><strong>Сетевой город. Образование</strong><p>Волгоградская область · sgo.volganet.ru</p></div>
            <a class="primary-button" href="https://sgo.volganet.ru/authorize/login" target="_blank" rel="noopener noreferrer">Войти в дневник ↗</a>
          </section>
          <p>Введи логин и пароль на официальном сайте и открой расписание. ИИВАНЫЧ не получает данные для входа.</p>
          <h2>Расписание уроков</h2>
          <p id="diaryState" role="status"></p>
          <div class="lessons" id="savedLessons"></div>
          <button type="button" class="secondary-button" id="clearLessons">Удалить расписание</button>
          <details id="scheduleImport">
            <summary>Перенести расписание</summary>
            <p><b>На компьютере</b></p>
            <p>Скачай и распакуй <a href="./diary/Расписание.zip" download>дополнение для браузера</a>. В Chrome открой <code>chrome://extensions</code>, включи режим разработчика и нажми «Загрузить распакованное расширение». Выбери папку с manifest.json.</p>
            <p>Во вкладке с расписанием нажми на значок дополнения и выбери «Перенести расписание». Переносятся только видимые строки таблицы. Для другой недели или после изменений повтори перенос.</p>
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
        </div>`;
        const el=id=>root.querySelector("#"+id);
        let pending=[];
        function refresh(){
            render(el("savedLessons"),saved);
            el("diaryState").textContent=saved.length ? "Сохранённая копия · Без автоматического обновления" : "Расписание ещё не перенесено.";
            el("clearLessons").hidden=!saved.length;
            el("scheduleImport").open=!saved.length;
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
        el("scheduleImport").preview=preview;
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

// Display extension data only inside the diary, without sending it to the site backend.
(() => {
    let host, root;
    function node(tag,text) {
        const e=document.createElement(tag);
        e.textContent=text;
        return e;
    }
    function render(body,data) {
        const all=document.createDocumentFragment();
        const style=node("style",`
            :host{display:block;color:var(--text);overflow-wrap:anywhere}
            h2{margin:24px 0 0;font-size:23px}
            small{color:var(--secondary)} section{background:var(--card);padding:16px;margin:12px 0}
            h3{margin:0 0 10px;font-size:17px} h3::first-letter{text-transform:uppercase}
            article{padding:10px 0;border-top:1px solid var(--border);display:flex;gap:12px;flex-wrap:wrap;align-items:center}
            article strong{flex:1 1 155px} article div{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
            b{display:grid;text-align:center;background:var(--soft,#f3e3d2);padding:4px 9px;min-width:18px}
            b small{font-weight:400;font-size:11px}
        `);
        all.append(style);
        for (const key of ["grades","lessons"]) {
            const item=data[key];
            if (!item) continue;
            const date=new Date(item.updated).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});
            all.append(node("h2",key==="grades"?"Оценки и посещаемость":"Расписание из дневника"),node("small","Последний перенос · "+date));
            if (key==="grades") {
                const section=node("section","");
                for (const row of item.rows) {
                    const line=node("article","");
                    const marks=node("div","");
                    for (const entry of row.entries) {
                        const badge=node("b",entry.mark);
                        if (entry.label) badge.append(node("small",entry.label));
                        marks.append(badge);
                    }
                    line.append(node("strong",row.title),marks);
                    if (row.attendance?.length) {
                        const attendance=node("div","");
                        attendance.append(node("small","Посещаемость"));
                        for (const item of row.attendance) {
                            const badge=node("b",item.mark);
                            if (item.label) badge.append(node("small",item.label));
                            attendance.append(badge);
                        }
                        line.append(attendance);
                    }
                    if (row.average) line.append(node("small","Средний балл · "+row.average));
                    section.append(line);
                }
                all.append(section);
            } else {
                const groups=new Map();
                for (const row of item.rows) {
                    if (!groups.has(row.day)) groups.set(row.day,[]);
                    groups.get(row.day).push(row);
                }
                for (const [day,rows] of groups) {
                    const label=Schedule.days[Schedule.short.indexOf(day)] ||
                        new Date(day+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});
                    const section=node("section","");
                    section.append(node("h3",label));
                    for (const row of rows) {
                        const line=node("article","");
                        line.append(node("small",[row.no,row.time].filter(Boolean).join(" · ")),node("strong",row.title),node("span",row.room));
                        section.append(line);
                    }
                    all.append(section);
                }
            }
        }
        if (data.grades || data.lessons) {
            all.append(node("small",data.enabled?"Обновление при посещении включено.":"Ручной перенос. Показаны последние сохранённые таблицы."));
        }
        body.replaceChildren(all);
    }
    async function refresh(){
        const slot=document.getElementById("extensionDiary");
        if (!slot || location.hash!=="#diary") return;
        if (slot!==host) {
            host=slot;
            root=slot.attachShadow({mode:"closed"});
        }
        const data=await chrome.storage.local.get(["lessons","grades","enabled"]);
        if (slot===host && slot.isConnected) {
            render(root,data);
            DiaryDashboard.paint(data,true);
        }
    }
    chrome.storage.onChanged.addListener(refresh);
    window.addEventListener("hashchange",()=>setTimeout(refresh,0));
    document.addEventListener("diary-ready",refresh);
    document.addEventListener("diary-minute",refresh);
    refresh();
})();

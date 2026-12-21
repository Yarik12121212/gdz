// The page and the extension run in separate JS worlds. Private values stay
// in closed shadow roots. A slot restores the manual timetable after deletion.
globalThis.DiaryDashboard = (() => {
    const roots=new WeakMap();
    function clock() {
        const now=new Date(Date.now()+3*3600000);
        return {day:now.toISOString().slice(0,10), minutes:now.getUTCHours()*60+now.getUTCMinutes()};
    }
    function daily(rows,day) {
        const exact=rows.filter(r=>r.day===day);
        const weekday=Schedule.short[(new Date(day).getUTCDay()+6)%7];
        return (exact.length?exact:rows.filter(r=>r.day===weekday)).sort((a,b)=>a.no-b.no);
    }
    function stats(rows) {
        const marks=rows.flatMap(r=>r.entries).map(e=>parseInt(e.mark,10)).filter(n=>n>=1 && n<=5);
        const missed=rows.flatMap(r=>r.attendance||[]).filter(e=>!/^О(П|ПОЗДАЛ)?$/.test(e.mark));
        return [marks.length,missed.length,marks.length?(marks.reduce((a,b)=>a+b,0)/marks.length).toFixed(2).replace(".",","):"–"];
    }
    function paint(data,privateMode=false) {
        function put(id,value) {
            let host=document.getElementById("dv-"+id);
            if (!host) return;
            if (privateMode) {
                host.dataset.themed="true";
                if (!roots.has(host)) roots.set(host,host.attachShadow({mode:"closed"}));
                host=roots.get(host);
            }
            host.replaceChildren(value??document.createElement("slot"));
        }
        const grades=data.grades?.rows;
        if (privateMode) {
            const values=grades && stats(grades);
            ["grades","missed","average"].forEach((id,i)=>{
                put(id,values?.[i]);
                put(id+"Hint",grades?["за период","за период","по оценкам"][i]:null);
            });
        }
        const rows=data.lessons?.rows;
        if(privateMode){
            const tasks=(rows||[]).filter(r=>r.homework);
            const list=document.createElement("div");
            if(tasks.length){
                const heading=document.createElement("h3");
                heading.textContent="Из школьного дневника";
                list.append(heading);
                for(const row of tasks){
                    const line=document.createElement("p");
                    const title=document.createElement("strong");
                    title.textContent=row.day.split("-").reverse().join(".")+" · "+row.title;
                    line.append(title,document.createElement("br"),row.homework);
                    list.append(line);
                }
            }
            put("schoolTasks",list);
            const manual=Number(document.getElementById("dv-tasks")?.textContent)||0;
            put("tasks",tasks.length?manual+tasks.length:null);
        }
        if (!rows?.length) {
            for (const id of ["count","next","today","tomorrow","all"]) put(id,privateMode?null:
                id==="count"?"–":id==="next"?"Добавить уроки":"Расписание пока не добавлено");
            return;
        }
        const {day,minutes}=clock();
        const today=daily(rows,day);
        const tomorrow=daily(rows,new Date(Date.parse(day)+86400000).toISOString().slice(0,10));
        put("count",today.length);
        const next=document.createElement("span");
        next.textContent=today.length?"На сегодня":"Нет уроков";
        for (const row of today) {
            const [start,end]=Array.from(row.time.matchAll(/(\d{1,2}):(\d\d)/g),m=>Number(m[1])*60+Number(m[2]));
            if (start>=minutes || end>minutes) {
                const diff=start-minutes;
                next.textContent=diff<=0?"Сейчас":diff<60?"через "+diff+" мин":"в "+row.time.split(/[-–—]/)[0];
                const title=document.createElement("strong");
                title.style.cssText="display:block;color:var(--text);margin-top:3px";
                title.textContent=row.title;
                next.append(title);
                break;
            }
        }
        put("next",next);
        for (const [id,list] of Object.entries({today,tomorrow,all:rows})) {
            const box=document.createElement("div");
            if (!list.length) box.textContent="На этот день уроков в расписании нет";
            const days=[...new Set(list.map(r=>r.day))].sort((a,b)=>Schedule.short.indexOf(a)-Schedule.short.indexOf(b)||a.localeCompare(b));
            for (const date of days) {
                if (id==="all") {
                    const heading=document.createElement("strong");
                    heading.style.cssText="display:block;margin:18px 0 6px;color:var(--diary-link,var(--accent))";
                    heading.textContent=Schedule.days[Schedule.short.indexOf(date)]||new Date(date).toLocaleDateString("ru-RU",{weekday:"long",month:"long",day:"numeric"});
                    box.append(heading);
                }
                for (const row of list.filter(r=>r.day===date).sort((a,b)=>a.no-b.no)) {
                    const line=document.createElement("div");
                    line.style.cssText="display:grid;grid-template-columns:22px 1fr auto;align-items:center;gap:6px;border-top:1px solid var(--border);padding:12px 0";
                    const title=document.createElement("strong");
                    title.style.color="var(--text)";
                    title.textContent=row.title;
                    const time=document.createElement("small");
                    time.style.cssText="display:block;color:var(--secondary);font-size:14px;font-weight:500";
                    time.textContent=row.time;
                    title.append(time);
                    if(row.homework){
                        const task=document.createElement("small");
                        task.style.cssText="display:block;margin-top:5px;color:var(--diary-link,var(--accent));font-size:14px;font-weight:500";
                        task.textContent="ДЗ · "+row.homework;
                        title.append(task);
                    }
                    line.append(row.no,title,row.room);
                    box.append(line);
                }
            }
            box.style.webkitTextFillColor="currentColor";
            put(id,box);
        }
    }
    return {paint,clock,daily,stats};
})();

const el=id=>document.getElementById(id);
const auto=el("auto");
const origin="https://sgo.volganet.ru";
const permission={origins:[origin+"/*"]};
const scripts=["schedule.js","grades.js","store.js"];
const id="diary-updates";
let pending;
function notify(text) { el("info").textContent=text; }
async function active() {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    return tab?.url?.startsWith(origin+"/") ? {tabId:tab.id} : null;
}
async function status() {
    const data=await chrome.storage.local.get(["lessons","grades","enabled"]);
    auto.checked=Boolean(data.enabled && await chrome.permissions.contains(permission));
    auto.disabled=scanning;
    el("status").textContent=["lessons","grades"].filter(k=>data[k]).map(k=>
        (k==="lessons"?"Уроки":"Оценки")+" · "+new Date(data[k].updated).toLocaleString("ru-RU")
    ).join(" / ");
}
function reset(){
    pending=null;
    el("save").hidden=true;
    el("preview").textContent="";
}
let scanning=false;
el("scan").onclick=async()=>{
    reset();
    scanning=true;
    const controls=["scan","read","parse","auto","clear"].map(el);
    controls.forEach(button=>button.disabled=true);
    try {
        if(!await chrome.permissions.request(permission)) return notify("Для общего сканирования нужен доступ к sgo.volganet.ru. Можно проверить одну вкладку.");
        const run=()=>DiaryScan.scan(notify);
        const {pages,checked,failed,generated,manual}=await (navigator.locks?navigator.locks.request("diary-scan",run):run());
        if(!checked) return notify("Сначала открой «Сетевой город» и войди в свой дневник.");
        if(!pages.length && manual) return notify("В личном отчёте не появилась таблица. Проверь, выбран ли период и один ученик. Если таблица открылась в новом окне, повтори сканирование.");
        if(!pages.length) return notify("Проверено страниц: "+checked+". Таблиц нет. Открой «Отчёт об успеваемости и посещаемости ученика» и повтори сканирование.");
        const result=DiaryScan.combine(pages);
        const saved=await chrome.storage.local.get("grades");
        const full=result.grades.some(row=>row.columns);
        if(!full && saved.grades?.rows.some(row=>row.columns)) result.grades=[];
        preview(result);
        if(!pending) return notify("Новых таблиц нет. Чтобы обновить оценки, открой полный отчёт за период.");
        const {lessons,grades}=result;
        notify([
            "Проверено страниц: "+checked+". С данными: "+pages.length+".",
            generated?"Сформировано отчётов: "+generated+".":"",
            manual?"Нужна ручная проверка отчётов: "+manual+".":"",
            failed?"Недоступно: "+failed+".":"",
            "Уроки: "+lessons.length+". Домашние задания: "+lessons.filter(r=>r.homework).length+".",
            "Оценки: "+grades.reduce((n,r)=>n+r.entries.filter(e=>/^[1-5]/.test(e.mark)).length,0)+". Посещаемость: "+grades.reduce((n,r)=>n+(r.attendance?.length||0),0)+".",
            full?"Для оценок выбран полный отчёт.":"Для всех оценок открой личный отчёт за период и повтори сканирование.",
            "Проверь данные одного ученика. Сохранение заменит только найденные разделы."
        ].filter(Boolean).join(" "));
    } catch(error) {
        notify(error.message?.startsWith("Открыты разные")?error.message:"Не удалось завершить сканирование. Проверь доступ к порталу.");
    } finally {
        if(!(await chrome.storage.local.get("enabled")).enabled) await chrome.permissions.remove(permission).catch(()=>{});
        scanning=false;
        controls.forEach(button=>button.disabled=false);
        await status();
    }
};
el("read").onclick=async()=>{
    reset();
    const controls=["scan","read","parse","auto","clear"].map(el);
    scanning=true;
    controls.forEach(button=>button.disabled=true);
    try {
        const target=await active();
        if (!target) return notify("Открой дополнение во вкладке с таблицей на sgo.volganet.ru.");
        notify("Проверяю открытую страницу…");
        const result=await DiaryScan.read(target.tabId,notify);
        if (!result) return notify("Заверши вход на официальном сайте и открой таблицу.");
        if(result.paths?.some(p=>p.kind==="full" || p.kind==="marks") && !result.grades.length)
            return notify("Открыт список отчётов. Нажми «Сканировать все разделы», чтобы дополнение само открыло отчёт ученика.");
        if(result.manual && !result.grades.length && !result.lessons.length)
            return notify("Проверь ученика и период. Нажми «Сформировать» вручную и повтори проверку.");
        preview(result);
        if(result.generated && pending) notify("Отчёт сформирован. Проверь таблицу перед сохранением.");
    } catch { notify("Не удалось прочитать таблицу. Обнови вкладку и повтори попытку."); }
    finally {
        scanning=false;
        controls.forEach(button=>button.disabled=false);
        await status();
    }
};
el("parse").onclick=()=>{
    reset();
    const text=el("paste").value;
    const lines=text.split(/\r?\n/).map(line=>line.split(text.includes("\t")?"\t":";"));
    const week=DiaryWeek.pasted(lines);
    preview(week.lessons.length ? week : DiaryTables.parse(lines));
};
function preview(result) {
        const {lessons,grades}=result;
        if (!lessons.length && !grades.length) return notify("Таблица не распознана. Открой неделю с уроками, дождись загрузки и повтори. Можно вставить строки ниже.");
        if (lessons.length>2000 || grades.length>2000) return notify("Выбери более короткий период.");
        pending=result;
        notify(grades.length ? "Проверь данные. Сохранение заменит копии показанных разделов." :
            "Распознано уроков — "+lessons.length+". Оценки и посещаемость не найдены. Прежние оценки сохранятся.");
        el("preview").textContent=[
            ...lessons.map(r=>[r.day,r.no,r.time,r.title,r.room,r.homework].filter(Boolean).join(" ")),
            ...grades.map(r=>r.title+" · "+[...r.entries,...(r.attendance||[])].map(e=>e.mark+(e.label?" ("+e.label+")":"")).join(" ")+(r.average?" · средний "+r.average:""))
        ].join("\n");
        el("save").hidden=false;
}
el("save").onclick=async()=>{
    try {
        if (!await DiaryStore.save(pending)) return;
        reset();
        notify("Сохранено. Открой дневник ИИВАНЫЧА для просмотра.");
        await status();
    } catch { notify("Не удалось сохранить копию."); }
};
async function unregister(){
    if ((await chrome.scripting.getRegisteredContentScripts({ids:[id]})).length) {
        await chrome.scripting.unregisterContentScripts({ids:[id]});
    }
}
async function disable(){
    await chrome.storage.local.set({enabled:false,lastPass:0});
    await unregister();
    await chrome.permissions.remove(permission);
}
auto.onchange=async()=>{
    auto.disabled=true;
    try {
        if (!auto.checked) {
            await disable();
            notify("Обновление отключено. Копии сохранены.");
        } else if (await chrome.permissions.request(permission)) {
            await unregister();
            const js=[...scripts,"watch.js"];
            await chrome.scripting.registerContentScripts([{id,matches:permission.origins,js,runAt:"document_idle"}]);
            await chrome.storage.local.set({enabled:true});
            const target=await active();
            if (target) await chrome.scripting.executeScript({target,files:js});
            notify("Общий сбор включён. Открой «Сетевой город» для обновления дневника.");
        } else notify("Без разрешения доступен ручной перенос.");
    } catch {
        await disable().catch(()=>{});
        notify("Автообновление не включено. Проверь разрешения браузера.");
    } finally { await status(); }
};
el("clear").onclick=async()=>{
    if (!confirm("Удалить все оценки и расписание из дополнения?")) return;
    try {
        await disable();
        await chrome.storage.local.remove(["grades","lessons"]);
        reset();
        notify("Данные дополнения удалены.");
        await status();
    } catch { notify("Не удалось завершить удаление. Проверь разрешения дополнения."); }
};
el("phone").onclick=async()=>{
    const data=await chrome.storage.local.get(["lessons","grades"]);
    if(!data.lessons && !data.grades) return notify("Сначала сохрани таблицы из «Сетевого города».");
    const payload={format:"iivanych-1",lessons:data.lessons?.rows||[],grades:data.grades?.rows||[]};
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
    link.download="iivanych.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
chrome.storage.onChanged.addListener(status);
status();

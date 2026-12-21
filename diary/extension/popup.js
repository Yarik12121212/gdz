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
    auto.disabled=false;
    el("status").textContent=["lessons","grades"].filter(k=>data[k]).map(k=>
        (k==="lessons"?"Уроки":"Оценки")+" · "+new Date(data[k].updated).toLocaleString("ru-RU")
    ).join(" / ");
}
function reset(){
    pending=null;
    el("save").hidden=true;
    el("preview").textContent="";
}
el("read").onclick=async()=>{
    reset();
    try {
        const target=await active();
        if (!target) return notify("Открой дополнение во вкладке с таблицей на sgo.volganet.ru.");
        await chrome.scripting.executeScript({target,files:scripts});
        const [{result}]=await chrome.scripting.executeScript({target,func:()=>DiaryTables.collect()});
        if (!result) return notify("Заверши вход на официальном сайте и открой таблицу.");
        preview(result);
    } catch { notify("Не удалось прочитать таблицу. Обнови вкладку и повтори попытку."); }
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
            ...lessons.map(r=>[r.day,r.no,r.time,r.title,r.room].filter(Boolean).join(" ")),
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
    await chrome.storage.local.set({enabled:false});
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
            notify("Открывай расписание и оценки в «Сетевом городе» для обновления. Уже открытые вкладки можно перезагрузить.");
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
chrome.storage.onChanged.addListener(status);
status();

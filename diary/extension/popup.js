// Runs in the isolated world on the tab explicitly selected by the user.
function collect() {
    if (location.origin !== "https://sgo.volganet.ru" ||
        /login|authorize/i.test(location.pathname + location.hash) ||
        document.querySelector('input[type="password"]')) return [];
    const result = [];
    for (const table of document.querySelectorAll('table,[role="grid"],[role="table"]')) {
        if (!table.getClientRects().length) continue;
        const lines = [];
        const heading = table.caption || table.previousElementSibling;
        if (heading && heading.innerText?.trim().length < 60) lines.push([heading.innerText.trim()]);
        for (const row of table.querySelectorAll('tr,[role="row"]')) {
            if (row.closest('table,[role="grid"],[role="table"]') !== table || !row.getClientRects().length) continue;
            const cells = [...row.querySelectorAll(':scope > th,:scope > td,:scope > [role="gridcell"],:scope > [role="columnheader"],:scope > [role="cell"]')]
                .filter(cell => cell.getClientRects().length)
                .map(cell => cell.innerText.trim());
            if (cells.length) lines.push(cells);
        }
        // Ignore gradebooks, contact lists and other non-schedule tables.
        const cells = lines.flat();
        if (cells.some(v => /^(оценки|успеваемость|фамилия|фио|отметки)$/i.test(v))) continue;
        if (!cells.some(v => /^(предмет|дисциплина|название предмета|учебный предмет|урок|время|звонки)$/i.test(v) || /\d{1,2}:\d{2}/.test(v))) continue;
        result.push(...Schedule.parse(lines));
    }
    return result;
}

const button = document.querySelector("button");
button.onclick = async () => {
    button.disabled = true;
    const info = document.getElementById("info");
    try {
        const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
        if (!tab.url?.startsWith("https://sgo.volganet.ru/")) {
            info.textContent = "Нажми на дополнение во вкладке с расписанием на sgo.volganet.ru.";
            return;
        }
        const target = {tabId: tab.id};
        await chrome.scripting.executeScript({target, files:["schedule.js"]});
        const [{result:rows}] = await chrome.scripting.executeScript({target, func:collect});
        if (!rows?.length || rows.length > 2000) {
            info.textContent = "Уроки не распознаны. После входа открой таблицу расписания или скопируй её в раздел «Дневник».";
            return;
        }
        info.textContent = "Открываю предварительный просмотр…";
        const dest = await chrome.tabs.create({url:"https://gdz.yaroslava2000000000.workers.dev/#diary",active:false});
        for (let i=0; i<50; i++) {
            await new Promise(resolve => setTimeout(resolve,300));
            const ok = await chrome.tabs.sendMessage(dest.id,{type:"lessons",rows}).catch(()=>false);
            if (ok) {
                await chrome.tabs.update(dest.id,{active:true});
                return;
            }
        }
        info.textContent = "Сайт не ответил. Проверь соединение и повтори перенос.";
    } catch {
        info.textContent = "Не удалось открыть таблицу. Проверь доступ дополнения и повтори попытку.";
    } finally { button.disabled = false; }
};

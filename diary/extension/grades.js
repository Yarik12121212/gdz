// Only recognise individual subject rows. Never import class lists or free-form notes.
globalThis.DiaryTables = (() => {
    const subject = /^(предмет|учебный предмет|название предмета|дисциплина)$/i;
    const marks = /^(оценк[аи]|отметк[аи]|текущие (оценки|отметки)|баллы?)$/i;
    const date = /^\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?$/;
    const roster = /^(фио|ф\.\s*и\.\s*о\.|фамилия|ученик|учащийся|обучающийся|родитель|логин|почта|пароль|телефон)/i;
    const clean = s => s.trim().replace(/\s+/g," ");
    function parse(table) {
        const lines=table.map(row=>row.map(clean));
        const result={lessons:[],grades:[]};
        if (lines.some(row=>row.some(v=>roster.test(v)))) return result;
        const i=lines.findIndex(row=>row.some(v=>subject.test(v)));
        const header=lines[i] || [];
        const name=header.findIndex(v=>subject.test(v));
        const cols=header.map((v,j)=>marks.test(v)||date.test(v)?j:-1).filter(j=>j>=0);
        const when=header.findIndex(v=>/^дата/i.test(v));
        const summary=header.findIndex(v=>/^ср(?:едн(?:ий|яя)|\.)\s*(балл|оценка)?$/i.test(v));
        if (i>=0 && cols.length) {
            for (const row of lines.slice(i+1)) {
                const title=row[name];
                if (!title || title.length>100 || !/[а-яёa-z]/i.test(title) || subject.test(title) || /^итого/i.test(title)) continue;
                const entries=[];
                for (const col of cols) {
                    const value=row[col];
                    if (!value || !/^[1-5+−\-/,;\s]+$/.test(value)) continue;
                    const label=date.test(header[col]) ? header[col] : date.test(row[when]) ? row[when] : "";
                    for (const mark of value.split(/[\s,;/]+/)) {
                        if (/^[1-5][+−-]?$/.test(mark)) entries.push({mark,label});
                    }
                }
                const average=/^[1-5](?:[.,]\d{1,3})?$/.test(row[summary]) ? row[summary] : "";
                if (entries.length || average) result.grades.push({title,entries,average});
            }
        }
        // A grade matrix may also have dates as column headings.
        const hasTime=lines.some(row=>row.some(v=>/^(время|звонки|начало)$/i.test(v) || /^\d{1,2}:\d\d/.test(v)));
        if (hasTime || (i>=0 && !cols.length)) {
            result.lessons=Schedule.parse(lines);
        }
        return result;
    }

    function collect() {
        if (location.origin!=="https://sgo.volganet.ru" || /login|authorize|password/i.test(location.pathname+location.hash)
            || document.querySelector('input[type="password"],input[autocomplete="one-time-code"]')) return null;
        const data={lessons:[],grades:[]};
        const selector='table,[role="grid"],[role="table"]';
        for (const table of document.querySelectorAll(selector)) {
            if (!table.getClientRects().length || table.querySelector(selector)) continue;
            const lines=[];
            const caption=(table.caption || table.previousElementSibling)?.innerText?.trim();
            if (caption && caption.length<60 && Schedule.day(caption)) lines.push([caption]);
            for (const tr of table.querySelectorAll('tr,[role="row"]')) {
                if (!tr.getClientRects().length) continue;
                const row=[...tr.children].filter(c=>c.matches('td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]') && c.getClientRects().length)
                    .map(c=>c.innerText.trim());
                if (row.length) lines.push(row);
            }
            const result=parse(lines);
            data.lessons.push(...result.lessons);
            data.grades.push(...result.grades);
        }
        return data;
    }
    return {parse,collect};
})();

globalThis.Schedule = (() => {
    const days = ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];
    const short = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
    function day(value) {
        const date = value.match(/(?:^|\D)(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/);
        if (date) {
            const [,d,m,y] = date;
            const key = [y,m.padStart(2,"0"),d.padStart(2,"0")].join("-");
            const parsed = new Date(key+"T12:00:00Z");
            return Number.isFinite(+parsed) && parsed.toISOString().startsWith(key) ? key : "";
        }
        const first = value.toLowerCase().split(/[\s.,(]/)[0];
        const i = days.findIndex((d,i)=>[d,short[i]].some(s=>s.toLowerCase()===first));
        return i<0 ? "" : short[i];
    }
    const clock = /(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[-–—]\s*(?:[01]?\d|2[0-3]):[0-5]\d)?/;
    const number = /^\d{1,2}[.)]?$/;
    function parse(lines) {
        let matrix=[], current="", subject=-1, room=-1, dayColumn=-1;
        let numberColumn=-1;
        const results=[];
        for (const line of lines) {
            const cells=line.map(v=>v.trim().replace(/\s+/g," "));
            const headers=cells.map(day);
            const columns=headers.filter(Boolean).length;
            if (columns>=2) {
                matrix=headers;
                continue;
            }
            const col=cells.findIndex(v=>/^(предмет|дисциплина|название предмета|учебный предмет)$/i.test(v));
            if (col>=0) {
                subject=col;
                numberColumn=cells.findIndex(v=>/^(№|номер|№ урока|урок)$/i.test(v));
                room=cells.findIndex(v=>/^каб|^аудитория/i.test(v));
                dayColumn=cells.findIndex(v=>/^(день|дата)/i.test(v));
                matrix=[];
                continue;
            }
            if (columns && cells.filter(Boolean).length===1) {
                subject=room=dayColumn=-1;
                current=headers.find(Boolean);
                matrix=[];
                continue;
            }
            const time=cells.slice(0,4).join(" ").match(clock)?.[0] || "";
            const candidates=subject>=0 && !matrix.length ? [cells[numberColumn]] : cells.slice(0,3);
            const no=candidates.find(v=>number.test(v))?.replace(/\D/g,"") || "";
            const add=(when,title,cabinet="")=>{
                if (!when || !title || title.length>200 || !/[а-яёa-z]/i.test(title) ||
                    /^(предмет|урок|расписание|перемена|нет занятий)$/i.test(title)) return;
                results.push({day:when,time,no,title,room:cabinet.slice(0,32)});
            };
            if (matrix.length) {
                if (time || no) matrix.forEach((when,i)=>add(when,cells[i]));
                continue;
            }
            const key=dayColumn>=0 ? headers[dayColumn] : headers[0];
            if (key) current=key;
            if (!current) continue;
            if (subject>=0) {
                add(current,cells[subject],cells[room]);
            } else if (time || no || key) {
                const rest=cells.slice(key?1:0).filter(v=>v && !number.test(v) && !clock.test(v));
                add(current,rest[0]);
            }
        }
        return results;
    }
    return {days,short,day,parse};
})();

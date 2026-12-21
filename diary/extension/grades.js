// The weekly diary places the date next to the grid, and the number, subject,
// time and room in a single lesson cell. It can be rendered as tables or divs.
globalThis.DiaryWeek = (() => {
    const months="января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" ");
    const stamp=new RegExp("(?:^|[^0-9])(\\d{1,2})\\s+("+months.join("|")+")\\s+(20\\d{2})","i");
    const slot=/((?:[01]?\d|2[0-3]):[0-5]\d)\s*[-–—−]\s*((?:[01]?\d|2[0-3]):[0-5]\d)/;
    const clean=text=>text.replace(/\s+/g," ").trim();
    const visible=node=>node.getClientRects().length && getComputedStyle(node).visibility!=="hidden";
    function date(text) {
        const match=clean(text).match(stamp);
        if (!match) return "";
        return Schedule.day(match[1]+"."+(months.indexOf(match[2].toLowerCase())+1)+"."+match[3]);
    }
    function lesson(day, text) {
        text=clean(text);
        const match=slot.exec(text);
        if (!day || !match) return;
        const prefix=text.slice(0,match.index).trim().match(/^(\d{1,2})[.)]?\s*(.+)$/);
        if (!prefix) return;
        const [,no,title]=prefix;
        if (+no>20 || title.length>100 || !/[а-яёa-z]/i.test(title) || /домашнее задание|@/i.test(title)) return;
        const tail=text.slice(match.index+match[0].length).replace(/^[\s,;]+/,"");
        const room=tail.match(/^(?:каб\.?\s*)?[а-яёa-z]?\d[\dа-яёa-z./–-]*(?:\s*\([^)]{1,20}\))?/i)?.[0] || "";
        return {day,no,title,time:match[1]+"–"+match[2],room};
    }
    function values(text,label) {
        const entries=[],attendance=[];
        for (const token of text.toUpperCase().split(/[\s,;/|]+/)) {
            if (token==="." || /^[1-5][+−-]?$/.test(token)) entries.push({mark:token,label});
            if (/^(Н|НБ|НП|УП|П|У|Б|О|ОП|БОЛ|УВ|ОТ|ОСВ|ОТС|ОПОЗДАЛ|ОТСУТСТВОВАЛ)\.?$/.test(token)) {
                attendance.push({mark:token,label});
            }
        }
        return {entries,attendance};
    }
    // A copied day may contain a vertical date followed by a three-column header.
    function pasted(lines,includeTasks=false) {
        const lessons=[], grades=[];
        let day="", enabled=false;
        for (const row of lines) {
            const cells=row.map(clean);
            const stamp=cells.find(v=>date(v));
            if (stamp) day=date(stamp);
            if (stamp) cells.splice(cells.indexOf(stamp),1);
            if (/^урок$/i.test(cells[0]) && /домашнее задание/i.test(cells[1])) {
                enabled=true;
                continue;
            }
            if (!enabled || !day) continue;
            const item=lesson(day,cells[0] || "");
            if (!item) continue;
            if(includeTasks && cells[1] && !/не предусмотрено|^нет$|^[-–—]$/i.test(cells[1])) item.homework=cells[1].slice(0,1200);
            lessons.push(item);
            const {entries,attendance}=values(cells[2] || "",day.split("-").reverse().join(".")+" · №"+item.no);
            if (entries.length || attendance.length) grades.push({title:item.title,entries,attendance,average:""});
        }
        return {lessons,grades};
    }
    // A row's column boundaries must be preserved even if the homework is empty.
    function cells(row) {
        return [...row.children].filter(visible).filter(c=>!date(c.innerText || ""));
    }
    function parse(doc,includeTasks=false) {
        const lessons=[], grades=new Map(), seen=new Set();
        const headers=[];
        const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node=walker.currentNode;
            if (/^урок$/i.test(node.textContent.trim()) && visible(node.parentElement)) headers.push(node.parentElement);
        }
        for (const header of headers) {
            let row=header.parentElement;
            while (row && row!==doc.body && !/домашнее\s+задание/i.test(row.innerText)) row=row.parentElement;
            if (!row || row===doc.body) continue;
            const labels=cells(row).map(c=>clean(c.innerText));
            const lessonIndex=labels.findIndex(v=>/^урок$/i.test(v));
            const markIndex=labels.findIndex(v=>/^(оценк[аи]|отметк[аи])/i.test(v));
            if (lessonIndex<0 || markIndex<0) continue;
            let block=row, day="";
            while (block && block!==doc.body) {
                const text=block.innerText;
                if (slot.test(text) && date(text)) {
                    const dates=new Set([...text.matchAll(new RegExp(stamp.source,"gi"))].map(m=>date(m[0])));
                    if (dates.size===1) day=date(text);
                    break;
                }
                block=block.parentElement;
            }
            if (!day) continue;
            const table=row.closest("table");
            const candidates=table && table.contains(header) && row.tagName==="TR"
                ? [...table.rows] : block.querySelectorAll("tr,div,li,section,article,[role=row]");
            for (const candidate of candidates) {
                if (candidate===row || candidate.contains(row) || !visible(candidate) || candidate.children.length<2) continue;
                const parts=cells(candidate);
                const offset=parts.length-labels.length;
                if (offset<0 || offset>1) continue;
                let first=parts[lessonIndex].innerText;
                if (offset && /^\d{1,2}$/.test(first.trim())) first+=" "+parts[lessonIndex+1].innerText;
                const item=lesson(day,first);
                if (!item) continue;
                const id=JSON.stringify(item);
                if (seen.has(id)) continue;
                seen.add(id);
                if(includeTasks){
                    const hw=labels.findIndex(v=>/^домашнее\s+задание/i.test(v));
                    const text=hw>=0?clean(parts[hw+offset].innerText):"";
                    if(text && !/не предусмотрено|^нет$|^[-–—]$/i.test(text)) item.homework=text.slice(0,1200);
                }
                lessons.push(item);
                const cell=parts[markIndex+offset];
                const tokens=clean(cell.innerText) || cell.getAttribute("aria-label") || cell.title ||
                    [...cell.querySelectorAll("img[alt],[aria-label],[title]")].map(el=>el.alt || el.getAttribute("aria-label") || el.title).join(" ");
                const label=day.split("-").reverse().join(".")+" · №"+item.no;
                const {entries,attendance}=values(tokens,label);
                if (!entries.length && !attendance.length) continue;
                if (!grades.has(item.title)) grades.set(item.title,{title:item.title,entries:[],attendance:[],average:""});
                const grade=grades.get(item.title);
                grade.entries.push(...entries);
                grade.attendance.push(...attendance);
            }
        }
        lessons.sort((a,b)=>a.day.localeCompare(b.day)||Number(a.no)-Number(b.no));
        return {lessons,grades:[...grades.values()]};
    }
    return {date,lesson,values,parse,pasted};
})();

// Only recognise individual subject rows. Never import class lists or free-form notes.
globalThis.DiaryTables = (() => {
    const subject = /^(предметы?|учебны(?:й предмет|е предметы)|(?:название|наименование) предмета|дисциплина)$/i;
    const marks = /^(оценк[аи]|отметк[аи]|текущие (оценки|отметки)|баллы?|посещаемость|(?:оценки|отметки) и посещаемость|посещаемость и (?:оценки|отметки))$/i;
    const date = /^\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?$/;
    const roster = /^(фио|ф\.\s*и\.\s*о\.|фамилия|ученик|учащийся|обучающийся|родитель|логин|почта|пароль|телефон)/i;
    const clean = s => s.trim().replace(/\s+/g," ");
    // The portal uses one month header spanning several numbered day cells.
    const months="январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь".split(" ");
    function matrix(header,days,rows){
        if(!subject.test(header[0]) || !days) return;
        const groups=header.map((v,index)=>({month:months.indexOf(v.toLowerCase().split(" ")[0])+1,index})).filter(g=>g.month);
        const avg=header.findIndex(v=>/^ср(?:едн)?\.?\s*(оцен|бал)/i.test(v));
        const final=header.findIndex(v=>/^итог/i.test(v));
        if(!groups.length || avg<0 || final<0) return;
        const numbers=days.filter(Boolean);
        if(!numbers.length || numbers.length>366 || !numbers.every(v=>/^(?:0?[1-9]|[12]\d|3[01])$/.test(v))) return;
        let group=0;
        const columns=numbers.map((v,j)=>{
            if(group+1<groups.length && (avg===numbers.length+1 ? groups[group+1].index===j+1 : +v<+numbers[j-1])) group++;
            return v.padStart(2,"0")+"."+String(groups[group].month).padStart(2,"0");
        });
        if(group!==groups.length-1) return;
        const period=header[avg].match(/\d+\s*(?:триместр|четверть|полугодие)/i)?.[0] || "";
        const grades=[];
        for(const row of rows){
            const title=row[0];
            if(row.length<columns.length+3 || !title || title.length>180 || !/[а-яёa-z]/i.test(title) || /^итого/i.test(title)) continue;
            const entries=[],attendance=[];
            columns.forEach((label,j)=>{
                const cell=DiaryWeek.values(row[j+1],label);
                entries.push(...cell.entries);
                attendance.push(...cell.attendance);
            });
            const mean=row[columns.length+1], total=row[columns.length+2];
            grades.push({title,columns,period,entries,attendance,
                average:/^[1-5]([.,]\d{1,3})?$/.test(mean)?mean:"",
                final:/^([1-5]|н\/а|зач[её]т|н\/з|осв)$/i.test(total)?total:""});
        }
        return grades;
    }
    function parse(table) {
        const lines=table.map(row=>row.map(clean));
        const result={lessons:[],grades:[]};
        if (lines.some(row=>row.some(v=>roster.test(v)))) return result;
        const i=lines.findIndex(row=>row.some(v=>subject.test(v)));
        const header=lines[i] || [];
        const report=matrix(header,lines[i+1],lines.slice(i+2));
        if(report) return {lessons:[],grades:report};
        const name=header.findIndex(v=>subject.test(v));
        const cols=header.map((v,j)=>marks.test(v)||date.test(v)?j:-1).filter(j=>j>=0);
        const when=header.findIndex(v=>/^дата/i.test(v));
        const summary=header.findIndex(v=>/^ср(?:едн(?:ий|яя)|\.)\s*(балл|оценка)?$/i.test(v));
        if (i>=0 && cols.length) {
            for (const row of lines.slice(i+1)) {
                const title=row[name];
                if (!title || title.length>100 || !/[а-яёa-z]/i.test(title) || subject.test(title) || /^итого/i.test(title)) continue;
                const entries=[], attendance=[];
                for (const col of cols) {
                    const value=row[col];
                    if (!value) continue;
                    const label=date.test(header[col]) ? header[col] : date.test(row[when]) ? row[when] : "";
                    const parsed=DiaryWeek.values(value,label);
                    entries.push(...parsed.entries);
                    attendance.push(...parsed.attendance);
                }
                const average=/^[1-5](?:[.,]\d{1,3})?$/.test(row[summary]) ? row[summary] : "";
                if (entries.length || average || attendance.length) {
                    const grade={title,entries,average};
                    if (attendance.length) grade.attendance=attendance;
                    result.grades.push(grade);
                }
            }
        }
        // A grade matrix may also have dates as column headings.
        const hasTime=lines.some(row=>row.some(v=>/^(время|звонки|начало)$/i.test(v) || /^\d{1,2}:\d\d/.test(v)));
        if (hasTime || (i>=0 && !cols.length)) {
            result.lessons=Schedule.parse(lines);
        }
        return result;
    }

    function collect(doc=document,includeTasks=false) {
        if (location.origin!=="https://sgo.volganet.ru" || /login|authorize|password/i.test(location.pathname+location.hash)
            || doc.querySelector('input[type="password"],input[autocomplete="one-time-code"]')) return null;
        const data=DiaryWeek.parse(doc,includeTasks);
        const selector='table,[role="grid"],[role="table"]';
        for (const table of doc.querySelectorAll(selector)) {
            if (!table.getClientRects().length || table.querySelector(selector)) continue;
            const lines=[];
            const caption=(table.caption || table.previousElementSibling)?.innerText?.trim();
            if (caption && caption.length<60 && Schedule.day(caption)) lines.push([caption]);
            for (const tr of table.querySelectorAll('tr,[role="row"]')) {
                if (!tr.getClientRects().length) continue;
                const row=[...tr.children].filter(c=>c.matches('td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]') && c.getClientRects().length)
                    .flatMap(c=>[c.innerText.trim(),...Array(Math.min(c.colSpan||1,366)-1).fill("")]);
                if (row.length) lines.push(row);
            }
            const result=parse(lines);
            data.lessons.push(...result.lessons);
            data.grades.push(...result.grades);
        }
        if (doc===document) {
            for (const frame of doc.querySelectorAll("iframe,frame")) {
                const child=frame.contentDocument;
                if (!frame.getClientRects().length || !child?.body || child.location.origin!==location.origin ||
                    /login|authorize|password/i.test(child.location.pathname+child.location.hash)) continue;
                const sub=collect(child,includeTasks);
                if (sub) {
                    data.lessons.push(...sub.lessons);
                    data.grades.push(...sub.grades);
                }
            }
        }
        return data;
    }
    return {parse,collect};
})();

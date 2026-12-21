// One user-initiated pass, restricted to personal school sections.
globalThis.DiaryScan=(()=>{
    const origin="https://sgo.volganet.ru";
    function route(link){
        try {
            const url=new URL(link);
            if(url.origin!==origin || url.username || url.password) return false;
            const path=decodeURIComponent(url.pathname+url.hash).toLowerCase();
            return /(?:^|[/#])(?:diary|studentdiary|schedule|timetable|reports?|studentreport|marks|grades|attendance)(?:\.aspx?)?(?:[/?#]|$)/.test(path)
                && !/login|authorize|password|logout|remove|delete|export|download|print|edit|save|token|session|redirect|classlist/i.test(url.href)
                && [...url.searchParams.keys()].every(k=>/^(date|week|month|period|reportid|year)$/i.test(k));
        } catch {return false;}
    }
    function combine(pages){
        const lessons=new Map(), subjects=new Map();
        const all=pages.flatMap(p=>p.grades);
        const reports=all.filter(row=>row.columns);
        const periods=new Set(reports.map(row=>row.period).filter(Boolean));
        if(periods.size>1) throw Error("Открыты разные учебные периоды. Оставь отчёт за один период.");
        for(const row of pages.flatMap(p=>p.lessons)){
            const key=[row.day,row.no||row.time,row.title.toLowerCase()].join("|");
            const prev=lessons.get(key);
            lessons.set(key,{...row,room:row.room||prev?.room||"",time:row.time||prev?.time||"",
                ...(row.homework||prev?.homework?{homework:row.homework||prev.homework}:{})});
        }
        // A term matrix already includes weekly marks. Keep repeated identical
        // marks within a cell, but never add that cell twice across copies.
        for(const row of reports.length?reports:all){
            const key=row.title.toLowerCase();
            const merged=subjects.get(key)||{...row,entries:[],attendance:[]};
            if(row.columns) merged.columns=[...new Set([...merged.columns,...row.columns])];
            for(const type of ["entries","attendance"]){
                const counts=new Map();
                for(const e of row[type]||[]){
                    const id=e.label+"|"+e.mark;
                    const count=(counts.get(id)||0)+1;
                    counts.set(id,count);
                    if(merged[type].filter(x=>x.label===e.label && x.mark===e.mark).length<count) merged[type].push(e);
                }
            }
            if(row.average) merged.average=row.average;
            if(row.final) merged.final=row.final;
            subjects.set(key,merged);
        }
        return {lessons:[...lessons.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.no-b.no),grades:[...subjects.values()]};
    }
    async function inspect(tabId){
        const target={tabId};
        await chrome.scripting.executeScript({target,files:["schedule.js","grades.js"]});
        const [response]=await chrome.scripting.executeScript({target,func:()=>{
            const data=DiaryTables.collect(document,true);
            if(!data) return null;
            const links=[...document.querySelectorAll("nav a[href],header a[href],[role=navigation] a[href],[role=menu] a[href],.menu a[href],#menu a[href]")]
                .filter(a=>/^(?:мой )?(?:электронный дневник|дневник|расписание(?: занятий| уроков)?|отч[её]ты|оценки|посещаемость|успеваемость)$/i.test(a.innerText.trim()))
                .map(a=>a.href).filter(href=>href.startsWith(location.origin+"/"));
            return {...data,links};
        }});
        return response?.result;
    }
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function read(id){
        const deadline=Date.now()+9000;
        while(Date.now()<deadline){
            const tab=await chrome.tabs.get(id);
            if(tab.discarded || tab.frozen) return;
            if(tab.status==="complete"){
                const result=await inspect(id);
                if(!result || result.lessons.length || result.grades.length || Date.now()>deadline-6500) return result;
            }
            await wait(400);
        }
    }
    async function scan(progress){
        const tabs=await chrome.tabs.query({url:origin+"/*"});
        const visited=new Set(tabs.map(t=>t.url)), queue=new Set(), pages=[];
        let failed=0, checked=0;
        async function visit(id){
            progress("Проверяю раздел "+(++checked)+"… Не закрывай окно дополнения.");
            try{
                const data=await read(id);
                if(!data){failed++;return;}
                for(const url of data.links) if(route(url) && !visited.has(url)) queue.add(url);
                if(data.lessons.length || data.grades.length) pages.push(data);
            } catch {failed++;}
        }
        await Promise.all(tabs.map(t=>visit(t.id)));
        // Only follow direct navigation links. Never submit forms or change
        // pupils, dates or report parameters on the user's behalf.
        for(const url of [...queue].slice(0,5)){
            let tab;
            try {
                tab=await chrome.tabs.create({url,active:false});
                await visit(tab.id);
            } catch {failed++;}
            finally {
                if(tab){
                    const current=await chrome.tabs.get(tab.id).catch(()=>null);
                    if(current && !current.active && current.url===url) await chrome.tabs.remove(tab.id).catch(()=>{});
                }
            }
        }
        return {pages,checked,failed};
    }
    return {scan,combine,route};
})();

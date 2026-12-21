// One manual or opted-in pass, restricted to personal school sections.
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
    // Runs in the isolated world. Only collect navigation to school records.
    // For JavaScript menus, replay the named steps in a temporary tab.
    function sections(openKind){
        if(location.origin!=="https://sgo.volganet.ru") return null;
        const found=new Map();
        function walk(doc){
            if(!doc?.body || doc.location.origin!==location.origin ||
                /login|authorize|password/i.test(doc.location.pathname+doc.location.hash) ||
                doc.querySelector('input[type=password],input[autocomplete="one-time-code"]')) return;
            for(const f of doc.querySelectorAll("iframe,frame")) if(f.getClientRects().length) walk(f.contentDocument);
            for(const a of doc.querySelectorAll('a,button,[role=link],[role=menuitem],[role=tab],[onclick]')){
                if(!a.getClientRects().length || a.closest('[hidden],[inert],[aria-disabled=true],[download],article[contenteditable]') || a.matches(":disabled")) continue;
                const text=(a.innerText||a.getAttribute("aria-label")||"").trim().toLowerCase().replaceAll("ё","е").replace(/\s+/g," ");
                const kind=/^отчет об успеваемости и посещаемости (ученика|учащегося)$/.test(text)?"full":
                    /^отчет об успеваемости (ученика|учащегося)$/.test(text)?"marks":
                    /^(мой |электронный )?дневник$/.test(text)?"diary":
                    /^расписание( занятий| уроков)?$/.test(text)?"schedule":
                    text==="отчеты"?"reports":null;
                if(!kind || found.has(kind)) continue;
                const href=a.getAttribute("href")?.trim()||"";
                let url="";
                if(href && href!=="#" && !/^javascript:/i.test(href)){
                    try {
                        const link=new URL(href,doc.baseURI);
                        if(link.origin!==location.origin || link.username || link.password ||
                           /logout|login|delete|export|download|password|token|redirect|classlist|studentid|pupilid/i.test(decodeURIComponent(link.href))) continue;
                        if(link.href!==doc.location.href) url=link.href;
                    } catch {continue;}
                }
                if(a.matches("button") && a.type==="submit" && a.form) continue;
                found.set(kind,{a,url});
            }
        }
        walk(document);
        if(openKind){
            const entry=found.get(openKind);
            if(!entry || entry.a.target==="_blank") return false;
            entry.a.click();
            return true;
        }
        const data=DiaryTables.collect(document,true);
        if(!data) return null;
        const paths=[];
        for(const [kind,{url}] of found){
            if(kind==="marks" && found.has("full")) continue;
            paths.push({kind,url});
        }
        return {...data,paths,links:[],hasForm:/сформировать/i.test(document.body.innerText)};
    }
    async function inspect(tabId){
        const target={tabId};
        await chrome.scripting.executeScript({target,files:["schedule.js","grades.js"]});
        const [response]=await chrome.scripting.executeScript({target,func:sections});
        return response?.result;
    }
    // Runs during the scan, in the portal's isolated content world.
    function generate(){
        if(location.origin!=="https://sgo.volganet.ru") return "skip";
        const visible=e=>e.getClientRects().length && e.ownerDocument.defaultView.getComputedStyle(e).visibility==="visible";
        const candidates=[];
        function find(doc){
            if(!doc?.body || doc.location.origin!==location.origin ||
                /login|authorize|password/i.test(doc.location.pathname+doc.location.hash) ||
                doc.querySelector('input[type=password],input[autocomplete="one-time-code"]')) return;
            for(const frame of doc.querySelectorAll("iframe,frame")){
                if(visible(frame) && frame.contentDocument) find(frame.contentDocument);
            }
            const controls=doc.querySelectorAll('button,input[type=button],input[type=submit],a,[role=button]');
            for(const button of controls){
                const text=(button.innerText || button.value || button.getAttribute("aria-label") || button.title || "").trim();
                if(!visible(button) || !/^сформировать$/i.test(text)) continue;
                if(candidates.some(c=>c.contains(button))) continue;
                candidates.push(button);
            }
        }
        find(document);
        if(!candidates.length) return "skip";
        if(candidates.length!==1) return "manual";
        const button=candidates[0], doc=button.ownerDocument;
        const form=button.form || button.closest("form");
        const labels=[doc.title,document.title,...Array.from(doc.querySelectorAll("h1,h2,h3,legend,[role=heading],select option:checked"),n=>n.textContent)];
        const context=labels.join(" ").replace(/\s+/g," ");
        const personal=/ученик|ученика|учащегося|обучающегося|индивидуальн|личн(?:ая|ый)|мои оценки|мой дневник|моё расписание/i;
        const topic=/успеваемост|посещаемост|оценк|отметк|расписани|дневник|пропуск/i;
        const group=/по классу|всего класса|учеников|учащихся|обучающихся|сводн[а-яё]* ведомост|все ученики|все классы|сотрудник|педагог/i;
        const fields=[...doc.querySelectorAll("select,input,textarea")].filter(visible);
        const student=fields.some(f=>/ученик|учащийся|обучающийся|student|pupil/i.test(
            [f.name,f.id,f.getAttribute("aria-label"),...Array.from(f.labels||[],l=>l.innerText)].join(" "))
            && f.value && f.value!=="0" && !f.multiple);
        const body=doc.body.innerText;
        const reportText=body.split(/\n/).filter(line=>/отч[её]т|успеваемост|посещаемост/i.test(line) && line.length<180).join(" ");
        const report=/отч[её]т/i.test(context) || /report/i.test(doc.location.pathname+doc.location.hash);
        const personalBody=/(?:ученик|учащийся|обучающийся)\s*:\s*[^\s]/i.test(body);
        if(!report || group.test(context+" "+reportText) || !(personal.test(context+" "+reportText)||student||personalBody) ||
            !(topic.test(context)||/успеваемост|посещаемост|расписание уроков/i.test(body))) return "manual";
        if(button.matches(":disabled,[aria-disabled=true]") || button.closest("[inert],[aria-busy=true]") ||
            fields.some(f=>f.matches(":invalid,[aria-invalid=true]") || (f.tagName==="SELECT" &&
                (f.multiple || /^(выбер|не выбран|все (?:ученики|учащиеся|обучающиеся|классы)|весь класс)/i.test(f.selectedOptions[0]?.textContent.trim()||""))))) return "manual";
        if(button.hasAttribute("download") || /pdf|export|print/i.test([button.title,button.getAttribute("aria-label"),button.getAttribute("href")].join(" "))) return "manual";
        const dest=button.getAttribute("formaction") || button.getAttribute("href") || form?.getAttribute("action") || "";
        const target=button.formTarget || button.target || form?.target;
        if(target && !["_self","_top","_parent"].includes(target) && !Array.from(doc.querySelectorAll("iframe,frame")).some(f=>f.name===target)) return "manual";
        if(dest && !/^javascript:void\(0\);?$/i.test(dest) && new URL(dest,doc.baseURI).origin!==location.origin) return "manual";
        button.click();
        return "clicked";
    }
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function read(id,progress=()=>{}){
        let deadline=Date.now()+10000;
        let readyAt, clicked=false, manual=false, last, stable;
        while(Date.now()<deadline){
            const tab=await chrome.tabs.get(id);
            if(tab.discarded || tab.frozen) return;
            if(tab.url==="about:blank"){await wait(300);continue;}
            if(tab.url && !tab.url.startsWith(origin+"/")) return;
            if(tab.status==="complete"){
                readyAt??=Date.now();
                let result;
                try {result=await inspect(id);}
                catch(error){
                    if(!clicked) throw error;
                    await wait(450);
                    continue;
                }
                if(!result) return;
                last=result;
                if(result.paths?.some(p=>p.kind==="full") && !result.grades.length && !clicked && !result.hasForm) return result;
                if(result.lessons.length || result.grades.length){
                    if(!clicked) return result;
                    const snapshot=JSON.stringify([result.lessons,result.grades]);
                    if(snapshot===stable) return {...result,generated:true};
                    stable=snapshot;
                } else if(!clicked){
                    const [reply]=await chrome.scripting.executeScript({target:{tabId:id},func:generate});
                    if(reply?.result==="clicked"){
                        clicked=true;
                        deadline=Date.now()+20000;
                        progress("Формирую личный отчёт… Дождись загрузки таблицы.");
                    } else {
                        manual=reply?.result==="manual";
                        if(Date.now()-readyAt>=(manual?4000:2600)) return {...result,manual};
                    }
                }
            }
            await wait(450);
        }
        if(last) return {...last,manual:true};
    }
    async function follow(id,steps){
        for(const step of steps){
            const deadline=Date.now()+7000;
            let clicked=false, reopened=false;
            while(Date.now()<deadline){
                const tab=await chrome.tabs.get(id);
                if(tab.active || (tab.url && tab.url!=="about:blank" && !tab.url.startsWith(origin+"/"))) return false;
                if(tab.status==="complete" && tab.url?.startsWith(origin+"/")){
                    const [reply]=await chrome.scripting.executeScript({target:{tabId:id},func:sections,args:[step]});
                    if(reply?.result===true){clicked=true;break;}
                    // Reopening a portal shell may restore its home view.
                    if(!reopened && steps.length===1 && ["full","marks"].includes(step) && Date.now()>deadline-5500){
                        reopened=true;
                        await chrome.scripting.executeScript({target:{tabId:id},func:sections,args:["reports"]});
                    }
                }
                await wait(350);
            }
            if(!clicked) return false;
            await wait(600);
        }
        return true;
    }
    async function scan(progress=()=>{}){
        const tabs=await chrome.tabs.query({url:origin+"/*"});
        const visited=new Set(tabs.map(t=>t.url)), queue=new Map(), pages=[];
        const done=new Set();
        let failed=0, checked=0, generated=0, manual=0;
        async function visit(id,source){
            progress("Проверяю раздел "+(++checked)+"… Не закрывай окно дополнения.");
            try{
                const data=await read(id,progress);
                if(!data){failed++;return;}
                if(data.generated) generated++;
                if(data.manual) manual++;
                if(data.lessons.length || data.grades.length) pages.push(data);
                if(data.grades.some(row=>row.columns)) done.add("full");
                if(data.lessons.some(row=>row.homework)) done.add("diary");
                if(source.kind) done.add(source.kind);
                for(const path of data.paths||[]){
                    const {kind,url}=path;
                    if(done.has(kind) || (url && visited.has(url))) continue;
                    if(url && route(url)) queue.set(kind,{kind,url,steps:[]});
                    else if(!queue.has(kind) && source.steps.length<2 && source.url?.startsWith(origin+"/")){
                        queue.set(kind,{kind,url:source.url,steps:[...source.steps,kind]});
                    }
                }
                for(const url of data.links||[]) if(route(url) && !visited.has(url)) queue.set(url,{kind:url,url,steps:[]});
            } catch {failed++;}
        }
        await Promise.all(tabs.map(t=>visit(t.id,{url:t.url,steps:[]})));
        // A report directory can add new work while the queue is running.
        for(let i=0;queue.size && i<10;i++){
            const item=queue.get("full")||queue.get("reports")||queue.values().next().value;
            const {kind,url,steps}=item;
            queue.delete(kind);
            if(done.has(kind) || (kind==="marks" && done.has("full")) || (!steps.length && visited.has(url))) continue;
            done.add(kind);
            if(!steps.length) visited.add(url);
            let tab;
            try {
                tab=await chrome.tabs.create({url,active:false});
                if(steps.length && !await follow(tab.id,steps)){failed++;continue;}
                await visit(tab.id,item);
            } catch {failed++;}
            finally {
                if(tab){
                    const current=await chrome.tabs.get(tab.id).catch(()=>null);
                    if(current && !current.active && current.url?.startsWith(origin+"/")) await chrome.tabs.remove(tab.id).catch(()=>{});
                }
            }
        }
        return {pages,checked,failed,generated,manual};
    }
    return {scan,combine,route,read,generate,sections};
})();

globalThis.DiaryReport=(()=>{
    const months="Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь".split(" ");
    const legend={УП:"Уважительная причина",ОТ:"Отсутствовал",ОСВ:"Освобождён",Б:"Болезнь",ОП:"Опоздал",НП:"Неуважительная причина"};
    function element(tag,text=""){
        const node=document.createElement(tag);
        node.textContent=text;
        return node;
    }
    function tone(mark){
        if(mark===".") return "low dot";
        if(/^[1-3][+−-]?$/.test(mark)) return "low";
        if(/^[45][+−-]?$/.test(mark)) return "high";
        return "";
    }
    function view(rows){
        const host=element("div");
        const root=host.attachShadow({mode:"closed"});
        const dates=new Set(), subjects=new Map();
        for(const row of rows){
            for(const date of row.columns||[]) dates.add(date);
            const item=subjects.get(row.title)||{cells:new Map(),marks:[]};
            subjects.set(row.title,item);
            if(row.average) item.average=row.average;
            if(row.final) item.final=row.final;
            for(const entry of [...row.entries,...(row.attendance||[])]){
                const date=(entry.label||"").split(" · ")[0].replaceAll("/",".")||"Без даты";
                dates.add(date);
                if(!item.cells.has(date)) item.cells.set(date,[]);
                item.cells.get(date).push(entry.mark);
                if(/^[1-5]/.test(entry.mark)) item.marks.push(parseInt(entry.mark,10));
            }
        }
        const style=element("style",`
            :host{display:block;min-width:0;margin:16px 0;color:var(--text);font:14px/1.35 Arial,sans-serif}
            .scroll{overflow:auto;max-height:65vh;border:1px solid var(--border);border-radius:10px;scrollbar-color:var(--secondary) var(--card)}
            table{background:var(--card);color:var(--text);width:100%;border-spacing:0;font-variant-numeric:tabular-nums}
            th,td{border-right:1px solid var(--border);border-bottom:1px solid var(--border);padding:7px 5px;text-align:center;min-width:23px}
            td{white-space:nowrap}tr:nth-child(even){background:var(--stripe)}
            thead{position:sticky;top:0;z-index:2}thead th{background:var(--heading);color:var(--text)}
            th[scope=row],.subject{position:sticky;left:0;text-align:left;width:26%;min-width:clamp(112px,28vw,255px);padding-left:11px;background:var(--panel);z-index:1;overflow-wrap:anywhere}
            .subject{background:var(--heading)}th[scope=row]{font-weight:500}
            .result{min-width:72px;font-size:13px}td.result{font-weight:bold;font-size:15px;color:var(--text)}
            .mark{font-weight:700;color:var(--text);font-size:15px}
            .mark.high,td.high{color:var(--grade-high,#126337)}
            .mark.low,td.low{color:var(--grade-low,#ac2028)}
            .mark.dot{display:inline-block;font-size:23px;line-height:0;transform:translateY(-3px)}
            .absence{color:var(--diary-link,var(--text));font-weight:600;font-size:13px}
            footer{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13px;color:var(--secondary);margin-top:16px}
            b{color:var(--diary-link,var(--text));margin-right:5px}
            @media(max-width:600px){:host{font-size:12px}th[scope=row],.subject{padding-left:6px;max-width:125px}}
        `);
        const scroll=element("div");
        scroll.className="scroll";
        scroll.tabIndex=0;
        const table=element("table");
        table.setAttribute("aria-label","Оценки и посещаемость по предметам");
        const head=table.createTHead(), top=head.insertRow(), bottom=head.insertRow();
        function heading(row,text,span=1,cls=""){
            const cell=element("th",text);
            cell.rowSpan=span;
            cell.className=cls;
            row.append(cell);
            return cell;
        }
        heading(top,"Предмет",2,"subject");
        let group;
        for(const date of dates){
            const [day,month,year]=date.split(".");
            const name=months[Number(month)-1];
            const title=name?name+(year?" "+year:""):"Оценки";
            if(group?.textContent===title) group.colSpan++;
            else group=heading(top,title);
            heading(bottom,name?String(Number(day)):date);
        }
        const period=rows[0]?.period||"";
        for(const title of ["Средняя оценка","Итоговая оценка"]){
            const cell=heading(top,title,2,"result");
            if(period) cell.append(element("br"),period);
        }
        const body=table.createTBody();
        for(const [title,item] of subjects){
            const line=body.insertRow();
            heading(line,title).scope="row";
            for(const date of dates){
                const cell=line.insertCell();
                for(const mark of item.cells.get(date)||[]){
                    const badge=element("span",mark);
                    const color=tone(mark);
                    badge.className=color?"mark "+color:"absence";
                    badge.title=[title,date,legend[mark]||mark].join(" · ");
                    if(cell.childNodes.length) cell.append(" ");
                    cell.append(badge);
                }
            }
            const avg=line.insertCell();
            avg.className="result";
            avg.textContent=item.average||"";
            if(!avg.textContent && item.marks.length && !rows[0].columns){
                avg.textContent=(item.marks.reduce((a,b)=>a+b)/item.marks.length).toLocaleString("ru-RU",{maximumFractionDigits:2});
                avg.title="Среднее без весов";
            }
            const final=line.insertCell();
            final.className="result "+tone(item.final);
            final.textContent=item.final||"";
        }
        const footer=element("footer");
        for(const [key,value] of Object.entries(legend)){
            const label=element("span",value);
            label.prepend(element("b",key));
            footer.append(label);
        }
        scroll.append(table);
        root.append(style,scroll,footer);
        return host;
    }
    return {view,tone};
})();

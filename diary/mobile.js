// Only retain school records. Never store the raw clipboard or file.
globalThis.PhoneDiary=(()=>{
    function field(v="",max=200){
        if(typeof v!=="string" || v.length>max) throw Error();
        return v;
    }
    function entries(values=[]){
        return values.map(e=>({label:field(e.label),mark:field(e.mark,20)}));
    }
    function parse(text){
        let data;
        if(text.trimStart().startsWith("{")){
            data=JSON.parse(text);
            if(data.format!=="iivanych-1") throw Error();
        }else{
            const delimiter=text.includes("\t")?"\t":";";
            const lines=text.split(/\r?\n/).map(line=>line.split(delimiter));
            const week=DiaryWeek.pasted(lines,true);
            data=week.lessons.length?week:DiaryTables.parse(lines);
            if(!data.lessons.length && !data.grades.length) data.lessons=Schedule.parse(lines);
        }
        if(data.lessons.length>2000 || data.grades.length>150 || !(data.lessons.length || data.grades.length)) throw Error();
        const lessons=data.lessons.map(r=>({
            title:field(r.title),day:field(r.day),no:field(r.no),room:field(r.room),time:field(r.time),
            homework:field(r.homework,1200)
        }));
        const grades=data.grades.map(r=>({
            title:field(r.title),entries:entries(r.entries),attendance:entries(r.attendance),
            columns:r.columns?.map(date=>field(date,16)),period:field(r.period),
            average:field(r.average,12),final:field(r.final,20)
        }));
        const dates=new Set(grades.flatMap(r=>[...(r.columns||[]),...r.entries.map(e=>e.label),...r.attendance.map(e=>e.label)]));
        if(dates.size>500 || [...lessons,...grades].some(r=>!r.title.trim())) throw Error();
        return {lessons,grades};
    }
    return {parse};
})();

import {test} from 'node:test';
import assert from 'node:assert/strict';
import './diary/extension/schedule.js';
const parse = Schedule.parse;
test('schedule with one column for each weekday', () => {
    const rows = parse([['№','Время','Пн','Вторник'],['1','08:00 – 08:45','Алгебра','История'],['2','09:00','','Физика']]);
    assert.deepEqual(rows.map(x=>[x.day,x.title]),[['Пн','Алгебра'],['Вт','История'],['Вт','Физика']]);
});
test('date, time and room without grades or homework',()=>{
    const rows=parse([['Дата','№','Время','Предмет','Кабинет','Оценка','Домашнее задание'],['21.12.2026','1','8:00','Литература','38','5','читать'],['','2','9:00','История','12','4','текст']]);
    assert.deepEqual(rows[0],{day:'2026-12-21',no:'1',time:'8:00',title:'Литература',room:'38'});
    assert.equal(rows[1].day,'2026-12-21');
});
test('day headings and unrelated data',()=>{
    assert.deepEqual(parse([['№','Имя'],['1','Иван']]),[]);
    assert.equal(parse([['Пятница'],['№','Предмет'],['1','География']])[0].day,'Пт');
});

import './diary/extension/grades.js';
import './diary/extension/store.js';

test('grade matrix retains dates and supplied average, excludes extra columns',()=>{
    const result=DiaryTables.parse([
        ["Предмет","02.09","04.09","Средний балл","Учитель"],
        ["Русский язык","4","5/5","4,7","Иванов"],
        ["Химия","Н","3","3","Петров"]
    ]);
    assert.deepEqual(result.lessons,[]);
    assert.deepEqual(result.grades[0],{title:"Русский язык",entries:[
        {label:"02.09",mark:"4"},{label:"04.09",mark:"5"},{label:"04.09",mark:"5"}
    ],average:"4,7"});
    assert.equal(result.grades[1].entries.length,1);
    assert.ok(!JSON.stringify(result).includes("Иванов"));
});

test('personal diary rows yield both sections while rosters are ignored',()=>{
    const lines=[["Дата","№","Время","Предмет","Оценка","Кабинет","Домашнее задание"],
        ["02.09.2026","1","8:00","История","4 5","205","Задание"]];
    const data=DiaryTables.parse(lines);
    assert.equal(data.lessons[0].day,"2026-09-02");
    assert.equal(data.grades[0].entries.length,2);
    assert.ok(!JSON.stringify(data).includes("Задание"));
    lines[0].push("ФИО ученика");
    assert.deepEqual(DiaryTables.parse(lines),{lessons:[],grades:[]});
});

test("automatic collection is opt-in and empty sections preserve previous snapshots",async t=>{
    const db={};
    globalThis.chrome={storage:{local:{get:async()=>db,set:async updates=>Object.assign(db,updates)}}};
    t.after(()=>delete globalThis.chrome);
    const data={lessons:[{title:"Физика"}],grades:[]};
    assert.equal(await DiaryStore.save(data,true),false);
    assert.deepEqual(db,{});
    db.enabled=true;
    await DiaryStore.save(data,true);
    await DiaryStore.save({grades:[{title:"Химия"}],lessons:[]},true);
    assert.equal(db.lessons.rows[0].title,"Физика");
    assert.equal(db.grades.rows[0].title,"Химия");
});

test('weekly diary combines number, title and times and keeps empty grades',()=>{
    const data=DiaryWeek.pasted([
        ['Среда, 23 декабря 2026 г.'],['УРОК','ДОМАШНЕЕ ЗАДАНИЕ','ОЦЕНКА'],
        ['0','',''],['1 Информатика 08:00 - 08:40, 1-09 (инф)','§25, 4','5/4'],
        ['2 Информатика 09:00 - 09:40, 1-09 (инф)','§26','Н'],
        ['Суббота, 26 декабря 2026 г.'],['1 Математика 08:00 - 08:40, 3-08 (мат)','','']
    ]);
    assert.equal(data.lessons.length,3);
    assert.deepEqual(data.lessons[0],{day:'2026-12-23',no:'1',time:'08:00–08:40',room:'1-09 (инф)',title:'Информатика'});
    assert.equal(data.lessons[2].day,'2026-12-26');
    assert.equal(data.grades.length,2);
    assert.equal(data.grades[0].entries.length,2);
    assert.deepEqual(data.grades[1].attendance,[{mark:'Н',label:'23.12.2026 · №2'}]);
    assert.ok(!JSON.stringify(data).includes('§'));
});
test('mixed attendance and grade cells preserve both independently',()=>{
    const {grades}=DiaryTables.parse([['Предмет','Оценки и посещаемость'],['Физика','5 Н 4 Б']]);
    assert.deepEqual(grades[0].entries.map(x=>x.mark),['5','4']);
    assert.deepEqual(grades[0].attendance.map(x=>x.mark),['Н','Б']);
});

import './diary/extension/dashboard.js';
test('diary uses dated lessons before a weekday template',()=>{
    const monday={day:"Пн",no:"1"}, special={day:"2026-12-21",no:"2"};
    assert.deepEqual(DiaryDashboard.daily([monday,special],"2026-12-21"),[special]);
    assert.deepEqual(DiaryDashboard.daily([monday,special],"2026-12-28"),[monday]);
});
test('diary counts absences separately from late arrivals and averages numeric marks',()=>{
    assert.deepEqual(DiaryDashboard.stats([{entries:[{mark:"5"},{mark:"4+"}],attendance:[{mark:"Н"},{mark:"ОП"}]}]),[2,1,"4,50"]);
    assert.deepEqual(DiaryDashboard.stats([]),[0,0,"–"]);
});

test('two-level term report keeps empty dates, subjects, absences and final marks',()=>{
    for(const months of [["Ноябрь","Декабрь"],["Ноябрь","","Декабрь",""]]){
        const rows=DiaryTables.parse([
            ["Предмет",...months,"Средн. оценка 2 триместр","Итог.оценка 2 триместр"],
            ["","23","30","1","3","",""],
            ["Физика","ОТ","5 4","ОСВ","","4,6","5"],
            ["История","","","","","",""]
        ]).grades;
        assert.equal(rows.length,2);
        assert.deepEqual(rows[1].columns,["23.11","30.11","01.12","03.12"]);
        assert.equal(rows[0].period,"2 триместр");
        assert.equal(rows[0].entries[1].label,"30.11");
        assert.equal(rows[0].attendance[1].mark,"ОСВ");
        assert.equal(rows[0].average,"4,6");
        assert.equal(rows[0].final,"5");
    }
});

import './diary/extension/scan.js';
test('scan combines schedules and homework, avoiding double counting weekly marks',()=>{
    const lesson={title:"Химия",day:"Пн",no:"1",time:"9:00",room:"1"};
    const grade={title:"Химия",entries:[{label:"01.12",mark:"5"},{label:"01.12",mark:"5"}]};
    const week={lessons:[lesson],grades:[{...grade,entries:[{label:"01.12.2026 · №1",mark:"5"}]}]};
    const report={lessons:[{...lesson,homework:"§ 2"}],grades:[{...grade,columns:["01.12"],period:"1 триместр"}]};
    const data=DiaryScan.combine([week,report,report]);
    assert.equal(data.lessons.length,1);
    assert.equal(data.lessons[0].homework,"§ 2");
    assert.equal(data.grades[0].entries.length,2);
    assert.throws(()=>DiaryScan.combine([report,{lessons:[],grades:[{...grade,columns:["01.03"],period:"2 триместр"}]}]),/периоды/);
});
test('scan only follows personal portal links and tolerates a discarded tab',async t=>{
    const base="https://sgo.volganet.ru";
    for(const url of ["https://example.com/diary",base+"/reports/export",base+"/login",base+"/diary?student=2"])
        assert.equal(DiaryScan.route(url),false);
    const tabs=[{id:1,url:base+"/diary",status:"complete"},{id:2,url:base+"/schedule",discarded:true}];
    const closed=[];
    globalThis.chrome={tabs:{
        query:async filter=>{assert.equal(filter.url,base+"/*");return tabs.slice()},
        get:async id=>tabs[id-1],
        create:async options=>{const tab={...options,id:3,status:"complete"};tabs.push(tab);return tab},
        remove:async id=>closed.push(id)
    },scripting:{executeScript:async ({target})=>[{result:{lessons:[{title:"Урок"}],grades:[],links:[base+"/reports",base+"/logout"]}}]}};
    t.after(()=>delete globalThis.chrome);
    const scan=await DiaryScan.scan(()=>{});
    assert.equal(scan.pages.length,2);
    assert.equal(scan.failed,1);
    assert.deepEqual(closed,[3]);
});

test('manual scan generates only once and waits for stable report data',async t=>{
    let clicks=0, reads=0;
    const url="https://sgo.volganet.ru/reports";
    globalThis.chrome={
        tabs:{get:async()=>({status:"complete",url})},
        scripting:{executeScript:async ({func})=>{
            if(!func) return [];
            if(func===DiaryScan.generate){
                clicks++;
                return [{result:"clicked"}];
            }
            reads++;
            const grades=reads>=3?[{title:"Химия",entries:[{mark:"5"}]}]:[];
            return [{result:{grades,lessons:[],links:[]}}];
        }}
    };
    t.after(()=>delete globalThis.chrome);
    const result=await DiaryScan.read(1);
    assert.equal(result.generated,true);
    assert.equal(clicks,1);
    assert.equal(reads,4);
    await DiaryScan.read(1);
    assert.equal(clicks,1);
});

test('scan follows a personal report discovered inside the reports directory',async t=>{
    const base="https://sgo.volganet.ru";
    const tabs=[{id:1,url:base+"/home",status:"complete"}];
    const closed=[];
    globalThis.chrome={tabs:{
        query:async()=>tabs.slice(),get:async id=>tabs[id-1],
        create:async options=>{const tab={...options,id:tabs.length+1,status:"complete"};tabs.push(tab);return tab},
        remove:async id=>closed.push(id)
    },scripting:{executeScript:async ({target,func})=>{
        if(!func) return [];
        const id=target.tabId;
        const paths=id===1?[{kind:"reports",url:base+"/reports"}]:[{kind:"full",url:base+"/reports/term"}];
        return [{result:{paths,lessons:id===1?[{title:"Урок"}]:[],grades:id===3?[{title:"Химия",entries:[]}]:[]}}];
    }}};
    t.after(()=>delete globalThis.chrome);
    const scan=await DiaryScan.scan();
    assert.equal(scan.checked,3);
    assert.deepEqual(closed,[2,3]);
    assert.equal(DiaryScan.combine(scan.pages).grades[0].title,"Химия");
});

import './diary/extension/report.js';
test('report marks 3 and standalone dots red without counting dots as grades',()=>{
    for(const mark of ['1','2','3','3+','3−']) assert.equal(DiaryReport.tone(mark),'low');
    for(const mark of ['4','4-','5']) assert.equal(DiaryReport.tone(mark),'high');
    assert.equal(DiaryReport.tone('.'),'low dot');
    assert.equal(DiaryReport.tone('ОТ'),'');
    const {grades}=DiaryTables.parse([['Предмет','Оценки'],['Физика','3 . 5']]);
    assert.deepEqual(grades[0].entries.map(x=>x.mark),['3','.','5']);
    assert.deepEqual(DiaryDashboard.stats(grades),[2,0,'4,00']);
});
import './diary/mobile.js';
test('phone import reads a weekly diary with homework and a grade',()=>{
    const data=PhoneDiary.parse("Среда, 23 декабря 2026 г.\nУРОК\tДОМАШНЕЕ ЗАДАНИЕ\tОЦЕНКА\n1 Физика 08:00 - 08:40\t§ 5\t4");
    assert.equal(data.lessons[0].homework,"§ 5");
    assert.equal(data.grades[0].entries[0].mark,"4");
    assert.throws(()=>PhoneDiary.parse('{"format":"unknown"}'));
});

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

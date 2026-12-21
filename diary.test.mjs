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

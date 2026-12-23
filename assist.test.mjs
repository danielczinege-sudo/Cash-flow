import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({window:{},console});
vm.runInContext(fs.readFileSync(new URL('./assist.js',import.meta.url),'utf8'),ctx);
const A=ctx.window.CashFlowAssist;
const records=[
 {id:'electric',kind:'payment',scope:'family',details:{name:'Elektrina Šamorín',amount:1200.5,category:'Bývanie',due:'2026-12-23',company:'Západoslovenská energetika',iban:'SK12 3456 7890 1234 5678 9012',vs:'0012345678',ks:'0308',notes:'Ročné vyúčtovanie',freq:'monthly'},rows:[{due:'2026-03-23',paidAt:'2026-03-22',amount:99.25,paid:true}]},
 {id:'salary',kind:'income',scope:'private',details:{name:'Výplata',amount:3800,category:'Muž',due:'2026-11-27',variable:true,freq:'monthly'},rows:[{due:'2026-09-27',amount:3756,paid:true}]},
 {id:'task',kind:'task',scope:'family',details:{name:'Revízia komína',category:'Komín',due:'2026-12-29',eventDates:['2027-01-03']}}
];
const ids=(...args)=>Array.from(A.search(records,...args),r=>r.id);
for(const q of ['elektrina','samorin','Bývanie','1 200,50','1200.50','23.12.2026','2026-12-23','Západoslovenská','SK1234567890123456789012','0012345678','0308','vyuctovanie','99,25','22.3.2026','marec 2026','elektrina 0308'])assert.deepEqual(ids(q),['electric'],q);
assert.deepEqual(ids('3756'),['salary']);
assert.deepEqual(ids('2027-01-03'),['task']);
assert.deepEqual(ids('výplata','all','family'),[]);
assert.deepEqual(ids('','income'),['salary']);
assert.deepEqual(ids('','all','family'),['electric','task']);
assert.deepEqual(ids(''),[]);
assert.deepEqual(ids('nonexistent'),[]);
for(const mode of ['personal','admin','member']){
 const steps=Array.from(A.guideSteps(mode),x=>x.id);
 assert.deepEqual(steps,mode==='personal'?['welcome','payment','income','task','finance','finish']:['welcome','payment','income','task','settings','finance','finish']);
}
assert.match(A.guideHint('payment','form','admin','monthly',{name:'Elektrina',amount:'',date:'2026-12-23',scope:'private'}),/sumu.*iba ty/);
assert.match(A.guideHint('income','form','personal','monthly',{amount:'1000',date:'2026-12-23',variable:true}),/Variabilný príjem/);
console.log('PASS: diacritics, combined keywords, amount, dates, past payment amounts, details, IBAN, VS, KS, filters, account variants and adaptive tips.');

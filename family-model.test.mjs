import assert from 'node:assert/strict';
import {advance,validDate,normalizeLegacy,occurrences,rightsFromRows,permissions} from './family-model.mjs';
assert.equal(advance('2026-01-31','monthly'),'2026-02-28');
assert.equal(advance('2026-11-03','custom',[3,6,9,12]),'2026-12-03');
assert.equal(validDate('2026-02-30'),false);
const p=normalizeLegacy({id:'a',name:'Úver',due:'2026-11-03',freq:'monthly',amount:'95.22',monthLedger:{'2026-10':{paid:true,paidAt:'2026-10-06',amount:95.22},'2026-11':{paid:false,amount:95.22}}},'payment');
assert.equal(p.legacy.id,'a');
const old=occurrences(p,'2026-12-31');
assert.deepEqual(old.map(x=>[x.due,x.paid]),[['2026-10-03',true],['2026-11-03',false],['2026-12-03',false]]);
assert.equal(old[0].paidAt,'2026-10-06');
const after=occurrences(p,'2026-12-31',{'2026-11-03':{paid:true,paidAt:'2026-12-20',actor:'mom',revision:1,amount:95.22}});
assert.equal(after[1].actor,'mom');assert.equal(after[2].paid,false);
const w=normalizeLegacy({name:'Weekly',due:'2026-12-06',freq:'weekly',amount:10},'payment');
assert.deepEqual(occurrences(w,'2026-12-20').map(x=>x.due),['2026-12-06','2026-12-13','2026-12-20']);
const r=rightsFromRows([{uid:'a',confirm:true},{uid:'b',see:true},{uid:'c',edit:true},{uid:'d'}]);
assert.deepEqual(r,{readers:['a','b','c'],confirmers:['a'],editors:['c']});
assert.deepEqual(permissions(r,'b',false),{see:true,confirm:false,edit:false});
assert.deepEqual(permissions(r,'d',false),{see:false,confirm:false,edit:false});
assert.deepEqual(permissions(r,'d',true),{see:true,confirm:true,edit:true});
const income=normalizeLegacy({name:'Príjem',due:'2026-11-03',freq:'monthly',months:{'2026-11':123}},'income');
assert.equal(occurrences(income,'2026-12-31')[0].amount,123);
console.log('PASS: historical payments, current recurrence, date, user-specific rights, imported history, income.');

const {familyOverview}=await import('./family-model.mjs');
const shared={...p,id:'shared',readers:['eva'],confirmers:[],editors:[]};
const privateItem={...p,id:'hidden',readers:[],confirmers:[],editors:[]};
const future={...normalizeLegacy({name:'Budúca',amount:40,due:'2027-01-03',freq:'once'},'payment'),id:'future',readers:['eva'],confirmers:['eva'],editors:[]};
const available={shared:{},hidden:{},future:{}};
const eva=familyOverview([shared,privateItem,future],available,'eva',false,'2026-12-20');
assert.deepEqual(eva.visible.map(x=>x.id),['shared','future']);
assert.equal(eva.pastTotal,95.22);assert.equal(eva.currentTotal,95.22);assert.equal(eva.upcoming.some(x=>x.item.id==='future'),true);
assert.equal(eva.ready,true);
assert.equal(familyOverview([shared],{},'eva',false,'2026-12-20').ready,false);
assert.equal(familyOverview([shared,privateItem],available,'admin',true,'2026-12-20').currentTotal,190.44);
assert.equal(familyOverview([privateItem],{},'eva',false,'2026-12-20').visible.length,0);
console.log('PASS: family dashboard, role filtering, paid state readiness, past/current/future amounts.');
const moved={...p,legacy:{...p.legacy,importedStates:{'2026-11-03':{paid:true,paidAt:'2026-12-20',amount:95.22,actor:'eva'}}}};
assert.equal(occurrences(moved,'2026-12-31').find(o=>o.due==='2026-11-03').paid,true);
assert.equal(occurrences(moved,'2026-12-31',{'2026-11-03':{paid:false,revision:1}}).find(o=>o.due==='2026-11-03').paid,false);
console.log('PASS: shared private payment keeps its history; later family status takes precedence.');

const {overviewScope}=await import('./family-model.mjs');
const own={...shared,id:'own',scope:'private',ownerUid:'eva',readers:[],confirmers:[],editors:[]};
const other={...own,id:'other',ownerUid:'someone'};
const earned=(id,scope,amount)=>({...normalizeLegacy({name:id,due:'2026-12-01',freq:'once',amount},'income'),id,scope,ownerUid:scope==='private'?'eva':undefined,readers:['eva'],confirmers:[],editors:[]});
const a=earned('incomeR','family',100),b=earned('incomeS','private',200),c=earned('unpaid','family',500);
const totals=familyOverview([shared,own,other,a,b,c],{shared:{},own:{},other:{},incomeR:{'2026-12-01':{paid:true,amount:100}},incomeS:{'2026-12-01':{paid:true,amount:200}},unpaid:{}},'eva',true,'2026-12-20');
const rTotals=overviewScope(totals,'family'),sTotals=overviewScope(totals,'private');
assert.equal(rTotals.currentTotal,95.22);assert.equal(sTotals.currentTotal,95.22);
assert.equal(rTotals.pastTotal,95.22);assert.equal(sTotals.pastTotal,95.22);
assert.equal(rTotals.incomeTotal,100);assert.equal(sTotals.incomeTotal,200);
for(const k of ['currentTotal','pastTotal','incomeTotal'])assert.equal(totals[k],rTotals[k]+sTotals[k]);
assert.equal(overviewScope(totals,'private').current.some(x=>x.item.id==='other'),false);
console.log('PASS: three scoped summaries reconcile, exclude unpaid income and other private accounts.');

const {backfillDates}=await import('./family-model.mjs');
const due25={due:'2026-12-25',freq:'monthly',amount:10};
assert.deepEqual(backfillDates(due25,'2026-12-20'),Array.from({length:11},(_,i)=>'2026-'+String(i+1).padStart(2,'0')+'-25'));
assert.deepEqual(backfillDates({...due25,freq:'custom',months:[1,4,7,10]},'2026-12-20'),['2026-01-25','2026-04-25','2026-07-25','2026-10-25']);
assert.deepEqual(backfillDates({...due25,freq:'quarterly'},'2026-12-20'),['2026-03-25','2026-06-25','2026-09-25']);
assert.deepEqual(backfillDates({...due25,freq:'once'},'2026-12-20'),[]);
assert.deepEqual(backfillDates({due:'2026-01-31',freq:'monthly',amount:10},'2026-04-30'),['2026-01-31','2026-02-28','2026-03-28','2026-04-28']);
const historic={kind:'payment',details:due25,legacy:{importedStates:{'2026-01-25':{paid:true,paidAt:'2026-01-20',amount:10,actor:'eva'},'2026-02-25':{paid:false,paidAt:'',amount:10,actor:''}}}};
assert.deepEqual(occurrences(historic,'2026-12-31').map(o=>[o.due,o.paid]),[['2026-01-25',true],['2026-02-25',false],['2026-12-25',false]]);
assert.equal(occurrences(historic,'2026-12-31',{'2026-12-25':{paid:true,paidAt:'2026-12-20',amount:10}}).at(-1).paid,true);
console.log('PASS: historical dates, custom and quarterly recurrence, historical paid state and early payment.');

const archived=(x,keep)=>({...x,details:{...x.details,archived:true,archiveHistory:keep,archivedAt:'2026-12-20'}});
const retained=archived({...own,id:'retained'},true),removed=archived({...own,id:'removed'},false);
const transferred={...own,id:'transferred',details:{...own.details,archived:true}};
const privateForeign=archived({...other,id:'foreign'},true);
const archivedIncome=archived({...b,id:'oldIncome'},true);
const state={ '2026-12-03':{paid:true,paidAt:'2026-12-05',amount:42},'2027-01-03':{paid:true,paidAt:'2026-12-10',amount:10},'2027-02-03':{paid:true,paidAt:'2026-12-21',amount:100}};
const rows=familyOverview([retained,removed,transferred,privateForeign,archivedIncome],{retained:state,removed:state,transferred:state,foreign:state,oldIncome:{'2026-12-01':{paid:true,paidAt:'2026-12-02',amount:200}}},'eva',true,'2026-12-22');
assert.equal(rows.visible.length,0);assert.equal(rows.currentTotal,0);assert.equal(rows.pastTotal,0);assert.equal(rows.upcoming.length,0);
assert.equal(rows.paidExpenseTotal,52);assert.equal(rows.incomeTotal,200);
assert.ok(rows.history.every(o=>['retained','oldIncome'].includes(o.item.id)));
assert.equal(overviewScope(rows,'family').paidExpenseTotal,0);assert.equal(overviewScope(rows,'private').paidExpenseTotal,52);
assert.equal(rows.ready,true);
console.log('PASS: archived paid records retained in reports, excluded future/unpaid, private isolation, no transferred duplicates.');

const {annualFinance}=await import('./family-model.mjs');
const plan=(id,scope,kind,amount,due,category='Bývanie',freq='once')=>({...normalizeLegacy({name:id,due,amount,category,freq},kind),id,scope,ownerUid:scope==='private'?'eva':undefined,readers:['eva'],confirmers:[],editors:[]});
const rent=plan('rent','family','payment',100,'2026-10-10','Bývanie','monthly');
const privateRent=plan('personal-rent','private','payment',50,'2026-12-10','Energie a bývanie');
const early=plan('early','family','payment',70,'2027-01-01','Auto a moto');
const salary=plan('salary','private','income',1000,'2026-12-01');
const notReceived=plan('not-received','family','income',400,'2026-12-11');
const archivedPlan=archived(plan('archived','family','payment',60,'2026-11-11','Auto a moto','monthly'),true);
const deletedPlan=archived(plan('deleted','family','payment',900,'2026-12-01'),false);
const hiddenPlan={...plan('other','private','payment',999,'2026-12-01'),ownerUid:'other'};
const hiddenShared={...plan('not-shared','family','payment',555,'2026-12-01'),readers:[]};
const event=plan('event','family','task',999,'2026-12-01');
const reportStates={rent:{'2026-10-10':{paid:true,paidAt:'2026-11-01',amount:100}},'personal-rent':{},early:{'2027-01-01':{paid:true,paidAt:'2026-12-18',amount:70}},salary:{'2026-12-01':{paid:true,paidAt:'2026-12-01',amount:1000}},'not-received':{},archived:{'2026-11-11':{paid:true,paidAt:'2026-11-11',amount:60}},deleted:{'2026-12-01':{paid:true,amount:900}},other:{},'not-shared':{},event:{'2026-12-01':{paid:true,amount:999}}};
const annualData=familyOverview([rent,privateRent,early,salary,notReceived,archivedPlan,deletedPlan,hiddenPlan,hiddenShared,event],reportStates,'eva',false,'2026-12-20');
const report=annualFinance(annualData,reportStates),familyReport=annualFinance(annualData,reportStates,'family'),privateReport=annualFinance(annualData,reportStates,'private');
assert.equal(report.months.length,12);assert.equal(report.months[9].expense,0);assert.equal(report.months[10].expense,260);assert.equal(report.months[11].expense,220);assert.equal(report.months[11].income,1000);assert.equal(report.months[10].balance,-260);
assert.deepEqual(report.totals,{income:1000,expense:480,paidExpense:230,plannedExpense:250,balance:520});
assert.deepEqual(report.categories.map(c=>[c.name,c.amount]),[['Bývanie',350],['Auto a moto',130]]);
assert.ok(Math.abs(report.categories.reduce((n,c)=>n+c.percent,0)-100)<1e-9);
for(const k of Object.keys(report.totals))assert.equal(report.totals[k],familyReport.totals[k]+privateReport.totals[k]);
assert.equal(annualFinance(annualData,reportStates,'all',false,'2027').totals.expense,1200); // early payment not repeated next year
console.log('PASS: yearly report, actual dates, forecast, negative balances, archives, category totals and access scopes.');

const {paymentBackfillRows}=await import('./family-model.mjs');
for(const [freq,months,scheduled] of [['monthly',[],[1,2,3,4,5,6,7,8,9,10,11,12]],['quarterly',[],[3,6,9,12]],['halfyear',[],[6,12]],['yearly',[],[12]],['custom',[2,5,9],[2,5,9]]]){
 const rows=paymentBackfillRows({due:'2027-12-25',freq,months,amount:100},'2026-12-20');assert.equal(rows.length,11);assert.deepEqual(rows.filter(r=>r.scheduled).map(r=>Number(r.month.slice(5,7))),scheduled.filter(m=>m!==12));
 assert.deepEqual(paymentBackfillRows({due:'2027-12-25',freq,months,amount:100},'2026-12-25').filter(r=>r.scheduled).map(r=>Number(r.month.slice(5,7))),scheduled);
}
assert.deepEqual(paymentBackfillRows({due:'2026-12-25',freq:'monthly',amount:100},'2026-11-23').map(r=>r.month),Array.from({length:10},(_,i)=>'2026-'+String(i+1).padStart(2,'0')));
assert.equal(paymentBackfillRows({due:'2026-01-31',freq:'monthly',amount:100},'2026-04-20')[2].due,'2026-03-28');
console.log('PASS: month-by-month payment defaults, recurrence phase and no duplicated starting dates.');

// Legacy and new supplements must be counted exactly once in the correct month and scope.
const auditIncome={...salary,details:{...salary.details,due:'2026-12-01',incomeSupplements:{'2026-01':[{amount:25,addedAt:'2026-01-20'},{amount:15,addedAt:'2026-12-18'}],'2026-12':[{amount:7,addedAt:'2026-12-18'}]}},legacy:{supplements:{'2026-01':[{amount:25,addedAt:'2026-01-20'}]}}};
const auditStates={salary:{'2026-12-01':{paid:true,paidAt:'2026-12-01',amount:1000}}};
const auditData=familyOverview([auditIncome],auditStates,'eva',true,'2026-12-20');
const auditReport=annualFinance(auditData,auditStates);
assert.equal(auditReport.months[0].income,40);assert.equal(auditReport.months[11].income,1007);assert.equal(auditReport.totals.income,1047);assert.equal(auditData.incomeTotal,1007);assert.equal(overviewScope(auditData,'private').incomeTotal,1007);
assert.equal(annualFinance(auditData,auditStates,'family').totals.income,0);
console.log('PASS: imported and new income supplements reconcile without duplicates.');

// Regression: Dec 25 cannot enter history on Dec 23 for any recurrence.
for(const freq of ['monthly','quarterly','halfyear','yearly','custom','weekly','once']){
 const details={due:'2026-12-25',freq,months:[3,6,9,12],amount:100};
 assert.ok(paymentBackfillRows(details,'2026-12-23').every(r=>r.due<='2026-12-23'));
 assert.ok(!paymentBackfillRows(details,'2026-12-23').some(r=>r.due==='2026-12-25'));
 assert.ok(paymentBackfillRows(details,'2026-12-25').some(r=>r.due==='2026-12-25'&&r.scheduled));
}
assert.deepEqual(paymentBackfillRows({due:'2026-12-25',freq:'once'},'2026-12-23'),[]);
assert.deepEqual(paymentBackfillRows({due:'2026-01-31',freq:'monthly'},'2026-02-27').map(r=>r.due),['2026-01-31']);
assert.deepEqual(paymentBackfillRows({due:'2026-01-31',freq:'monthly'},'2026-02-28').map(r=>r.due),['2026-01-31','2026-02-28']);
const {reminderInstant,customReminder,reminderDue}=await import('./family-model.mjs');
const at=reminderInstant('2026-12-25','14:37');assert.equal(new Date(at).getHours(),14);assert.equal(new Date(at).getMinutes(),37);
assert.equal(reminderInstant('2026-02-30','14:37'),'');assert.equal(reminderInstant('2026-12-25','24:00'),'');
const reminder={details:{reminderAt:at}};
assert.equal(reminderDue(reminder,Date.parse(at)-1),false);assert.equal(reminderDue(reminder,Date.parse(at)),true);
assert.equal(reminderDue({details:{...reminder.details,archived:true}},Date.parse(at)),false);
assert.equal(customReminder({details:{reminderAt:''},legacy:{reminderAt:at}}),'');
console.log('PASS: exact backfill cutoff, all frequencies, month-end and one-off reminder minute.');

// Receipt before the due date is booked on the actual receipt date, including another month/year.
const decemberSalary=plan('salary-dec','family','income',3800,'2026-12-27','Muž','monthly');
const januarySalary=plan('salary-jan','private','income',200,'2027-01-05','Iné','monthly');
const nextStates={'salary-dec':{'2026-12-27':{paid:true,paidAt:'2026-12-26',amount:3800}},'salary-jan':{'2027-01-05':{paid:true,paidAt:'2026-12-26',amount:200}}};
let receipts=familyOverview([decemberSalary,januarySalary],nextStates,'eva',true,'2026-12-26');
assert.equal(receipts.incomeTotal,4000);assert.equal(overviewScope(receipts,'family').incomeTotal,3800);assert.equal(overviewScope(receipts,'private').incomeTotal,200);
assert.deepEqual(receipts.incomes.map(o=>o.item.id),['salary-dec','salary-jan']);
assert.equal(annualFinance(receipts,nextStates).months[11].income,4000);
receipts=familyOverview([decemberSalary,januarySalary],nextStates,'eva',true,'2027-01-05');
assert.equal(receipts.incomeTotal,0);assert.equal(annualFinance(receipts,nextStates).totals.income,0);
assert.equal(receipts.upcoming.find(o=>o.item.id==='salary-jan').due,'2027-02-05');
assert.equal(familyOverview([decemberSalary],{'salary-dec':{}},'eva',true,'2026-12-26').incomeTotal,0);
assert.equal(paymentBackfillRows(decemberSalary.details,'2026-12-26').some(r=>r.due==='2026-12-27'),false);
console.log('PASS: early receipts, actual month/year totals, next recurrence preserved, no double count or automatic historical confirmation.');

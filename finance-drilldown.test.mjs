import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from './family-model.mjs';
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.dataset={};this.hidden=false;this.open=false;this.classList={toggle(){}}}
 append(...nodes){for(const n of nodes){if(n instanceof El)n.parentNode=this;this.children.push(n)}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 addEventListener(name,fn){(this.events??={})[name]=fn}
 setAttribute(k,v){this[k]=v}
 querySelectorAll(){return []}
 showModal(){this.open=true}
 close(){this.open=false}
 get text(){return this.textContent+this.children.map(n=>typeof n==='string'?n:n.text).join(' ')}
}
const els=Object.fromEntries(['root','status','modal','familyNav','familyRefresh','familyPullNotice','privateBack'].map(id=>[id,new El()]));
const noop=()=>{},docEvents={},storage=new Map();
const ctx=vm.createContext({...model,URLSearchParams,location:{search:'',replace:noop},today:()=> '2026-12-20',document:{getElementById:id=>els[id],createElement:tag=>new El(tag),createTextNode:s=>s,addEventListener:(name,fn)=>{docEvents[name]=fn}},window:{addEventListener:noop,scrollTo:noop,scrollY:0},initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:noop,setInterval:noop,console,crypto:globalThis.crypto,localStorage:{getItem:()=>null},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setTimeout:noop});
vm.runInContext(fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8').replace(/^import .*;$/gm,''),ctx);
const make=(id,name,kind,amount,due,scope='family',ownerUid='eva',readers=['eva'])=>({id,scope,ownerUid,kind,details:{name,amount,due,freq:'once'},legacy:{},readers,confirmers:[],editors:[]});
ctx.fixture=[
 make('salary','Rodinná mzda','income',1000,'2026-12-01'),
 make('privateSalary','Súkromný príjem','income',300,'2026-12-01','private'),
 make('pendingSalary','Nepotvrdená mzda','income',600,'2026-12-03'),
 make('priorSalary','Novembrová mzda','income',500,'2026-11-30'),
 make('earlySalary','Januárová mzda vopred','income',700,'2027-01-03'),
 make('futureSalary','Budúca mzda','income',900,'2027-01-08'),
 make('prepaidSalary','Decembrová mzda v novembri','income',450,'2026-12-05'),
 make('paid','Elektrina uhradená','payment',85,'2026-11-15'),
 make('privatePaid','Súkromná úhrada','payment',30,'2026-12-01','private'),
 make('priorPaid','Stará úhrada','payment',500,'2026-11-12'),
 make('unpaid','Internet neuhradený','payment',40,'2026-12-16'),
 make('privateUnpaid','Súkromné neuhradené','payment',20,'2026-12-16','private'),
 make('past','Starý dlh','payment',60,'2026-11-15'),
 make('hidden','Cudzia platba','payment',999,'2026-12-01','family','other',[]),
 make('hiddenPrivate','Cudzí súkromný príjem','income',999,'2026-12-01','private','other')
];
const paid=(amount,paidAt)=>({paid:true,paidAt,amount});
ctx.testStates={salary:{'2026-12-01':paid(1000,'2026-12-01')},privateSalary:{'2026-12-01':paid(300,'2026-12-01')},pendingSalary:{},earlySalary:{'2027-01-03':paid(700,'2026-12-19')},futureSalary:{},prepaidSalary:{'2026-12-05':paid(450,'2026-11-28')},priorSalary:{'2026-11-30':paid(500,'2026-11-30')},paid:{'2026-11-15':paid(85,'2026-12-01')},privatePaid:{'2026-12-01':paid(30,'2026-12-01')},priorPaid:{'2026-11-12':paid(500,'2026-11-13')},unpaid:{},privateUnpaid:{},past:{},hidden:{},hiddenPrivate:{'2026-12-01':paid(999,'2026-12-01')}};
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};fid='family';members=[{uid:'eva',name:'Eva'}];items=fixture;states=testStates;loaded=true;render()",ctx);
const all=e=>[e,...e.children.filter(x=>x instanceof El).flatMap(all)];
const tap=async(metric,scope,section,sum,includes,excludes)=>{
 vm.runInContext("navigate('home')",ctx);
 const tile=all(els.root).find(x=>x.dataset.financeMetric===metric);
 const node=all(tile).find(x=>x.dataset.financeScope===scope);
 assert.equal(node.tag,'button');
 const amount=node.children.find(x=>x.className?.includes('financeTileValue')||x.className?.includes('financeTileSplitValue')).textContent;
 assert.equal(amount,sum);
 await node.onclick();await Promise.resolve();
 assert.equal(vm.runInContext('activeSection',ctx),section);
 assert.equal(vm.runInContext('drillScope',ctx),scope);
 assert.equal(all(els.root).find(x=>x.className?.includes('financeDetailTotal')).textContent,amount);
 const report=section==='income-month'?all(els.root).find(x=>x.className?.includes('financeDetailTotal')).parentNode:els.root;
 for(const name of includes)assert.ok(report.text.includes(name),name);
 for(const name of excludes)assert.ok(!report.text.includes(name),name);
 assert.ok(!els.root.text.includes('Cudzia platba')&&!els.root.text.includes('Cudzí súkromný príjem'));
 assert.equal(all(els.root).filter(e=>e.textContent==='← Späť').length,1);
};
const money=v=>v.toLocaleString('sk-SK',{style:'currency',currency:'EUR'});
await tap('incomeTotal','all','income-month',money(2000),['Rodinná mzda','Súkromný príjem','Januárová mzda vopred'],['Nepotvrdená mzda','Novembrová mzda','Elektrina uhradená','Decembrová mzda v novembri']);
await tap('incomeTotal','private','income-month',money(300),['Súkromný príjem'],['Rodinná mzda']);
await tap('incomeTotal','family','income-month',money(1700),['Rodinná mzda','Januárová mzda vopred'],['Súkromný príjem','Budúca mzda']);
const waiting=all(els.root).find(x=>x.tag==='details'&&x.text.includes('Nepotvrdené príjmy'));
assert.ok(waiting);assert.equal(waiting.open,false);assert.match(waiting.text,/Nepotvrdená mzda/);assert.match(waiting.text,/Budúca mzda/);assert.doesNotMatch(waiting.text,/Januárová mzda vopred/);
await tap('paidExpenseTotal','all','paid-month',money(115),['Elektrina uhradená','Súkromná úhrada'],['Stará úhrada','Rodinná mzda','Internet neuhradený']);
await tap('paidExpenseTotal','private','paid-month',money(30),['Súkromná úhrada'],['Elektrina uhradená']);
await tap('paidExpenseTotal','family','paid-month',money(85),['Elektrina uhradená'],['Súkromná úhrada']);
await tap('currentTotal','all','current',money(60),['Internet neuhradený','Súkromné neuhradené'],['Starý dlh']);
await tap('pastTotal','all','past',money(60),['Starý dlh'],['Internet neuhradený']);
vm.runInContext("navigate('income-month','private');rememberRefreshView('test')",ctx);
ctx.location.search='?refresh=test';
vm.runInContext("activeSection='home';drillScope='all';restoreRefreshView(user);render()",ctx);
assert.equal(vm.runInContext('activeSection',ctx),'income-month');assert.equal(vm.runInContext('drillScope',ctx),'private');
assert.equal(vm.runInContext('swipeAllowed()',ctx),true);
console.log('PASS: all four clickable tiles, exact totals and monthly rows, R/S filters, historical paid date, member privacy, back and refresh navigation.');

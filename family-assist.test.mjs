import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from './family-model.mjs';
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='';this.dataset={};this.hidden=false;this.open=false;this.classList={toggle(){}}}
 append(...nodes){for(const n of nodes){if(n instanceof El)n.parentNode=this;this.children.push(n)}}
 replaceChildren(...nodes){for(const n of this.children){if(n instanceof El)n.parentNode=null}this.children=[];this.append(...nodes)}
 addEventListener(name,fn){(this.events??={})[name]=fn}
 setAttribute(k,v){this[k]=v}
 querySelectorAll(selector){const key=selector==='details[data-home-group]'?'homeGroup':selector==='details[data-access-group]'?'accessGroup':selector==='details[data-list-group]'?'listGroup':null;return key?this.children.filter(x=>x instanceof El).flatMap(x=>[...(x.tag==='details'&&x.dataset[key]?[x]:[]),...x.querySelectorAll(selector)]):[]}
 showModal(){this.open=true}
 close(){this.open=false}
 focus(){}
 get text(){return this.textContent+this.children.map(n=>typeof n==='string'?n:n.text).join(' ')}
}
const els=Object.fromEntries(['root','status','modal','familyNav','familyRefresh','familyPullNotice','privateBack','familySearch','familyHelp'].map(id=>[id,new El()]));
const noop=()=>{};const docEvents={},storage=new Map(),refreshURLs=[];const ctx=vm.createContext({...model,URLSearchParams,location:{search:'',replace:url=>refreshURLs.push(url)}, today:()=> '2026-12-20', document:{getElementById:id=>els[id],createElement:tag=>new El(tag),createTextNode:s=>s,addEventListener:(name,fn)=>{docEvents[name]=fn}},window:{addEventListener:noop,scrollTo:noop,scrollY:0},initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:noop,setInterval:noop,console,crypto:globalThis.crypto,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},fetch:async()=>({ok:true,text:async()=>'<title>Cash Flow – Rodinný účet</title>'}),setTimeout});
vm.runInContext(fs.readFileSync(new URL('./assist.js',import.meta.url),'utf8'),ctx);
const module=fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
vm.runInContext(module,ctx);
const all=el=>[el,...el.children.filter(n=>n instanceof El).flatMap(all)];
const find=(label)=>all(els.modal).find(e=>e.tag==='button'&&e.textContent===label);
const field=label=>{const l=all(els.modal).find(e=>e.tag==='label'&&e.textContent===label);return all(els.modal).find(e=>e.id===l.htmlFor)};
const tick=()=>new Promise(r=>setImmediate(r));
const click=async label=>{assert.ok(find(label),'Missing '+label);find(label).onclick();await tick()};
const writes=[];
ctx.collection=(...args)=>({path:args.map(a=>a?.path||a).join('/')});
ctx.doc=(...args)=>({path:args.map(a=>a?.path||a).join('/')});
ctx.setDoc=async(r,d)=>writes.push(d);
ctx.serverTimestamp=()=>0;
ctx.fixture=[
 {id:'seen',kind:'payment',scope:'family',details:{name:'Môj výdavok',amount:20,due:'2026-12-03',freq:'once',company:'Firma',vs:'0012'},legacy:{},readers:['eva'],confirmers:[],editors:[]},
 {id:'hidden',kind:'payment',scope:'family',details:{name:'Cudzí výdavok',amount:20,due:'2026-12-03',freq:'once'},legacy:{},readers:['other'],confirmers:[],editors:[]},
 {id:'private',kind:'income',scope:'private',ownerUid:'other',details:{name:'Cudzí príjem',amount:999,due:'2026-12-03',freq:'once'},legacy:{},readers:[],confirmers:[],editors:[]}
];
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};fid='f1';members=[{uid:'eva',name:'Eva'}];items=fixture;states={seen:{},hidden:{},private:{}};loaded=true;render()",ctx);
assert.deepEqual(Array.from(vm.runInContext('searchRecords().map(x=>x.id)',ctx)),['seen']);
vm.runInContext('openSearch()',ctx);
const search=all(els.modal).find(e=>e.type==='search');search.value='Cudzí';search.oninput();assert.match(els.modal.text,/0 výsledkov/);
search.value='0012';search.oninput();assert.match(els.modal.text,/Môj výdavok/);
// Search exposes direct income confirmation only for active permitted income, including future dates.
const makeIncome=(id,name,confirmers,kind='income',archived=false)=>({id,kind,scope:'family',details:{name,amount:200,due:'2026-12-25',freq:'monthly',...(archived?{archived:true,archiveHistory:true}:{})},legacy:{},readers:['eva'],confirmers,editors:[]});
ctx.searchFixture=[...ctx.fixture,makeIncome('allowed','Skorá výplata',['eva']),makeIncome('denied','Len na čítanie',[]),makeIncome('archived','Archivovaná výplata',['eva'],'income',true)];
vm.runInContext("modal.close();searchView=null;items=searchFixture;states={seen:{},hidden:{},private:{},allowed:{},denied:{},archived:{}};openSearch()",ctx);
const incomeSearch=all(els.modal).find(e=>e.type==='search');
incomeSearch.value='Len na čítanie';incomeSearch.oninput();assert.match(els.modal.text,/Len na čítanie/);assert.equal(find('Potvrdiť príjem'),undefined);
incomeSearch.value='Archivovaná výplata';incomeSearch.oninput();assert.equal(find('Potvrdiť príjem'),undefined);
incomeSearch.value='Skorá výplata';incomeSearch.oninput();assert.match(els.modal.text,/Skorá výplata/);await click('Potvrdiť príjem');await new Promise(r=>setTimeout(r,5));
assert.match(els.modal.text,/Vyber plánovaný termín/);assert.equal(field('Vyber plánovaný termín').value,'2026-12-25');
await click('Pokračovať');await new Promise(r=>setTimeout(r,5));assert.match(els.modal.text,/Kedy bol príjem prijatý/);assert.equal(field('Skutočný dátum prijatia').value,'2026-12-20');
vm.runInContext("modal.close();searchView=null;items=fixture;states={seen:{},hidden:{},private:{}}",ctx);
console.log('PASS: search direct early income confirmation, date selection, permission and archived isolation.');
vm.runInContext('modal.close();searchView=null;startGuide()',ctx);
assert.match(els.modal.text,/Pripojil si sa k rodine/);
await click('Začať sprievodcu');assert.match(els.modal.text,/Pridaj prvý výdavok/);
await click('Pridať prvý výdavok');assert.match(els.modal.text,/Vyber kategóriu/);
await click('Bývanie');await click('Elektrika');
assert.match(els.modal.text,/Sprievodca/);
assert.equal(field('Názov').value,'Elektrika');
field('Suma (€)').value='85';field('Splatnosť / termín').value='2026-12-04';
const freq=field('Opakovanie');freq.value='monthly';freq.onchange();
const scope=field('Položka patrí do');scope.value='private';scope.onchange();
await click('Uložiť');assert.match(els.modal.text,/Platby od 1. januára/);assert.equal(writes.length,0);
await click('Nie');assert.equal(writes.length,1);assert.equal(writes[0].details.amount,85);assert.equal(writes[0].kind,'payment');
assert.equal(vm.runInContext('guide.phase',ctx),'saved');
els.modal.events.close();await new Promise(r=>setTimeout(r,5));assert.match(els.modal.text,/Pridaj svoj príjem/);
await click('Preskočiť tento krok');assert.match(els.modal.text,/Pridaj dôležitú udalosť/);
await click('Pridať dôležitú udalosť');await click('Smeti');await click('Komunálny odpad');
field('Splatnosť / termín').value='2026-12-24';await click('Uložiť');assert.equal(writes.length,2);assert.equal(writes[1].kind,'task');
els.modal.events.close();await new Promise(r=>setTimeout(r,5));assert.match(els.modal.text,/Rodina a tvoje súkromie/);
await click('Pokračovať');await click('Pokračovať');assert.match(els.modal.text,/Zopakovať úvod.*Prejdi do aplikácie/);
await click('Zopakovať úvod');assert.match(els.modal.text,/Vitaj v Cash Flow/);assert.equal(writes.length,2);
await click('Ukončiť sprievodcu');assert.equal(vm.runInContext('guide',ctx),null);
console.log('PASS: member privacy, real search, actual category selection and existing save flow, backfill, skip, event save, role-specific help, replay without duplicate writes.');

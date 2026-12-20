import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from './family-model.mjs';
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.dataset={};this.hidden=false;this.open=false;this.classList={toggle(){}}}
 append(...nodes){for(const n of nodes){if(n instanceof El)n.parentNode=this;this.children.push(n)}}
 replaceChildren(...nodes){for(const n of this.children){if(n instanceof El)n.parentNode=null}this.children=[];this.append(...nodes)}
 addEventListener(){}
 setAttribute(k,v){this[k]=v}
 querySelectorAll(selector){const key=selector==='details[data-home-group]'?'homeGroup':selector==='details[data-access-group]'?'accessGroup':selector==='details[data-list-group]'?'listGroup':null;return key?this.children.filter(x=>x instanceof El).flatMap(x=>[...(x.tag==='details'&&x.dataset[key]?[x]:[]),...x.querySelectorAll(selector)]):[]}
 showModal(){this.open=true}
 close(){this.open=false}
 get text(){return this.textContent+this.children.map(n=>typeof n==='string'?n:n.text).join(' ')}
}
const els=Object.fromEntries(['root','status','modal','familyNav','familyRefresh','privateBack'].map(id=>[id,new El()]));
const noop=()=>{};const docEvents={};const ctx=vm.createContext({...model,URLSearchParams,location:{search:''}, today:()=> '2026-12-20', document:{getElementById:id=>els[id],createElement:tag=>new El(tag),createTextNode:s=>s,addEventListener:(name,fn)=>{docEvents[name]=fn}},window:{addEventListener:noop,scrollTo:noop},initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:noop,setInterval:noop,console,crypto:globalThis.crypto,localStorage:{getItem:()=>null},setTimeout:noop});
const module=fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
vm.runInContext(module,ctx);
const make=(id,name,readers)=>({id,kind:'payment',details:{name,amount:20,due:'2026-12-03',freq:'once'},legacy:{},readers,confirmers:[],editors:[]});
ctx.fixture=[make('visible','Viditeľná platba',['eva']),make('hidden','Skrytá platba',[])];
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};items=fixture;states={visible:{},hidden:{}};loaded=true;render()",ctx);
const scopeGroups=()=>els.root.children.flatMap(x=>x.children).filter(x=>x.dataset?.financeScope).map(x=>x.dataset.financeScope);
assert.deepEqual(scopeGroups(),['family']);
assert.match(els.root.text,/Finančný prehľad/);assert.match(els.root.text,/Viditeľná platba/);assert.doesNotMatch(els.root.text,/Skrytá platba|Potvrdiť úhradu/);
assert.match(els.familyNav.text,/Prehľad.*Zoznam.*Nastavenia/);assert.match(els.familyNav.text,/Pridať/);
vm.runInContext("navigate('current')",ctx);assert.match(els.root.text,/Späť.*Neuhradené tento mesiac/);
const touch=(x,y)=>({identifier:1,clientX:x,clientY:y});
const gesture=(from,to,move=to,target=null)=>{
 let prevented=false;
 docEvents.touchstart({touches:[from],target});
 docEvents.touchmove({touches:[move],cancelable:true,preventDefault:()=>{prevented=true}});
 docEvents.touchend({changedTouches:[to],cancelable:true,preventDefault:()=>{prevented=true}});
 return prevented;
};
assert.equal(gesture(touch(15,100),touch(150,114)),true);
assert.match(els.root.text,/Finančný prehľad/);
vm.runInContext("navigate('past','family')",ctx);
assert.equal(gesture(touch(20,100),touch(25,250)),false);
assert.match(els.root.text,/Rodinné · Neuhradené minulé mesiace/);
assert.equal(gesture(touch(120,100),touch(250,102)),false);
assert.match(els.root.text,/Rodinné · Neuhradené minulé mesiace/);
els.modal.open=true;assert.equal(gesture(touch(15,100),touch(150,110)),false);els.modal.open=false;
assert.match(els.root.text,/Rodinné · Neuhradené minulé mesiace/);
assert.equal(gesture(touch(15,100),touch(150,110)),true);assert.match(els.root.text,/Finančný prehľad/);

vm.runInContext("navigate('items')",ctx);assert.match(els.root.text,/Viditeľná platba/);assert.doesNotMatch(els.root.text,/Skrytá platba/);
assert.equal(gesture(touch(15,100),touch(150,110)),true);assert.match(els.root.text,/Finančný prehľad/);
vm.runInContext("navigate('home')",ctx);assert.match(els.root.text,/Finančný prehľad/);
assert.equal(els.privateBack.hidden,true);
ctx.collection=()=>({});
let resolveDocs;
ctx.getDocsFromServer=()=>new Promise(resolve=>{resolveDocs=resolve});
vm.runInContext("members=[{uid:'eva',name:'Eva',role:'member'}];fid='family'",ctx);
vm.runInContext('render()',ctx);
const find=(el,label)=>el.textContent===label&&el.tag==='button'?el:el.children.filter(n=>n instanceof El).map(n=>find(n,label)).find(Boolean);
const choose=find(els.root,'Vybrať položky');assert.ok(choose);
choose.onclick();await Promise.resolve();
const loading=new Promise(resolve=>setImmediate(resolve));
assert.equal(els.modal.open,true);assert.match(els.modal.text,/Načítavam tvoje položky/);
resolveDocs({docs:[{id:'p1',data:()=>make('p1','Súkromný test',[])}]});
await loading;
assert.match(els.modal.text,/Súkromný test/);assert.match(els.modal.text,/Potvrdiť výber/);
let itemSnapshot;
ctx.onSnapshot=(q,opt,callback)=>{itemSnapshot??=callback;return ()=>{}};
vm.runInContext('watchItems({},epoch)',ctx);
itemSnapshot({metadata:{fromCache:false},docs:[]});
assert.equal(els.modal.open,true);assert.match(els.modal.text,/Súkromný test/);
els.modal.close();
ctx.getDocsFromServer=()=>Promise.reject(Object.assign(new Error('offline'),{code:'unavailable'}));
await vm.runInContext('shareChooser()',ctx);
assert.match(els.modal.text,/Položky sa nepodarilo načítať/);assert.match(els.modal.text,/Skúsiť znova/);
els.modal.close();
vm.runInContext("clearListeners()",ctx);assert.equal(els.familyNav.hidden,true);
// Combined view reads only the current owner's private collection and the family's collection.
const path=(...parts)=>parts.map(x=>typeof x==='string'?x:x.path||'').filter(Boolean).join('/');
ctx.collection=(...args)=>({path:path(...args)});
ctx.doc=(...args)=>({path:path(...args)});
const listeners=new Map();
ctx.onSnapshot=(q,opt,callback)=>{listeners.set(q.path,callback);return ()=>listeners.delete(q.path)};
ctx.localStorage={getItem:()=> 'done'};
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};fid='f1';members=[{uid:'eva',name:'Eva',role:'member'}];promptPaused=true;watchItems(col('items'),epoch,'family');watchItems(privateItemsRef(),epoch,'private')",ctx);
const snap=(...docs)=>({metadata:{fromCache:false},docs});
const entry=(id,data)=>({id,data:()=>data});
const shared={...make('same','Rodinná platba',['eva']),revision:1};
const personal={...make('same','Vlastná platba',[]),revision:1};
const fpath='familyV1/f1/items',ppath='personalCashFlowV1/eva/items';
listeners.get(fpath)(snap(entry('same',shared),entry('hidden',make('hidden','Cudzia rodinná platba',[]))));
assert.doesNotMatch(els.root.text,/Finančný prehľad/);
listeners.get(fpath+'/same/states')(snap());
listeners.get(ppath)(snap(entry('same',personal),entry('old',{...personal,details:{...personal.details,archived:true}})));
listeners.get(ppath+'/same/states')(snap());
assert.match(els.root.text,/R Rodinná platba/);
assert.match(els.root.text,/S Vlastná platba/);
assert.doesNotMatch(els.root.text,/Cudzia rodinná platba/);
assert.equal(vm.runInContext("familyOverview(items,states,user.uid,isAdmin(),'2026-12-20').currentTotal",ctx),40);
assert.equal(vm.runInContext("items.length",ctx),2);
const groups=els.root.children.flatMap(x=>x.children).filter(x=>x.dataset?.financeScope);
assert.deepEqual(groups.map(x=>x.dataset.financeScope),['all','private','family']);
assert.match(groups[0].text,/Celkové.*40,00/);
assert.match(groups[1].text,/Súkromné.*20,00/);
assert.match(groups[2].text,/Rodinné.*20,00/);
for(const [group,expected,excluded] of [[groups[1],'Vlastná platba','Rodinná platba'],[groups[2],'Rodinná platba','Vlastná platba']]){
 const button=group.children[1].children[0];
 button.onclick();await Promise.resolve();
 assert.match(els.root.text,new RegExp(expected));assert.doesNotMatch(els.root.text,new RegExp(excluded));
 assert.match(els.root.text,/Späť/);
 vm.runInContext("navigate('home')",ctx);
}
vm.runInContext("navigate('current','all')",ctx);assert.match(els.root.text,/Rodinná platba.*Vlastná platba|Vlastná platba.*Rodinná platba/);
vm.runInContext("navigate('past','private')",ctx);assert.match(els.root.text,/Súkromné · Neuhradené minulé mesiace/);
vm.runInContext("navigate('home')",ctx);

assert.equal(vm.runInContext("permissions(items.find(x=>x.scope==='private'),'other',true).see",ctx),false);
const currentItems=vm.runInContext('items',ctx);ctx.currentItems=currentItems;
vm.runInContext("items=currentItems.filter(x=>x.scope==='private');render()",ctx);assert.deepEqual(scopeGroups(),['private']);
vm.runInContext("items=[];render()",ctx);assert.deepEqual(scopeGroups(),['all']);
vm.runInContext("items=currentItems;render()",ctx);assert.deepEqual(scopeGroups(),['all','private','family']);
// A paid item still counts as present; section availability is not based on balances.
vm.runInContext("states['same']={'2026-12-03':{paid:true,amount:20}};states['private:same']={'2026-12-03':{paid:true,amount:20}};render()",ctx);
assert.deepEqual(scopeGroups(),['all','private','family']);
vm.runInContext("navigate('current')",ctx);
assert.match(els.root.text,/Tento mesiac neevidujem žiadne neuhradené platby/);
assert.equal(gesture(touch(15,100),touch(150,110)),true);
assert.match(els.root.text,/Finančný prehľad/);
vm.runInContext("states['same']={};states['private:same']={};render()",ctx);
const futureItem={...personal,scope:'private',ownerUid:'eva',id:'private:future',docId:'future',details:{...personal.details,due:'2026-12-25'}};
ctx.futureItem=futureItem;
const futureRow=vm.runInContext("occurrenceRow(futureItem,{due:'2026-12-25',amount:20,paid:false},permissions(futureItem,user.uid,false))",ctx);
assert.match(futureRow.text,/Neuhradené.*Potvrdiť úhradu/);
const paidRow=vm.runInContext("occurrenceRow(futureItem,{due:'2026-12-25',amount:20,paid:true,paidAt:'2026-12-20'},permissions(futureItem,user.uid,false))",ctx);
assert.match(paidRow.text,/Uhradené.*Zmeniť na neuhradené/);
assert.doesNotMatch(paidRow.text,/nepotvrdené/i);
const incomeRow=vm.runInContext("occurrenceRow({...futureItem,kind:'income'},{due:'2026-12-20',amount:20,paid:true},permissions(futureItem,user.uid,false))",ctx);
assert.match(incomeRow.text,/Potvrdené.*Zmeniť na nepotvrdené/);
find(futureRow,'Potvrdiť úhradu').onclick();await Promise.resolve();
assert.match(els.modal.text,/Kedy bola platba uhradená/);
const futureDate=els.modal.children.flatMap(x=>x.children).flatMap(x=>x.children).flatMap(x=>x.children).find(x=>x.tag==='input'&&x.type==='date');
assert.equal(futureDate?.value,'2026-12-20');
els.modal.close();
const writes=[];
ctx.serverTimestamp=()=>0;
ctx.runTransaction=async(db,fn)=>fn({get:async r=>({exists:()=>!r.path.includes('/states/'),data:()=>({revision:1,details:personal.details})}),set:(r,d)=>writes.push(['set',r.path,d]),update:(r,d)=>writes.push(['update',r.path,d])});
await vm.runInContext("setState(items.find(x=>x.scope==='private'),{due:'2026-12-03'},true,'2026-12-04',20)",ctx);
assert.deepEqual(writes.map(x=>x[1]),[ppath+'/same/states/2026-12-03',ppath+'/same']);
writes.length=0;
await vm.runInContext("setState(items.find(x=>x.scope==='family'),{due:'2026-12-03'},true,'2026-12-04',20)",ctx);
assert.deepEqual(writes.map(x=>x[1]),[fpath+'/same/states/2026-12-03']);
writes.length=0;
await vm.runInContext("updateItem(items.find(x=>x.scope==='private'),{details:{name:'Nový názov'}})",ctx);
assert.deepEqual(writes.map(x=>x[1]),[ppath+'/same']);
vm.runInContext("navigate('items')",ctx);
assert.match(els.root.text,/Vlastná platba.*Upraviť.*Vymazať položku/);
writes.length=0;
find(els.root,'Vymazať položku').onclick();await Promise.resolve();
assert.match(els.modal.text,/Vymazať položku.*prehľadoch a analýzach/);
find(els.modal,'Zrušiť').onclick();await Promise.resolve();assert.equal(writes.length,0);
vm.runInContext("archive(items.find(x=>x.scope==='private'))",ctx);
find(els.modal,'Áno, archivovať históriu').onclick();await new Promise(resolve=>setImmediate(resolve));
assert.equal(writes[0][1],ppath+'/same');assert.equal(writes[0][2].details.archiveHistory,true);assert.equal(writes[0][2].details.archived,true);
writes.length=0;
vm.runInContext("archive(items.find(x=>x.scope==='private'))",ctx);
find(els.modal,'Nie, vyradiť aj históriu').onclick();await new Promise(resolve=>setImmediate(resolve));
assert.equal(writes[0][2].details.archiveHistory,false);
const archived={...personal,details:{...personal.details,archived:true,archiveHistory:true,archivedAt:'2026-12-20'}};
listeners.get(ppath)(snap(entry('same',archived)));
listeners.get(ppath+'/same/states')(snap(entry('2026-12-03',{paid:true,paidAt:'2026-12-03',amount:20})));
vm.runInContext("render()",ctx);assert.doesNotMatch(els.root.text,/Vlastná platba/);
vm.runInContext("navigate('history','private')",ctx);assert.match(els.root.text,/Analýzy a história.*Vlastná platba.*Archivované/);assert.doesNotMatch(els.root.text,/Zmeniť na neuhradené/);
listeners.get(ppath)(snap(entry('same',{...archived,details:{...archived.details,archiveHistory:false}})));
assert.doesNotMatch(els.root.text,/Vlastná platba/);
listeners.get(ppath)(snap(entry('same',personal)));
listeners.get(ppath+'/same/states')(snap());
vm.runInContext("me.role='admin';navigate('settings')",ctx);
assert.doesNotMatch(els.root.text,/Vlastná platba/);
assert.match(els.root.text,/Rodinná platba/);
vm.runInContext("me.role='member';navigate('home');editItem(null)",ctx);
assert.match(els.modal.text,/R – Rodinná.*S – Súkromná/);
const all=(el)=>[el,...el.children.filter(n=>n instanceof El).flatMap(all)];
const scopeSelect=all(els.modal).find(el=>el.tag==='select'&&el.children.some(o=>o.value==='private'));
scopeSelect.value='private';scopeSelect.onchange();
const nameLabel=all(els.modal).find(el=>el.tag==='label'&&el.textContent==='Názov');
all(els.modal).find(el=>el.id===nameLabel.htmlFor).value='Nová súkromná';
const amountLabel=all(els.modal).find(el=>el.tag==='label'&&el.textContent==='Suma (€)');
all(els.modal).find(el=>el.id===amountLabel.htmlFor).value='25';
ctx.setDoc=async(r,d)=>writes.push(['create',r.path,d]);
writes.length=0;
const picker=all(els.modal).find(el=>el.tag==='fieldset');
assert.equal(picker.hidden,true);
const frequency=all(els.modal).find(el=>el.tag==='select'&&el.children.some(o=>o.value==='custom'));
frequency.value='custom';frequency.onchange();assert.equal(picker.hidden,false);
const months=all(picker).filter(el=>el.tag==='input');
assert.equal(months.length,12);assert.match(picker.text,/Január.*Február.*Marec.*Apríl.*Máj.*Jún.*Júl.*August.*September.*Október.*November.*December/);
find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));
assert.equal(writes.length,0);assert.equal(all(picker).find(el=>el.className==='error monthPickerError').hidden,false);
for(const value of ['1','4','7','10']){const checkbox=months.find(m=>m.value===value);checkbox.checked=true;checkbox.onchange()}
assert.equal(all(picker).find(el=>el.className==='error monthPickerError').hidden,true);
frequency.value='monthly';frequency.onchange();assert.equal(picker.hidden,true);
frequency.value='custom';frequency.onchange();assert.equal(picker.hidden,false);
find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));
assert.match(els.modal.text,/Platby od 1. januára/);assert.equal(writes.length,0);
const backfillRows=all(els.modal).filter(el=>el.className==='backfillEntry');
assert.ok(backfillRows.length>=4);
find(els.modal,'Všetky uhradené').onclick();await Promise.resolve();
const firstDate=all(backfillRows[0]).find(el=>el.tag==='input'&&el.type==='date');
firstDate.value='2026-01-21';
find(els.modal,'Potvrdiť výber').onclick();await new Promise(resolve=>setImmediate(resolve));
assert.equal(writes[0][1],ppath);assert.equal(writes[0][2].details.name,'Nová súkromná');
assert.equal(Object.values(writes[0][2].legacy.importedStates)[0].paidAt,'2026-01-21');
assert.ok(Object.values(writes[0][2].legacy.importedStates).every(x=>x.paid));

assert.equal(writes[0][2].readers.length,0);
assert.equal(writes[0][2].details.freq,'custom');assert.deepEqual(Array.from(writes[0][2].details.months),[1,4,7,10]);
ctx.savedCustom={...writes[0][2],id:'private:custom',docId:'custom',scope:'private',ownerUid:'eva'};
vm.runInContext('editItem(savedCustom)',ctx);
const editedPicker=all(els.modal).find(el=>el.tag==='fieldset');assert.equal(editedPicker.hidden,false);
assert.deepEqual(all(editedPicker).filter(el=>el.tag==='input'&&el.checked).map(el=>Number(el.value)),[1,4,7,10]);
els.modal.close();

vm.runInContext("clearListeners()",ctx);assert.equal(listeners.size,0);
// Old personal URLs enter the family dashboard; explicit personal mode remains local.
const init=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
for(const [query,redirect] of [['?from=family',true],['',true],['?mode=personal',false]]){
 let target='';vm.runInNewContext(init,{URL,document:{documentElement:{style:{}}},location:{href:'https://example.test/Cash-flow/index.html'+query,replace:u=>target=u}});
 assert.equal(target.includes('family.html'),redirect);
}
// Home disclosures start closed even with entries, remain open on a live render and can close again.
ctx.fixture23=[{...make('bill','Mesačný účet',['eva']),details:{name:'Mesačný účet',amount:60,due:'2026-12-03',freq:'once',category:'Bývanie'}},{...make('income','Výplata',['eva']),kind:'income'},{...make('event','Revízia',['eva']),kind:'task'}];
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};items=fixture23;states={bill:{},income:{},event:{}};loaded=true;modal.close();promptPaused=true;homeOpen.clear();navigate('home')",ctx);
const disclosures=()=>els.root.querySelectorAll('details[data-home-group]');
assert.deepEqual(disclosures().map(d=>[d.dataset.homeGroup,d.open]),[['income',false],['task',false]]);
assert.match(disclosures()[0].text,/Príjmy tento mesiac.*Výplata/);assert.match(disclosures()[1].text,/Udalosti.*Revízia/);
disclosures()[0].open=true;vm.runInContext('render()',ctx);assert.equal(disclosures()[0].open,true);assert.equal(disclosures()[1].open,false);
disclosures()[0].open=false;vm.runInContext('render()',ctx);assert.equal(disclosures()[0].open,false);
find(els.root,'Analýzy a história').onclick();await Promise.resolve();
assert.match(els.root.text,/Finančný prehľad · 2026.*Príjmy a výdavky po mesiacoch.*Rozdelenie ročných výdavkov/);
const table=all(els.root).find(el=>el.tag==='table');assert.equal(table.children[1].children.length,12);
assert.match(table.text,/December.*0,00.*60,00.*-60,00/);
assert.match(els.root.text,/Bývanie.*60,00.*100,0 %/);
assert.equal(all(els.root).find(el=>el.className==='financeTrack').children[0].style,'width:100%');
assert.equal(gesture(touch(15,100),touch(150,114),touch(150,114),{closest:q=>q.includes('.financeTableScroll')}),false);
assert.equal(gesture(touch(15,100),touch(150,114)),true);
assert.match(els.root.text,/Finančný prehľad/);
vm.runInContext("navigate('items')",ctx);
const listDisclosures=()=>els.root.querySelectorAll('details[data-list-group]');
assert.deepEqual(listDisclosures().map(d=>[d.dataset.listGroup,d.open]),[['income',false],['payment',false],['task',false]]);
assert.match(listDisclosures()[0].text,/Príjmy.*Výplata/);
const itemHeader=all(listDisclosures()[0]).find(el=>el.className==='itemHeader');assert.equal(itemHeader.children[0].className,'itemName');assert.equal(itemHeader.children[1].className,'amount');assert.match(fs.readFileSync(new URL('./family.html',import.meta.url),'utf8'),/\.itemHeader\{display:grid;grid-template-columns:minmax\(0,1fr\) max-content/);assert.match(listDisclosures()[1].text,/Výdavky.*Mesačný účet/);assert.match(listDisclosures()[2].text,/Udalosti.*Revízia/);
listDisclosures()[1].open=true;vm.runInContext('render()',ctx);assert.equal(listDisclosures()[1].open,true);assert.equal(listDisclosures()[0].open,false);
listDisclosures()[1].open=false;vm.runInContext('render()',ctx);assert.equal(listDisclosures()[1].open,false);
console.log('PASS: collapsible home and list, annual table, negative balance, chart and swipe.');
const privateContext=vm.createContext({...ctx,location:{search:'?scope=private'},document:ctx.document});
vm.runInContext(module,privateContext);
privateContext.fixture=[make('own','Súkromný výdavok',[])];
vm.runInContext("user={uid:'eva'};me={role:'admin',name:'Eva'};family={name:'Moje súkromné položky'};items=fixture;states={own:{}};loaded=true;render()",privateContext);
assert.deepEqual(scopeGroups(),['private']);assert.match(els.root.text,/Súkromný výdavok/);assert.match(els.root.text,/Len pre teba/);assert.equal(els.privateBack.hidden,false);assert.match(fs.readFileSync(new URL('./family.html',import.meta.url),'utf8'),/id="privateBack"[^>]+>← Späť do rodinného prehľadu/);
vm.runInContext("navigate('items')",privateContext);assert.doesNotMatch(els.root.text,/Prístupy/);
console.log('PASS: member dashboard, nav, drilldown, access restrictions, private back link, sharing button, combined dashboard and write routing, privacy, loading, and live snapshots.');


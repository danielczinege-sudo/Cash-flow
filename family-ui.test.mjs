import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from './family-model.mjs';
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.dataset={};this.hidden=false;this.open=false;this.classList={toggle(){}}}
 append(...nodes){for(const n of nodes){if(n instanceof El)n.parentNode=this;this.children.push(n)}}
 replaceChildren(...nodes){for(const n of this.children){if(n instanceof El)n.parentNode=null}this.children=[];this.append(...nodes)}
 addEventListener(name,fn){(this.events??={})[name]=fn}
 setAttribute(k,v){this[k]=v}
 querySelectorAll(selector){const key=selector==='details[data-home-group]'?'homeGroup':selector==='details[data-access-group]'?'accessGroup':selector==='details[data-list-group]'?'listGroup':null;return key?this.children.filter(x=>x instanceof El).flatMap(x=>[...(x.tag==='details'&&x.dataset[key]?[x]:[]),...x.querySelectorAll(selector)]):[]}
 showModal(){this.open=true}
 close(){this.open=false}
 get text(){return this.textContent+this.children.map(n=>typeof n==='string'?n:n.text).join(' ')}
}
const els=Object.fromEntries(['root','status','modal','familyNav','familyRefresh','familyPullNotice','privateBack'].map(id=>[id,new El()]));
const noop=()=>{};const docEvents={},storage=new Map(),refreshURLs=[];const ctx=vm.createContext({...model,URLSearchParams,location:{search:'',replace:url=>refreshURLs.push(url)}, today:()=> '2026-12-20', document:{getElementById:id=>els[id],createElement:tag=>new El(tag),createTextNode:s=>s,addEventListener:(name,fn)=>{docEvents[name]=fn}},window:{addEventListener:noop,scrollTo:noop,scrollY:0},initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:noop,setInterval:noop,console,crypto:globalThis.crypto,localStorage:{getItem:()=>null},sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},fetch:async()=>({ok:true,text:async()=>'<title>Cash Flow – Rodinný účet</title>'}),setTimeout:noop});
const module=fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
vm.runInContext(module,ctx);
const make=(id,name,readers)=>({id,kind:'payment',details:{name,amount:20,due:'2026-12-03',freq:'once'},legacy:{},readers,confirmers:[],editors:[]});
ctx.fixture=[make('visible','Viditeľná platba',['eva']),make('hidden','Skrytá platba',[])];
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};items=fixture;states={visible:{},hidden:{}};loaded=true;render()",ctx);
const walk=el=>[el,...el.children.filter(n=>n instanceof El).flatMap(walk)];
const metric=key=>walk(els.root).find(x=>x.dataset?.financeMetric===key);
const scopeNodes=key=>walk(metric(key)).filter(x=>x.dataset?.financeScope);
const scopeGroups=()=>scopeNodes('currentTotal').map(x=>x.dataset.financeScope);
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
ctx.window.scrollY=100;assert.equal(gesture(touch(20,100),touch(25,250)),false);ctx.window.scrollY=0;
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
const groups=scopeNodes('currentTotal');
assert.deepEqual(groups.map(x=>x.dataset.financeScope),['all','family','private']);
assert.match(groups[0]['aria-label'],/Celkové.*40,00/);
assert.match(groups[1]['aria-label'],/Rodinné.*20,00/);
assert.match(groups[2]['aria-label'],/Súkromné.*20,00/);
assert.equal(walk(els.root).filter(x=>x.dataset?.financeMetric).length,4);
for(const [button,expected,excluded] of [[groups[2],'Vlastná platba','Rodinná platba'],[groups[1],'Rodinná platba','Vlastná platba']]){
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
vm.runInContext("items=currentItems;render()",ctx);assert.deepEqual(scopeGroups(),['all','family','private']);
// A paid item still counts as present; section availability is not based on balances.
vm.runInContext("states['same']={'2026-12-03':{paid:true,amount:20}};states['private:same']={'2026-12-03':{paid:true,amount:20}};render()",ctx);
assert.deepEqual(scopeGroups(),['all','family','private']);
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
ctx.earlyIncome={...futureItem,kind:'income',details:{...futureItem.details,name:'Skorá výplata',amount:3800,due:'2026-12-25',freq:'monthly'}};
const earlyRow=vm.runInContext("occurrenceRow(earlyIncome,{due:'2026-12-25',amount:3800,paid:false},permissions(earlyIncome,user.uid,false))",ctx);
assert.match(earlyRow.text,/Nepotvrdené.*Potvrdiť/);
assert.equal(find(vm.runInContext("occurrenceRow(earlyIncome,{due:'2026-12-25',amount:3800,paid:false},{confirm:false})",ctx),'Potvrdiť'),undefined);
assert.equal(find(vm.runInContext("occurrenceRow({...earlyIncome,details:{...earlyIncome.details,archived:true}},{due:'2026-12-25',amount:3800,paid:false},{confirm:true})",ctx),'Potvrdiť'),undefined);
assert.equal(find(vm.runInContext("occurrenceRow({...earlyIncome,kind:'task'},{due:'2026-12-25',amount:0,paid:false},{confirm:true})",ctx),'Potvrdiť'),undefined);
find(earlyRow,'Potvrdiť').onclick();await Promise.resolve();
assert.match(els.modal.text,/Kedy bol príjem prijatý/);
const earlyDate=els.modal.children.flatMap(x=>x.children).flatMap(x=>x.children).flatMap(x=>x.children).find(x=>x.tag==='input'&&x.type==='date');assert.equal(earlyDate.value,'2026-12-20');assert.equal(earlyDate.max,'2026-12-20');
find(els.modal,'Potvrdiť príjem').onclick();await new Promise(r=>setImmediate(r));assert.equal(writes[0][1],ppath+'/future/states/2026-12-25');assert.equal(writes[0][2].paidAt,'2026-12-20');assert.equal(writes[0][2].amount,3800);writes.length=0;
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
assert.equal(els.root.children.at(-1).textContent,'← Späť');assert.equal(walk(els.root).filter(x=>x.textContent==='← Späť').length,1);
find(els.root,'← Späť').onclick();await Promise.resolve();assert.equal(vm.runInContext('activeSection',ctx),'home');vm.runInContext("navigate('history','private')",ctx);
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
assert.match(els.modal.text,/Chceš pridať platby od začiatku roka/);assert.equal(all(els.modal).filter(el=>el.className==='backfillEntry').length,0);
find(els.modal,'Áno').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,0);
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
assert.equal(els.root.children.at(-1).textContent,'← Späť');assert.equal(walk(els.root).filter(x=>x.textContent==='← Späť').length,1);
find(els.root,'← Späť').onclick();await Promise.resolve();assert.equal(vm.runInContext('activeSection',ctx),'home');
find(els.root,'Analýzy a história').onclick();await Promise.resolve();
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
// A vertical pull at the top refreshes exactly once; a short/diagonal pull or scroll does not.
vm.runInContext("modal.close();promptPaused=true;navigate('finance','family')",ctx);
assert.equal(gesture(touch(180,120),touch(180,150)),true);assert.equal(refreshURLs.length,0);
assert.equal(gesture(touch(180,100),touch(270,210)),false);assert.equal(refreshURLs.length,0);
ctx.window.scrollY=90;assert.equal(gesture(touch(180,100),touch(180,220)),false);assert.equal(refreshURLs.length,0);ctx.window.scrollY=0;
assert.equal(gesture(touch(180,100),touch(180,220),touch(180,180),{closest:q=>q.includes('input')}),false);assert.equal(refreshURLs.length,0);
els.modal.open=true;assert.equal(gesture(touch(180,100),touch(180,220)),false);els.modal.close();
docEvents.touchstart({touches:[touch(180,100)]});docEvents.touchmove({touches:[touch(180,190)],cancelable:true,preventDefault:noop});assert.match(els.familyPullNotice.text,/Pusti pre obnovenie/);docEvents.touchcancel();assert.equal(els.familyPullNotice.hidden,true);assert.equal(refreshURLs.length,0);
assert.equal(gesture(touch(180,100),touch(180,220)),true);await new Promise(resolve=>setImmediate(resolve));assert.equal(refreshURLs.length,1);
const refreshUrl=refreshURLs[0];assert.match(refreshUrl,/v2026\.12\.26\.01&refresh=/);assert.match(els.familyPullNotice.text,/Načítavam/);
const saved=JSON.parse([...storage.values()][0]);assert.equal(saved.section,'finance');assert.equal(saved.scope,'family');assert.equal(saved.uid,'eva');
ctx.location.search=refreshUrl.slice(refreshUrl.indexOf('?'));vm.runInContext("refreshing=false;activeSection='home';drillScope='all';restoreRefreshView(user);render()",ctx);assert.equal(vm.runInContext('activeSection',ctx),'finance');assert.equal(vm.runInContext('drillScope',ctx),'family');assert.equal(storage.size,0);
// Header refresh uses the same operation, preserves scroll and never discards an open modal.
ctx.window.scrollY=222;vm.runInContext("navigate('items')",ctx);listDisclosures()[0].open=true;
els.familyRefresh.events.click();await new Promise(resolve=>setImmediate(resolve));assert.equal(refreshURLs.length,2);const saved2=JSON.parse([...storage.values()][0]);assert.equal(saved2.scroll,222);assert.equal(saved2.section,'items');assert.deepEqual(saved2.list,['income']);ctx.window.scrollY=0;
ctx.location.search=refreshURLs[1].slice(refreshURLs[1].indexOf('?'));vm.runInContext("refreshing=false;activeSection='home';restoreRefreshView({uid:'someone-else'})",ctx);assert.equal(vm.runInContext('activeSection',ctx),'home');assert.equal(storage.size,0);
ctx.fetch=async()=>({ok:false});await vm.runInContext('refreshFamily()',ctx);assert.equal(refreshURLs.length,2);assert.equal(els.familyRefresh.disabled,false);assert.match(els.status.text,/Obnovenie sa nepodarilo/);
console.log('PASS: pull-to-refresh, single navigation, scroll restoration snapshot, button, offline and isolation.');

// New income history is offered to both scopes. Fixed amounts are prefilled, variable sums are entered separately.
const field=(label)=>{const l=all(els.modal).find(el=>el.tag==='label'&&el.textContent===label);return all(els.modal).find(el=>el.id===l.htmlFor)};
function fillIncome(scope,variable){
 vm.runInContext("modal.close();promptPaused=true;members=[{uid:'eva',name:'Eva',role:'member'}];editItem(null)",ctx);
 const kind=field('Typ');kind.value='income';kind.onchange();const selection=field('Položka patrí do');selection.value=scope;selection.onchange();
 field('Názov').value='Mzda';field('Suma (€)').value='200';field('Splatnosť / termín').value='2026-12-20';const freq=field('Opakovanie');freq.value='monthly';freq.onchange();
 const variableLabel=all(els.modal).find(el=>el.className==='check variableIncome');assert.equal(variableLabel.hidden,false);variableLabel.children[0].checked=variable;
}
for(const [scope,variable] of [['private',false],['family',true]]){
 writes.length=0;fillIncome(scope,variable);find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.match(els.modal.text,/Príjmy od 1. januára/);assert.equal(writes.length,0);
 assert.match(els.modal.text,/Chceš pridať príjmy od začiatku roka/);assert.equal(all(els.modal).filter(el=>el.className==='backfillEntry').length,0);
 find(els.modal,'Áno').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,0);
 const rows=all(els.modal).filter(el=>el.className==='backfillEntry');assert.equal(rows.length,12);
 const nums=rows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='number')),checks=rows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='checkbox'));
 assert.ok(checks.every(c=>c.checked));assert.ok(nums.every(n=>n.value==='200.00'));
 find(els.modal,'Žiadne prijaté').onclick();await Promise.resolve();assert.ok(checks.every(c=>!c.checked));assert.ok(nums.every(n=>n.value==='0.00'&&n.disabled));
 find(els.modal,'Všetky prijaté').onclick();await Promise.resolve();assert.ok(checks.every(c=>c.checked));assert.ok(nums.every(n=>n.value==='200.00'&&!n.disabled));
 checks.forEach((c,i)=>{if(i!==0&&i!==2){c.checked=false;c.onchange()}});nums[0].value='210';nums[2].value='220';
 find(els.modal,'Potvrdiť výber').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.equal(writes[0][1],scope==='private'?ppath:fpath);const savedIncome=writes[0][2];assert.equal(savedIncome.kind,'income');assert.equal(savedIncome.details.variable,variable);
 assert.deepEqual(Object.keys(savedIncome.legacy.importedStates),['2026-01-20','2026-03-20']);assert.ok(Object.values(savedIncome.legacy.importedStates).every(x=>x.paid));assert.equal(savedIncome.legacy.importedStates['2026-01-20'].amount,210);
}
// One-time expenses and receipts are asked about, but never generate recurring history.
for(const kind of ['payment','income']){
 writes.length=0;vm.runInContext("modal.close();editItem(null)",ctx);const type=field('Typ');type.value=kind;type.onchange();field('Názov').value='Jednorazová položka';field('Suma (€)').value='35';field('Splatnosť / termín').value='2026-12-20';
 find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.match(els.modal.text,/jednorazov/i);assert.equal(writes.length,0);assert.equal(all(els.modal).filter(el=>el.className==='backfillEntry').length,0);
 find(els.modal,'Áno').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(all(els.modal).filter(el=>el.className==='backfillEntry').length,1);assert.equal(writes.length,0);
 find(els.modal,'Späť').onclick();await Promise.resolve();assert.match(els.modal.text,/jednorazov/i);
 find(els.modal,'Nie').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.equal(Object.keys(writes[0][2].legacy).length,0);
}
// Future one-off items only save the planned item, without historical confirmations.
for(const kind of ['payment','income']){
 writes.length=0;vm.runInContext("modal.close();editItem(null)",ctx);const type=field('Typ');type.value=kind;type.onchange();field('Názov').value='Budúca položka';field('Suma (€)').value='35';field('Splatnosť / termín').value='2026-12-25';
 find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.deepEqual(Object.keys(writes[0][2].legacy),[]);assert.equal(els.modal.open,false);
}
// A recurring item can be saved without history; Back restores the unchanged entry form.
for(const kind of ['income','payment']){
 writes.length=0;fillIncome('private',true);const k=field('Typ');k.value=kind;k.onchange();
 find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,0);
 find(els.modal,'Späť').onclick();await Promise.resolve();assert.equal(field('Suma (€)').value,'200');
 find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));find(els.modal,'Nie').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.deepEqual(Object.keys(writes[0][2].legacy),[]);
}
// Quarterly income has every calendar month visible, with only the scheduled ones included.
writes.length=0;fillIncome('family',true);const quarterly=field('Opakovanie');quarterly.value='quarterly';quarterly.onchange();field('Splatnosť / termín').value='2026-12-25';
find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));find(els.modal,'Áno').onclick();await Promise.resolve();
const qRows=all(els.modal).filter(el=>el.className==='backfillEntry'),qChecks=qRows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='checkbox')),qAmounts=qRows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='number'));
assert.equal(qRows.length,11);assert.deepEqual(qChecks.map(c=>c.checked),Array.from({length:11},(_,i)=>(i+1)%3===0));assert.deepEqual(qAmounts.map(n=>n.value),Array.from({length:11},(_,i)=>(i+1)%3===0?'200.00':'0.00'));
find(els.modal,'Žiadne prijaté').onclick();await Promise.resolve();find(els.modal,'Všetky prijaté').onclick();await Promise.resolve();assert.deepEqual(qChecks.map(c=>c.checked),Array.from({length:11},(_,i)=>(i+1)%3===0));assert.equal(writes.length,0);
qChecks[0].checked=true;qChecks[0].onchange();assert.equal(qAmounts[0].value,'200.00');qChecks[0].checked=false;qChecks[0].onchange();assert.equal(qAmounts[0].value,'0.00');
find(els.modal,'Potvrdiť výber').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.deepEqual(Object.keys(writes[0][2].legacy.importedStates),['2026-03-25','2026-06-25','2026-09-25']);
console.log('PASS: private/family fixed and variable income backfill and one-time income/expense prompts.');
// Future income, expenses and events each have an independent, closed disclosure.
ctx.futureFixture25=[...ctx.fixture23,...['income','payment','task'].map((kind,i)=>({...make('future'+i,'Budúca '+kind,['eva']),kind,details:{name:'Budúca '+kind,amount:10,due:'2027-01-03',freq:'once'}}))];
vm.runInContext("modal.close();promptPaused=true;items=futureFixture25;states={bill:{},income:{},event:{},future0:{},future1:{},future2:{}};homeOpen.clear();navigate('home')",ctx);
const futureGroups=()=>disclosures().filter(d=>d.dataset.homeGroup.startsWith('future-'));
assert.deepEqual(futureGroups().map(d=>[d.dataset.homeGroup,d.open]),[['future-income',false],['future-payment',false],['future-task',false]]);
assert.match(futureGroups()[0].text,/Budúca income/);assert.doesNotMatch(futureGroups()[0].text,/Budúca payment|Budúca task/);
assert.match(futureGroups()[1].text,/Budúca payment/);assert.match(futureGroups()[2].text,/Budúca task/);
futureGroups()[1].open=true;vm.runInContext('render()',ctx);assert.equal(futureGroups()[1].open,true);assert.equal(futureGroups()[0].open,false);
// The Jan-to-today payment entry: only past months, future December remains in the estimate.
ctx.details25={due:'2026-12-25',freq:'quarterly',amount:75,months:[]};let captured25=null;ctx.save25=async h=>{captured25=h};
vm.runInContext("modal.close();backfillUI(details25,save25,'payment')",ctx);
assert.equal(all(els.modal).filter(el=>el.className==='backfillEntry').length,0);find(els.modal,'Áno').onclick();await Promise.resolve();
const pRows=all(els.modal).filter(el=>el.className==='backfillEntry');assert.equal(pRows.length,11);assert.match(els.modal.text,/Celkovo ročne.*300,00/);
const included=pRows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='checkbox')),amounts=pRows.map(r=>all(r).find(el=>el.tag==='input'&&el.type==='number'));
assert.deepEqual(included.map(x=>x.checked),Array.from({length:11},(_,i)=>(i+1)%3===0));
assert.deepEqual(amounts.map(x=>x.value),Array.from({length:11},(_,i)=>(i+1)%3===0?'75.00':'0.00'));
assert.equal(amounts[0].disabled,true);included[0].checked=true;included[0].onchange();assert.equal(amounts[0].value,'75.00');included[0].checked=false;included[0].onchange();assert.equal(amounts[0].value,'0.00');
find(els.modal,'Všetky uhradené').onclick();await new Promise(resolve=>setImmediate(resolve));find(els.modal,'Potvrdiť výber').onclick();await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(Object.keys(captured25),['2026-03-25','2026-06-25','2026-09-25']);assert.ok(Object.values(captured25).every(x=>x.paid&&x.amount===75));
console.log('PASS: compact home tiles, grouped future periods, quarterly month amounts and manual toggle.');
// Regression audit against v2026.11.23.64: three-stage templates, event dates and reminder defaults.
vm.runInContext("modal.close();promptPaused=true;members=[{uid:'eva',name:'Eva',role:'member'}];addMenu()",ctx);
assert.match(els.modal.text,/Pridať príjem.*Pridať výdavky.*Pridať udalosť/);
find(els.modal,'Pridať výdavky').onclick();await Promise.resolve();
assert.match(els.modal.text,/Bývanie.*Auto a moto.*Poistenie.*Škola.*Telefón.*Úvery.*Investície a sporenia.*Šport/);
find(els.modal,'Bývanie').onclick();await Promise.resolve();assert.match(els.modal.text,/Hypotéka.*Elektrika.*Pridať vlastné/);
find(els.modal,'Hypotéka').onclick();await Promise.resolve();
assert.equal(field('Názov').value,'Hypotéka');assert.equal(field('Kategória').value,'Bývanie');assert.equal(field('Pripomenúť vopred').value,'3');
field('Suma (€)').value='100';const repeat=field('Opakovanie');repeat.value='monthly';repeat.onchange();assert.match(els.modal.text,/Celkovo ročne.*1[\s ]200,00/);
assert.match(els.modal.text,/Spoločnosť.*IBAN.*Variabilný symbol.*Konštantný symbol/);
field('Spoločnosť').value='Test firma';field('Konštantný symbol (KS)').value='0308';
writes.length=0;find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));find(els.modal,'Nie').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.equal(writes[0][2].details.company,'Test firma');assert.equal(writes[0][2].details.remind,3);assert.equal(writes[0][2].details.ks,'0308');
vm.runInContext("modal.close();addMenu()",ctx);find(els.modal,'Pridať udalosť').onclick();await Promise.resolve();find(els.modal,'Smeti').onclick();await Promise.resolve();
assert.match(els.modal.text,/Komunálny odpad.*Plasty.*Papier.*Bio.*Sklo.*Kuchynský odpad/);
find(els.modal,'Komunálny odpad').onclick();await Promise.resolve();assert.equal(field('Pripomenúť vopred').value,'1');
field('Splatnosť / termín').value='2026-12-22';field('Ďalší termín').value='2027-01-05';find(els.modal,'+ Pridať ďalší dátum').onclick();await Promise.resolve();
writes.length=0;find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);assert.deepEqual(Array.from(writes[0][2].details.eventDates),['2026-12-22','2027-01-05']);assert.equal(writes[0][2].details.eventAskAfter,true);assert.equal(writes[0][2].details.remind,1);
vm.runInContext("modal.close();addMenu()",ctx);find(els.modal,'Pridať udalosť').onclick();await Promise.resolve();find(els.modal,'Revízie a servis').onclick();await Promise.resolve();find(els.modal,'Komín').onclick();await Promise.resolve();assert.equal(field('Pripomenúť vopred').value,'30');
vm.runInContext("modal.close();addMenu()",ctx);find(els.modal,'Pridať príjem').onclick();await Promise.resolve();assert.match(els.modal.text,/Muž.*Žena.*Prídavky na deti.*13. plat.*14. plat.*Bonusy/);
assert.match(els.modal.text,/Opýtaj sa ma v termíne príjmu na prijatú sumu/);els.modal.close();
// Custom reminders: time field, save in existing details map, reopen and one-time delivery.
vm.runInContext("modal.close();editItem(null)",ctx);
field('Názov').value='Vlastná pripomienka';field('Suma (€)').value='50';field('Splatnosť / termín').value='2099-12-25';
const remindSelect=field('Pripomenúť vopred');assert.equal(remindSelect.value,'3');assert.equal(field('Čas pripomienky').parentNode.parentNode.hidden,true);remindSelect.value='custom';remindSelect.onchange();
assert.equal(field('Čas pripomienky').parentNode.parentNode.hidden,false);assert.equal(field('Čas pripomienky').step,60);
field('Dátum pripomienky').value='2099-12-24';field('Čas pripomienky').value='14:37';writes.length=0;
find(els.modal,'Uložiť').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes.length,1);const reminderRecord=writes[0][2];assert.equal(reminderRecord.details.reminderAt,model.reminderInstant('2099-12-24','14:37'));assert.equal(reminderRecord.details.remind,3);
ctx.reminderItem={...reminderRecord,id:'remind1',docId:'remind1',scope:'private',ownerUid:'eva'};
vm.runInContext("modal.close();editItem(reminderItem)",ctx);assert.equal(field('Pripomenúť vopred').value,'custom');assert.equal(field('Dátum pripomienky').value,'2099-12-24');assert.equal(field('Čas pripomienky').value,'14:37');
field('Pripomenúť vopred').value='7';field('Pripomenúť vopred').onchange();assert.equal(field('Čas pripomienky').parentNode.parentNode.hidden,true);
const reminderStore=new Map();ctx.localStorage={getItem:k=>reminderStore.get(k)||null,setItem:(k,v)=>reminderStore.set(k,v)};
ctx.reminderDueItem={...ctx.reminderItem,details:{...ctx.reminderItem.details,reminderAt:new Date(Date.now()-1000).toISOString()}};
vm.runInContext("modal.close();items=[reminderDueItem];needsShareChoice=()=>false;guide=null;loaded=true;busy=false;refreshing=false;customReminderPrompt()",ctx);
assert.match(els.modal.text,/Pripomienka.*Vlastná pripomienka/);assert.equal(reminderStore.size,1);
vm.runInContext("modal.close();customReminderPrompt()",ctx);assert.equal(els.modal.open,false);
ctx.localStorage={getItem:()=>null};
console.log('PASS: custom reminder editor, minute precision, reopening, stored settings and one-time in-app delivery.');
// Existing private items remain isolated and monthly history contains past zero amounts and supplements.
ctx.incomeAudit={...make('private:incomeAudit','Mzda audit',[]),kind:'income',scope:'private',ownerUid:'eva',docId:'incomeAudit',revision:1,details:{name:'Mzda audit',amount:200,due:'2026-12-20',freq:'monthly'},legacy:{supplements:{'2026-01':[{amount:25,addedAt:'2026-01-22'}]}}};
vm.runInContext("items=[incomeAudit];states={'private:incomeAudit':{}};navigate('items')",ctx);
const monthlyAudit=all(els.root).find(el=>el.className==='incomeMonthHistory');assert.match(monthlyAudit.text,/Január 2026.*25,00.*Základ.*0,00.*doplatky.*25,00/i);assert.match(monthlyAudit.text,/Február 2026.*0,00/i);assert.doesNotMatch(monthlyAudit.text,/2027/);assert.ok(find(monthlyAudit,'+ Doplatok'));
find(monthlyAudit,'+ Doplatok').onclick();await Promise.resolve();assert.match(els.modal.text,/Doplatok k príjmu/);field('Doplatok (€)').value='15';writes.length=0;find(els.modal,'Uložiť doplatok').onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes[0][1],ppath+'/incomeAudit');assert.equal(writes[0][2].details.incomeSupplements['2026-01'].length,2);
vm.runInContext("modal.close();navigate('settings')",ctx);assert.match(els.root.text,/Správa skupín a kategórií.*Notifikácie.*Export a záloha/);
assert.ok(find(els.root,'Otestovať notifikáciu'));assert.ok(find(els.root,'Test o 30 sekúnd (Apple Watch)'));assert.ok(find(els.root,'Exportovať údaje'));
// Import never copies a family backup into private storage.
const restoredAudit=[];ctx.restoredAudit=restoredAudit;ctx.confirm=()=>true;
vm.runInContext("savePrivate=async x=>restoredAudit.push(x)",ctx);
ctx.fileAudit={size:100,text:async()=>JSON.stringify({format:'cash-flow-account-v1',items:[{id:'p',scope:'private',kind:'payment',details:{name:'Súkromný',due:'2026-12-01',amount:1},states:{}},{id:'r',scope:'family',kind:'payment',details:{name:'Rodinný',due:'2026-12-01',amount:2},states:{}}]})};
await vm.runInContext('restoreAccountFile(fileAudit)',ctx);assert.equal(restoredAudit.length,1);assert.equal(restoredAudit[0].id,'p');
console.log('PASS: audit restored templates, optional fields, annual amount, event dates, reminders, monthly income editing, supplements, backups and notification settings.');
const privateContext=vm.createContext({...ctx,location:{search:'?scope=private'},document:ctx.document});
vm.runInContext(module,privateContext);
privateContext.fixture=[make('own','Súkromný výdavok',[])];
vm.runInContext("user={uid:'eva'};me={role:'admin',name:'Eva'};family={name:'Moje súkromné položky'};items=fixture;states={own:{}};loaded=true;render()",privateContext);
assert.deepEqual(scopeGroups(),['private']);assert.match(els.root.text,/Súkromný výdavok/);assert.match(els.root.text,/Len pre teba/);assert.equal(els.privateBack.hidden,false);assert.match(fs.readFileSync(new URL('./family.html',import.meta.url),'utf8'),/id="privateBack"[^>]+>← Späť do rodinného prehľadu/);
vm.runInContext("navigate('items')",privateContext);assert.doesNotMatch(els.root.text,/Prístupy/);
console.log('PASS: member dashboard, nav, drilldown, access restrictions, private back link, sharing button, combined dashboard and write routing, privacy, loading, and live snapshots.');


ctx.earlyFixture=[{...ctx.earlyIncome,id:'salaryEarly',docId:'salaryEarly',scope:'family',readers:['eva'],confirmers:['eva'],editors:[]},{...ctx.earlyIncome,id:'salaryNext',docId:'salaryNext',scope:'private',details:{...ctx.earlyIncome.details,name:'Ďalšia výplata',due:'2027-01-25'},ownerUid:'eva'}];
vm.runInContext("modal.close();promptPaused=true;items=earlyFixture;states={salaryEarly:{},salaryNext:{}};navigate('home')",ctx);
const findRow=(el,label)=>all(el).find(x=>x.className==='summaryRow'&&x.text.includes(label));
assert.ok(find(findRow(els.root,'Skorá výplata'),'Potvrdiť'));assert.ok(find(findRow(els.root,'Ďalšia výplata'),'Potvrdiť'));
vm.runInContext("navigate('items')",ctx);const futureCard=all(els.root).find(x=>x.dataset.searchId==='salaryNext');assert.match(futureCard.text,/25. 01. 2027.*Nepotvrdené.*Potvrdiť/);
const earlyCard=all(els.root).find(x=>x.dataset.searchId==='salaryEarly');assert.ok(find(earlyCard,'Potvrdiť príjem')); // monthly history
vm.runInContext("navigate('income-month','all')",ctx);const pendingSection=all(els.root).find(x=>x.tag==='details'&&x.text.includes('Nepotvrdené príjmy'));assert.ok(find(findRow(pendingSection,'Skorá výplata'),'Potvrdiť'));assert.ok(find(findRow(pendingSection,'Ďalšia výplata'),'Potvrdiť'));
console.log('PASS: confirm early income on home, future months, list, monthly history and financial detail.');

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
 querySelectorAll(){return []}
 showModal(){this.open=true}
 close(){this.open=false}
 get text(){return this.textContent+this.children.map(n=>typeof n==='string'?n:n.text).join(' ')}
}
const els=Object.fromEntries(['root','status','modal','familyNav','familyRefresh','privateBack'].map(id=>[id,new El()]));
const noop=()=>{};const ctx=vm.createContext({...model,URLSearchParams,location:{search:''}, today:()=> '2026-12-20', document:{getElementById:id=>els[id],createElement:tag=>new El(tag),createTextNode:s=>s,addEventListener:noop},window:{addEventListener:noop,scrollTo:noop},initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:noop,setInterval:noop,console,crypto:globalThis.crypto,localStorage:{getItem:()=>null},setTimeout:noop});
const module=fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
vm.runInContext(module,ctx);
const make=(id,name,readers)=>({id,kind:'payment',details:{name,amount:20,due:'2026-12-03',freq:'once'},legacy:{},readers,confirmers:[],editors:[]});
ctx.fixture=[make('visible','Viditeľná platba',['eva']),make('hidden','Skrytá platba',[])];
vm.runInContext("user={uid:'eva'};me={role:'member',name:'Eva'};family={name:'Rodina'};items=fixture;states={visible:{},hidden:{}};loaded=true;render()",ctx);
assert.match(els.root.text,/Finančný prehľad/);assert.match(els.root.text,/Viditeľná platba/);assert.doesNotMatch(els.root.text,/Skrytá platba|Potvrdiť úhradu/);
assert.match(els.familyNav.text,/Prehľad.*Zoznam.*Nastavenia/);assert.match(els.familyNav.text,/Pridať/);
vm.runInContext("navigate('current')",ctx);assert.match(els.root.text,/Späť.*Neuhradené tento mesiac/);
vm.runInContext("navigate('items')",ctx);assert.match(els.root.text,/Viditeľná platba/);assert.doesNotMatch(els.root.text,/Skrytá platba/);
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
// Old personal URLs enter the family dashboard; explicit personal mode remains local.
const init=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
for(const [query,redirect] of [['?from=family',true],['',true],['?mode=personal',false]]){
 let target='';vm.runInNewContext(init,{URL,document:{documentElement:{style:{}}},location:{href:'https://example.test/Cash-flow/index.html'+query,replace:u=>target=u}});
 assert.equal(target.includes('family.html'),redirect);
}
const privateContext=vm.createContext({...ctx,location:{search:'?scope=private'},document:ctx.document});
vm.runInContext(module,privateContext);
privateContext.fixture=[make('own','Súkromný výdavok',[])];
vm.runInContext("user={uid:'eva'};me={role:'admin',name:'Eva'};family={name:'Moje súkromné položky'};items=fixture;states={own:{}};loaded=true;render()",privateContext);
assert.match(els.root.text,/Súkromný výdavok/);assert.match(els.root.text,/Len pre teba/);assert.equal(els.privateBack.hidden,false);assert.match(fs.readFileSync(new URL('./family.html',import.meta.url),'utf8'),/id="privateBack"[^>]+>← Späť do rodinného prehľadu/);
vm.runInContext("navigate('items')",privateContext);assert.doesNotMatch(els.root.text,/Prístupy/);
console.log('PASS: member dashboard, nav, drilldown, access restrictions, private back link, sharing button, loading, live snapshot, and load error.');

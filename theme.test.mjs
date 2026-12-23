import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.style={};this.textContent='';this.checked=false;}
 append(...nodes){this.children.push(...nodes)}
 setAttribute(name,value){this[name]=value}
 addEventListener(name,fn){(this.events??={})[name]=fn}
}
const walk=e=>[e,...e.children.flatMap(walk)];
const store=new Map([['cashflow-test-v1','[{"id":"keep"}]'],['cashflow-income-entries-v1','[{"amount":3800}]']]);
const src=fs.readFileSync(new URL('./theme.js',import.meta.url),'utf8');
function boot(search='',dark=false){
 const html=new El('html'),meta=new El('meta'),events={},radios=[],media={matches:dark,addEventListener(_,fn){this.update=fn}};
 const ctx={document:{documentElement:html,querySelector:()=>meta,querySelectorAll:()=>radios,createElement:t=>new El(t),getElementById:()=>null,addEventListener:(name,fn)=>events[name]=fn},window:{matchMedia:()=>media,addEventListener:(name,fn)=>events[name]=fn},location:{search},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},URLSearchParams};
 vm.runInNewContext(src,ctx);
 const api=ctx.window.CashFlowAppearance;
 return {api,html,meta,media,radios,events,mount:()=>{const el=api.settings();radios.splice(0,radios.length,...walk(el).filter(x=>x.tag==='input'));return el}};
}
let p=boot();p.api.setAccount('daniel');assert.equal(p.html.dataset.cfTheme,'light');
p.mount();const radio=p.radios.find(r=>r.value==='dark');radio.checked=true;radio.events.change();
assert.equal(p.html.dataset.cfTheme,'dark');assert.equal(p.meta.content,'#19191a');
assert.equal(p.radios.filter(r=>r.checked).length,1);
p=boot();p.api.setAccount('daniel');assert.equal(p.html.dataset.cfTheme,'dark');
p.api.setAccount('other');assert.equal(p.html.dataset.cfTheme,'light');
p.api.select('auto');p.media.matches=true;p.media.update();assert.equal(p.html.dataset.cfTheme,'dark');
p.media.matches=false;p.media.update();assert.equal(p.html.dataset.cfTheme,'light');
p.api.setAccount('daniel');assert.equal(p.html.dataset.cfTheme,'dark');
p.api.select('invalid');assert.equal(p.api.choice,'dark');
p=boot('?mode=personal');assert.equal(p.html.dataset.cfTheme,'light');p.api.select('dark');assert.equal(boot('?mode=personal').html.dataset.cfTheme,'dark');
assert.equal(store.get('cashflow-test-v1'),'[{"id":"keep"}]');
assert.equal(store.get('cashflow-income-entries-v1'),'[{"amount":3800}]');
console.log('PASS: theme controls, persistence, independent accounts, automatic OS appearance, local device mode, no changes to payment or income stores.');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,colorScheme:'light',isMobile:true,hasTouch:true,serviceWorkers:'block'});
const source=fs.readFileSync(new URL('./family.mjs',import.meta.url),'utf8');
const errors=[];
const fixture=`
user={uid:'test-user'};me={role:'admin',name:'Daniel'};family={name:'Testovacia rodinka'};fid='test';members=[];loaded=true;promptPaused=true;
const ym=today().slice(0,7);
const fake=(id,kind,name,amount,due,scope='family')=>({id,scope,ownerUid:scope==='private'?'test-user':undefined,kind,details:{name,amount,due,freq:'monthly',category:kind==='payment'?'Bývanie':'Iné'},legacy:{},readers:[],confirmers:[],editors:[]});
items=[fake('salary','income','Dano',3800,ym+'-01'),fake('salary2','income','Anička',300,ym+'-01','private'),fake('bill','payment','Elektrina',85,ym+'-24'),fake('bill2','payment','Poistenie',155,ym+'-25'),fake('mobile','payment','Mobil',45,ym+'-26','private'),fake('mortgage','payment','Hypotéka',1650,ym+'-01'),fake('event','task','Revízia',0,ym+'-27')];
states=Object.fromEntries(items.map(x=>[x.id,{}]));
for(const id of ['salary','salary2','mortgage'])states[id][ym+'-01']={paid:true,paidAt:ym+'-01',amount:items.find(x=>x.id===id).details.amount};
window.CashFlowAppearance.setAccount(user.uid);
say('Pripojené · '+family.name);render();window.testNavigate=navigate;
`;
await context.route('https://www.gstatic.com/firebasejs/**', async route=>{
 const url=route.request().url();
 const line=source.split('\n').find(x=>x.includes(url));
 const names=line?.match(/\{([^}]+)\}/)?.[1]?.split(',')||[];
 await route.fulfill({contentType:'text/javascript',body:names.map(n=>'export const '+n+'=()=>({});').join('\n')});
});
await context.route('http://localhost:9876/**',async route=>{
 const path=new URL(route.request().url()).pathname.slice(1);
 if(!['family.html','index.html','family.mjs','family-model.mjs','theme.css','theme.js','assist.js','wallet.webp'].includes(path))return route.fulfill({status:404,body:''});
 const body=path==='family.mjs'?source+'\n'+fixture:fs.readFileSync(new URL('./'+path,import.meta.url));
 await route.fulfill({body,contentType:path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.webp')?'image/webp':'text/javascript'});
});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('http://localhost:9876/family.html');await page.locator('.compactFinanceGrid').waitFor();
 const summary=await page.locator('.compactFinanceGrid').innerText();
 assert.match(summary,/4\s100,00/);
 await page.screenshot({path:'preview-light.png'});
 await page.getByRole('button',{name:'Nastavenia',exact:true}).click();
 await page.getByRole('radio',{name:/Grafit a meď/}).check();
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 await page.screenshot({path:'preview-settings.png'});
 await page.getByRole('button',{name:'Prehľad',exact:true}).click();
 assert.equal(await page.locator('.compactFinanceGrid').innerText(),summary);
 await page.screenshot({path:'preview-dark.png'});
 await page.reload();await page.locator('.compactFinanceGrid').waitFor();
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 assert.equal(await page.locator('.compactFinanceGrid').innerText(),summary);
 await page.getByRole('button',{name:'Nastavenia',exact:true}).click();
 await page.getByRole('radio',{name:/Automatický/}).check();
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'light');
 await page.emulateMedia({colorScheme:'dark'});
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 await page.evaluate(()=>window.CashFlowAppearance.setAccount('other-user'));
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'light');
 await page.evaluate(()=>window.CashFlowAppearance.setAccount('test-user'));
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 await page.getByRole('button',{name:'Prehľad',exact:true}).click();
 await page.getByRole('button',{name:'Analýzy a história',exact:true}).click();
 assert.equal(await page.locator('.financeTable tbody tr').count(),12);
 await page.screenshot({path:'preview-finance.png'});
 await page.getByRole('button',{name:'← Späť',exact:true}).click();
 await page.getByRole('button',{name:'Pridať',exact:true}).click();
 await page.locator('dialog[open]').waitFor();await page.screenshot({path:'preview-dialog.png'});
 for (const width of [320,390,430]) {
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: theme switching, persistence after reload, OS preference, account isolation, unchanged totals, month table, add dialog, no horizontal page overflow.');
 // Local page has the same choice UI; pre-existing financial stores are not touched by theme switching.
 await page.evaluate(()=>localStorage.setItem('cf-local-guide-v1','1'));await page.goto('http://localhost:9876/index.html?mode=personal');
 await page.locator('#nav-settings').click();
 await page.getByRole('radio',{name:/Grafit a meď/}).check();
 assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 await page.reload();assert.equal(await page.locator('html').getAttribute('data-cf-theme'),'dark');
 console.log('PASS: local appearance choice and persistence.');
} finally { await browser.close(); }

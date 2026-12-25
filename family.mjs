import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';
import {getFirestore,doc,collection,getDocFromServer,getDocsFromServer,query,where,onSnapshot,writeBatch,setDoc,deleteDoc,updateDoc,runTransaction,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js';
import {today,validDate,number,normalizeLegacy,occurrences,permissions,rightsFromRows,familyOverview,overviewScope,retainedItem,annualFinance,paymentBackfillRows,monthDue,incomeSupplementRows,reminderInstant,customReminder,reminderDue} from './family-model.mjs?version=v2026.12.26.01';
const app=initializeApp({apiKey:'AIzaSyDZIJ7wQMIZnn4RvHh-hUrVSOkT4wvxU1k',authDomain:'cash-flow-f98f2.firebaseapp.com',projectId:'cash-flow-f98f2',storageBucket:'cash-flow-f98f2.firebasestorage.app',messagingSenderId:'1064310364541',appId:'1:1064310364541:web:eeb622ccad675af1265414'},'cash-flow-family');
const auth=getAuth(app),db=getFirestore(app),root=document.getElementById('root'),status=document.getElementById('status'),modal=document.getElementById('modal'),nav=document.getElementById('familyNav');
const accessOpen=new Set(),homeOpen=new Set(),listOpen=new Set(),familyKnownIds=new Set(),paymentGroupOpen=new Map(),itemGroupOpen=new Map();
const privateMode=new URLSearchParams(location.search).get('scope')==='private';
document.getElementById('privateBack').hidden=!privateMode;
const scopeLink=(personal,label)=>{const a=t('a',label,'button accountLink');a.href='./family.html?version=v2026.12.26.01'+(personal?'&scope=private':'&join=1');return a};
const REFRESH_VIEW_KEY='cf-family-refresh-view-v1';
let pendingScroll=null,refreshing=false;
let user=null,fid='',family=null,me=null,members=[],items=[],states={},selected=new Set(),stops=[],stateStops={family:[],private:[]},scopeLoaded={family:false,private:false},epoch=0,loaded=false,busy=false,activeSection='home',drillScope='all',prompting=false,promptPaused=false;
const t=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,fn,cls='')=>{const b=t('button',text,cls);b.type='button';b.onclick=()=>{Promise.resolve().then(fn).catch(fail)};return b};
const row=(...nodes)=>{const a=t('div','','row');a.append(...nodes);return a};
const card=(title,...nodes)=>{const a=t('section','','card');if(title)a.append(t('h2',title));a.append(...nodes);return a};
const action=(...nodes)=>{const a=t('div','','actions');a.append(...nodes);return a};
const input=(label,type='text',value='')=>{const a=t('div'),id='f-'+crypto.randomUUID(),l=t('label',label),i=t('input');l.htmlFor=id;i.id=id;i.type=type;i.value=value;a.append(l,i);return {a,i}};
const select=(label,choices,value)=>{const a=t('div'),id='f-'+crypto.randomUUID(),l=t('label',label),i=t('select');l.htmlFor=id;i.id=id;for(const [v,n] of choices){const o=t('option',n);o.value=v;i.append(o)}i.value=value;a.append(l,i);return {a,i}};
const FREQUENCIES=[['once','Jednorazovo'],['weekly','Týždenne'],['monthly','Mesačne'],['quarterly','Štvrťročne'],['halfyear','Polročne'],['yearly','Ročne'],['custom','Vlastné mesiace']];
const frequencyLabel=v=>FREQUENCIES.find(([key])=>key===v)?.[1]||(v?'Neznáme opakovanie':'');
const localLink=()=>{const a=t('a','Osobné údaje na tomto zariadení','button accountLink');a.href='./index.html?mode=personal&version=v2026.12.26.01';return a};
const note=s=>t('p',s,'note'),money=v=>number(v).toLocaleString('sk-SK',{style:'currency',currency:'EUR'}),fmt=d=>validDate(d)?d.split('-').reverse().join('. '):'—';
const isAdmin=()=>privateMode||me?.role==='admin',privateItemsRef=()=>collection(db,'personalCashFlowV1',user.uid,'items'),profile=()=>doc(db,'familyProfileV1',user.uid),base=()=>doc(db,'familyV1',fid),col=n=>collection(base(),n),itemRef=x=>{if(isPrivateItem(x)){if(x.ownerUid&&x.ownerUid!==user.uid)throw Error('Prístup zamietnutý.');return doc(privateItemsRef(),x.docId||x.id)}return doc(col('items'),x.docId||x.id)},memberRef=uid=>doc(col('members'),uid);
const isPrivateItem=x=>privateMode||x.scope==='private';
const badge=x=>{const n=t('span',isPrivateItem(x)?'S':'R','scopeBadge '+(isPrivateItem(x)?'privateBadge':'familyBadge'));n.setAttribute('aria-label',isPrivateItem(x)?'Súkromná položka':'Rodinná položka');return n};
const itemName=(x,tag='b')=>{const n=t(tag,'','itemName');n.append(badge(x),t('span',x.details.name));return n};
function say(message,error=false){status.textContent=message;status.classList.toggle('error',error)}
function fail(e){console.error(e);say('Akciu sa nepodarilo dokončiť. '+(e?.code==='permission-denied'?'Prístup zamietnutý alebo databáza ešte nie je aktivovaná.':e?.message||String(e)),true)}
function clearListeners(){resetAssistance();pendingScroll=null;nav.hidden=true;nav.replaceChildren();for(const f of [...stops,...Object.values(stateStops).flat()])f();stops=[];stateStops={family:[],private:[]};scopeLoaded={family:false,private:false};items=[];states={};members=[];me=null;family=null;loaded=false;selected.clear();accessOpen.clear();homeOpen.clear();listOpen.clear();familyKnownIds.clear();if(modal.open)modal.close();prompting=false}
function showModal(title,...nodes){if(modal.open)return false;modal.replaceChildren(t('h2',title),...nodes);modal.showModal();return true}
modal.addEventListener('cancel',e=>{if(busy||prompting)e.preventDefault()});
modal.addEventListener('close',()=>{if(modal.open)return;prompting=false;delete modal.dataset.purpose;delete modal.dataset.scope;searchView=null;modal.replaceChildren();guideAfterClose()});
async function guarded(fn){if(busy)return;busy=true;try{await fn()}finally{busy=false}}
function loginUI(prefill=''){
 root.replaceChildren();
 const email=input('E-mail','email',prefill),password=input('Heslo','password');
 email.i.autocomplete='email';email.i.required=true;password.i.autocomplete='current-password';password.i.required=true;
 root.append(card('Prihlásenie',note('Prihlás sa vlastným e-mailom alebo si vytvor účet.'),email.a,password.a,
 action(button('Prihlásiť',()=>guarded(async()=>{if(!email.i.reportValidity()||!password.i.reportValidity())return;await signInWithEmailAndPassword(auth,email.i.value.trim().toLowerCase(),password.i.value)}),'primary'),button('Vytvoriť účet',()=>registrationUI(email.i.value))),
 button('Zabudnuté heslo',async()=>{if(!email.i.reportValidity())return;await sendPasswordResetEmail(auth,email.i.value.trim().toLowerCase());say('Ak účet existuje, dostaneš e-mail s obnovou hesla.')}),localLink()));
}
function registrationUI(prefill=''){
 root.replaceChildren();say('Vytvor si nový účet pre Cash Flow.');
 const email=input('E-mail','email',prefill),password=input('Heslo','password'),repeat=input('Zopakuj heslo','password');
 email.i.autocomplete='email';email.i.required=true;
 for(const field of [password.i,repeat.i]){field.autocomplete='new-password';field.required=true;field.minLength=8}
 const create=button('Vytvoriť účet',()=>guarded(async()=>{
  if(!email.i.reportValidity())return;
  if(password.i.value.length<8){say('Heslo musí mať aspoň 8 znakov.',true);password.i.focus();return}
  if(password.i.value!==repeat.i.value){say('Heslá sa nezhodujú. Zadaj rovnaké heslo dvakrát.',true);repeat.i.focus();return}
  create.disabled=true;
  try{const c=await createUserWithEmailAndPassword(auth,email.i.value.trim().toLowerCase(),password.i.value);await sendEmailVerification(c.user);say('Potvrď e-mail cez odkaz, ktorý ti prišiel.')}finally{create.disabled=false}
 }),'primary');
 root.append(card('Vytvoriť účet',email.a,password.a,note('Heslo musí mať aspoň 8 znakov.'),repeat.a,action(button('Späť na prihlásenie',()=>{say('Nie si prihlásený.');loginUI(email.i.value)}),create)));
}
function verifyUI(){root.replaceChildren(card('Overenie e-mailu',note('Pred prístupom k finančným údajom over svoj e-mail.'),t('p',user.email),action(button('Poslať overovací e-mail',()=>sendEmailVerification(user)),button('E-mail som overil',async()=>{await user.reload();await user.getIdToken(true);await session(user)},'primary'),button('Odhlásiť',()=>signOut(auth)))))}
function joinUI(){
 root.replaceChildren();const name=input('Tvoje meno'),familyName=input('Názov rodiny','text','Naša rodina'),invite=input('Pozvánka od administrátora');
 root.append(card('Samostatný účet',scopeLink(true,'Používať moje súkromné položky')),card('Rodinný účet',note('Založ novú rodinu alebo zadaj pozvánku od existujúceho administrátora.'),name.a,familyName.a,button('Založiť rodinu',()=>guarded(async()=>{
  if(!name.i.value.trim()||!familyName.i.value.trim())throw Error('Zadaj meno a názov rodiny.');
  const f=doc(collection(db,'familyV1')),b=writeBatch(db);b.set(f,{name:familyName.i.value.trim().slice(0,80),ownerUid:user.uid,createdAt:serverTimestamp()});b.set(doc(f,'members',user.uid),{name:name.i.value.trim().slice(0,80),email:user.email,role:'admin',inviteId:''});b.set(profile(),{familyId:f.id});await b.commit();markGuidePending();await session(user)
 }),'primary wide'),invite.a,button('Pripojiť sa k rodine',()=>guarded(async()=>{
  const parts=invite.i.value.trim().split(':');if(parts.length!==2||!parts.every(x=>/^[a-zA-Z0-9_-]+$/.test(x))||!name.i.value.trim())throw Error('Zadaj meno a platnú pozvánku.');
  const [f,i]=parts,r=doc(db,'familyV1',f,'invites',i),p=await getDocFromServer(r);if(!p.exists())throw Error('Pozvánka už neplatí.');
  const b=writeBatch(db);b.set(doc(db,'familyV1',f,'members',user.uid),{name:name.i.value.trim().slice(0,80),email:user.email,role:'member',inviteId:i});b.delete(r);b.set(profile(),{familyId:f});await b.commit();markGuidePending();await session(user)
 }),'primary wide'),button('Odhlásiť',()=>signOut(auth)),localLink()))
}
async function session(u){
 window.CashFlowAppearance?.setAccount(u?.uid);
 const token=++epoch;clearListeners();activeSection='home';drillScope='all';promptPaused=false;user=u;fid='';root.replaceChildren();
 if(!u){say('Nie si prihlásený.');loginUI();return}
 if(!u.emailVerified){say('Čaká sa na overenie e-mailu.');verifyUI();return}
 restoreRefreshView(u);
 if(privateMode){
  const existing=await getDocFromServer(profile());if(token!==epoch)return;if(existing.exists()){const membership=await getDocFromServer(doc(db,'familyV1',existing.data().familyId,'members',u.uid));if(token!==epoch)return;if(membership.exists()){location.replace('./family.html?version=v2026.12.26.01&join=1');return}}
  try{localStorage.setItem('cf-private-selected:'+u.uid,'1')}catch{}
  family={name:'Moje súkromné položky'};me={role:'admin',name:u.email};fid='private:'+u.uid;watchItems(privateItemsRef(),token,'private');render();return;
 }
 say('Načítavam rodinný účet…');const p=await getDocFromServer(profile());if(token!==epoch)return;
 if(!p.exists()){let standalone=false;try{standalone=localStorage.getItem('cf-private-selected:'+u.uid)==='1'}catch{}if(standalone&&!new URLSearchParams(location.search).has('join')){location.replace('./family.html?version=v2026.12.26.01&scope=private');return}say('Vyber rodinný účet.');joinUI();return}
 fid=p.data().familyId;const mine=await getDocFromServer(memberRef(u.uid));if(token!==epoch)return;
 if(!mine.exists()){say('Nemáš prístup k tejto rodine.');joinUI();return}
 me=mine.data();const fs=await getDocFromServer(base());if(token!==epoch)return;family=fs.data();
 stops.push(onSnapshot(memberRef(u.uid),{includeMetadataChanges:true},s=>{
  if(token!==epoch||s.metadata.fromCache)return;
  if(!s.exists()){clearListeners();root.replaceChildren();say('Prístup k rodine bol odobratý.',true);joinUI();return}
  if(s.data().role!==me?.role){session(u).catch(fail)}
 },e=>{if(token===epoch){clearListeners();root.replaceChildren();fail(e)}}));
 stops.push(onSnapshot(col('members'),{includeMetadataChanges:true},s=>{if(token!==epoch||s.metadata.fromCache)return;members=s.docs.map(d=>({uid:d.id,...d.data()}));render()},fail));
 const q=isAdmin()?col('items'):query(col('items'),where('readers','array-contains',u.uid));
 watchItems(q,token,'family');watchItems(privateItemsRef(),token,'private');render();
}
function watchItems(q,token,scope='family'){
 const u=user,privateScope=scope==='private';
 const active=()=>token===epoch&&user?.uid===u.uid;
 const resetScope=()=>{
  for(const stop of stateStops[scope])stop();stateStops[scope]=[];
  for(const x of items.filter(x=>x.scope===scope||(!x.scope&&scope==='family')))delete states[x.id];
  items=items.filter(x=>(x.scope||'family')!==scope);
 };
 const readiness=()=>{loaded=scopeLoaded.private&&(privateMode||scopeLoaded.family)};
 stops.push(onSnapshot(q,{includeMetadataChanges:true},s=>{
  if(!active()||s.metadata.fromCache)return;
  resetScope();
  if(!privateScope){familyKnownIds.clear();for(const d of s.docs)familyKnownIds.add(d.id)}
  if(modal.open&&!busy&&modal.dataset.purpose!=='share'&&modal.dataset.scope===scope)modal.close();
  const next=s.docs.map(d=>({...d.data(),id:privateScope?'private:'+d.id:d.id,docId:d.id,scope,ownerUid:privateScope?u.uid:undefined})).filter(x=>retainedItem(x)&&permissions(x,u.uid,isAdmin()).see);
  items=[...items,...next];scopeLoaded[scope]=true;readiness();
  for(const x of next)stateStops[scope].push(onSnapshot(collection(itemRef(x),'states'),{includeMetadataChanges:true},ss=>{
   if(!active()||ss.metadata.fromCache||!items.includes(x))return;
   states[x.id]=Object.fromEntries(ss.docs.map(d=>[d.id,d.data()]));render();autoPrompt();
  },e=>{if(!active()||!items.includes(x))return;delete states[x.id];render();fail(e)}));
  if(loaded)say('Pripojené · '+family.name);render();autoPrompt();
 },e=>{if(active()){resetScope();scopeLoaded[scope]=false;readiness();if(modal.open)modal.close();render();fail(e)}}));
 render();
}
function navigate(section,scope='all'){
 if(modal.open||busy)return;
 pendingScroll=null;activeSection=section;drillScope=scope;render();window.scrollTo(0,0);
 if(section==='home'||section==='items')autoPrompt();
}
// Save only navigation state, never financial values or form fields, across a full reload.
const REFRESH_SECTIONS=['home','items','settings','current','past','finance','history','income-month','paid-month'];
const REFRESH_SCOPES=['all','private','family'];
function rememberRefreshView(token){
 if(!user||!family||!me)return;
 const open=(selector,key,saved)=>{const copy=new Set(saved);for(const d of root.querySelectorAll(selector)){if(d.open)copy.add(d.dataset[key]);else copy.delete(d.dataset[key])}return [...copy]};
 try{sessionStorage.setItem(REFRESH_VIEW_KEY,JSON.stringify({token,uid:user.uid,privateMode,section:activeSection,scope:drillScope,scroll:Math.max(0,window.scrollY||0),home:open('details[data-home-group]','homeGroup',homeOpen),list:open('details[data-list-group]','listGroup',listOpen),access:open('details[data-access-group]','accessGroup',accessOpen),paymentGroups:[...paymentGroupOpen.entries()],itemGroups:[...itemGroupOpen.entries()]}))}catch{}
}
function restoreRefreshView(u){
 try{
  const token=new URLSearchParams(location.search).get('refresh'),saved=JSON.parse(sessionStorage.getItem(REFRESH_VIEW_KEY)||'null');sessionStorage.removeItem(REFRESH_VIEW_KEY);
  if(!saved||!token||saved.token!==token||saved.uid!==u.uid||saved.privateMode!==privateMode||!REFRESH_SECTIONS.includes(saved.section)||!REFRESH_SCOPES.includes(saved.scope))return;
  activeSection=saved.section;drillScope=saved.scope;pendingScroll={y:Number.isFinite(saved.scroll)?Math.max(0,saved.scroll):0,epoch,section:activeSection};
  for(const [target,values] of [[homeOpen,saved.home],[listOpen,saved.list],[accessOpen,saved.access]])if(Array.isArray(values))for(const v of values)if(typeof v==='string')target.add(v);
  for(const [target,values] of [[paymentGroupOpen,saved.paymentGroups],[itemGroupOpen,saved.itemGroups]])if(Array.isArray(values))for(const v of values)if(Array.isArray(v)&&typeof v[0]==='string'&&typeof v[1]==='boolean')target.set(v[0],v[1]);
 }catch{}
}
const refreshNotice=document.getElementById('familyPullNotice'),refreshButton=document.getElementById('familyRefresh');
function pullMessage(message=''){refreshNotice.textContent=message;refreshNotice.hidden=!message}
async function refreshFamily(){
 if(refreshing||busy||modal.open)return;
 refreshing=true;refreshButton.disabled=true;const original=refreshButton.textContent;refreshButton.textContent='↻ Načítavam…';pullMessage('↻ Načítavam…');
 const token=String(Date.now()),url='./family.html?version=v2026.12.26.01&refresh='+token+(privateMode?'&scope=private':'');
 try{
  const response=await fetch(url,{cache:'no-store'});if(!response.ok||!(await response.text()).includes('Cash Flow – Rodinný účet'))throw Error('Aktualizácia sa nepodarila načítať.');
  if(busy||modal.open)throw Error('Najprv dokonči otvorenú úpravu.');
  rememberRefreshView(token);location.replace(url);
 }catch(e){refreshing=false;refreshButton.disabled=false;refreshButton.textContent=original;pullMessage();say('Obnovenie sa nepodarilo. '+(e?.message||'Skontroluj internetové pripojenie.'),true)}
}
// Vertical pull at the top and left-edge swipe-back share a single axis-locked gesture.
let backSwipe=null,pullSwipe=null;
const swipeAllowed=()=>!!user&&!!family&&!busy&&!refreshing&&!modal.open&&['current','past','finance','history','items','settings','income-month','paid-month'].includes(activeSection);
const swipeStillValid=()=>backSwipe&&swipeAllowed()&&backSwipe.section===activeSection&&backSwipe.scope===drillScope&&backSwipe.epoch===epoch;
const pullAllowed=()=>!busy&&!modal.open&&!refreshing&&!document.hidden;
const pullStillValid=()=>pullSwipe&&pullAllowed()&&pullSwipe.section===activeSection&&pullSwipe.scope===drillScope&&pullSwipe.epoch===epoch;
function cancelGesture(){backSwipe=null;pullSwipe=null;if(!refreshing)pullMessage()}
document.addEventListener('touchstart',ev=>{
 cancelGesture();
 if(ev.touches.length!==1||ev.target?.closest?.('input,textarea,select,[contenteditable],dialog,.financeTableScroll'))return;
 const touch=ev.touches[0],start={id:touch.identifier,x:touch.clientX,y:touch.clientY,section:activeSection,scope:drillScope,epoch};
 if(swipeAllowed()&&touch.clientX>=0&&touch.clientX<=56)backSwipe=start;
 if(pullAllowed()&&(window.scrollY||0)<=2)pullSwipe=start;
},{passive:true});
document.addEventListener('touchmove',ev=>{
 if(ev.touches.length!==1){cancelGesture();return}
 const touch=ev.touches[0];
 if(pullStillValid()){
  const dx=touch.clientX-pullSwipe.x,dy=touch.clientY-pullSwipe.y;
  if(touch.identifier!==pullSwipe.id||dy<-12||Math.abs(dx)>Math.max(20,Math.abs(dy)*.8)){pullSwipe=null;pullMessage()}
  else if(dy>12&&Math.abs(dx)<dy*.6){
   backSwipe=null;if(ev.cancelable)ev.preventDefault();
   if(dy>=65)pullMessage('↓ Pusti pre obnovenie');else if(dy>22)pullMessage('↓ Potiahni pre obnovenie');else pullMessage();
   return;
  }
 }else{pullSwipe=null;if(!refreshing)pullMessage()}
 if(!swipeStillValid()){backSwipe=null;return}
 const dx=touch.clientX-backSwipe.x,dy=touch.clientY-backSwipe.y;
 if(touch.identifier!==backSwipe.id||dx<-12||Math.abs(dy)>Math.max(20,Math.abs(dx)*.8)){backSwipe=null;return}
 if(dx>12&&Math.abs(dy)<dx*.6){pullSwipe=null;pullMessage();if(ev.cancelable)ev.preventDefault()}
},{passive:false});
document.addEventListener('touchend',ev=>{
 const p=pullStillValid()?pullSwipe:null,b=swipeStillValid()?backSwipe:null;cancelGesture();
 if(p){const touch=Array.from(ev.changedTouches).find(t=>t.identifier===p.id);if(touch){const dx=touch.clientX-p.x,dy=touch.clientY-p.y;if(dy>=65&&Math.abs(dx)<dy*.6){if(ev.cancelable)ev.preventDefault();refreshFamily();return}}}
 if(!b)return;
 const touch=Array.from(ev.changedTouches).find(t=>t.identifier===b.id);if(!touch)return;
 const dx=touch.clientX-b.x,dy=touch.clientY-b.y;
 if(dx>=75&&Math.abs(dy)<Math.max(38,dx*.45)){if(ev.cancelable)ev.preventDefault();navigate('home')}
},{passive:false});
document.addEventListener('touchcancel',cancelGesture,{passive:true});
function renderNav(admin){
 nav.hidden=false;
 const entries=[['home','⌂','Prehľad'],['items','☷','Zoznam'],...((admin||!privateMode)?[['add','＋','Pridať']]:[]),['settings','⚙','Nastavenia']];
 nav.replaceChildren(...entries.map(([key,icon,label])=>{
  const selected=key===activeSection||(key==='home'&&['current','past','finance','history','income-month','paid-month'].includes(activeSection));
  const b=button('',()=>key==='add'?addMenu():navigate(key),selected?'active':'');
  const mark=t('span',icon,'cfIcon cfIcon-'+key);mark.setAttribute('aria-hidden','true');b.append(mark,document.createTextNode(label));if(selected)b.setAttribute('aria-current','page');return b;
 }));
}
function summaryRow(o){
 const a=t('div','','summaryRow');
 a.append(itemName(o.item),...(o.supplement?[note('Doplatok')]:[]),occurrenceRow(o.item,o,o.supplement?{confirm:false}:permissions(o.item,user.uid,isAdmin())));
 return a;
}
function monthName(key){return new Date(key+'-01T12:00:00').toLocaleDateString('sk-SK',{month:'long',year:'numeric'})}
function paymentSection(title,rows,empty,grouped=false){
 const a=card(title);
 if(!rows.length)a.append(note(empty));
 else if(grouped){
  const groups=new Map();for(const o of rows){const key=o.due.slice(0,7);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)}
  for(const [key,os] of groups){a.append(t('h3',monthName(key),'subsection'));for(const o of os)a.append(summaryRow(o))}
 }else for(const o of rows)a.append(summaryRow(o));
 return a;
}
const scopeTitle={all:'Celkové',private:'Súkromné',family:'Rodinné'};
function reportScopes(data){
 const hasPrivate=data.reportItems.some(isPrivateItem),hasFamily=data.reportItems.some(x=>!isPrivateItem(x));
 return hasPrivate&&hasFamily?['all','private','family']:hasPrivate?['private']:hasFamily?['family']:[privateMode?'private':'all'];
}
function disclosure(title,count,key,group,opened){
 const d=t('details','','card homeDisclosure');d.dataset[group]=key;d.open=opened.has(key);
 const summary=t('summary');summary.append(t('b',title),t('small',String(count)));d.append(summary);return d;
}
function homeSection(key,title,rows,empty){
 const d=disclosure(title,rows.length,key,'homeGroup',homeOpen);
 if(rows.length)for(const o of rows)d.append(summaryRow(o));else d.append(note(empty));
 return d;
}
function compactFinance(data,scopes){
 const mixed=scopes.length>1,primary=scopes[0],grid=t('div','','compactFinanceGrid');
 for(const [label,key,destination,kind] of [['Príjmy tento mesiac','incomeTotal','income-month','income'],['Uhradené výdavky tento mesiac','paidExpenseTotal','paid-month','paid'],['Neuhradené tento mesiac','currentTotal','current','unpaid'],['Neuhradené minulé mesiace','pastTotal','past','overdue']]){
  const tile=t('div','','compactFinanceTile');tile.dataset.financeMetric=key;
  const value=scope=>overviewScope(data,scope,privateMode)[key];
  const total=button('',()=>navigate(destination,primary),'financeTileMain');total.dataset.financeScope=primary;
  const metricValue=t('strong',money(value(primary)),'financeTileValue '+kind);metricValue.dataset.zero=String(value(primary)===0);total.append(t('small',label),metricValue);
  total.setAttribute('aria-label',scopeTitle[primary]+' · '+label+' · '+money(value(primary)));tile.append(total);
  if(mixed){
   const breakdown=t('div','','financeTileBreakdown');
   for(const scope of ['family','private']){
    const split=button('',()=>navigate(destination,scope),'financeTileSplit');split.dataset.financeScope=scope;
    const tag=t('span',scope==='family'?'R':'S','scopeBadge '+(scope==='family'?'familyBadge':'privateBadge'));
    const splitValue=t('span',money(value(scope)),'financeTileSplitValue '+kind);splitValue.dataset.zero=String(value(scope)===0);split.append(tag,splitValue);split.setAttribute('aria-label',scopeTitle[scope]+' · '+label+' · '+money(value(scope)));breakdown.append(split);
   }
   tile.append(breakdown);
  }
  grid.append(tile);
 }
 const section=card('Finančný prehľad',...(!mixed&&primary!=='all'?[note(scopeTitle[primary])]:[]),grid);
 if(mixed){const legend=t('div','','financeTileLegend');for(const scope of ['family','private']){const a=t('span');a.append(t('span',scope==='family'?'R':'S','scopeBadge '+(scope==='family'?'familyBadge':'privateBadge')),t('span',scopeTitle[scope]));legend.append(a)}section.append(legend)}
 section.append(button('Analýzy a história',()=>navigate('finance',primary),'wide'));return section;
}
function homePaymentSection(key,title,rows,empty,grouped=false){
 const inner=paymentSection(title,rows,empty,grouped),d=t('details','','card homeDisclosure');d.open=paymentGroupOpen.get(key)??true;d.append(t('summary',title),...Array.from(inner.children).slice(1));d.addEventListener('toggle',()=>paymentGroupOpen.set(key,d.open));return d;
}
function renderHome(data){
 if(needsShareChoice())root.append(card('Chceš spojiť svoje údaje s rodinou?',note('Rozhodni, ktoré položky zostanú iba tvoje a ktoré zdieľaš.'),button('Vybrať položky',()=>shareChooser(),'primary wide'),button('Neskôr',()=>{try{localStorage.setItem(mergeKey(),today())}catch{}render()})));
 const scopes=reportScopes(data);
 root.append(compactFinance(data,scopes));
 root.append(homePaymentSection('past','Minulé mesiace ('+data.past.length+')',data.past,'Neevidujem žiadne neuhradené platby z minulých mesiacov.',true));
 root.append(homePaymentSection('current','Tento mesiac ('+data.current.length+')',data.current,'Tento mesiac neevidujem žiadne neuhradené platby.'));
 root.append(homeSection('income','Príjmy tento mesiac',data.incomes.filter(o=>!o.item.details.archived),'Tento mesiac neevidujem žiadne príjmy.'));
 root.append(homeSection('task','Udalosti',data.tasks,'Žiadne aktuálne udalosti.'));
 if(data.upcoming.length){
  const area=card('Budúce mesiace');
  for(const [kind,title,empty] of [['income','Príjmy','Žiadne budúce príjmy.'],['payment','Výdavky','Žiadne budúce výdavky.'],['task','Udalosti','Žiadne budúce udalosti.']]){
   const group=homeSection('future-'+kind,title,data.upcoming.filter(o=>o.item.kind===kind),empty);group.className+=' futureDisclosure';area.append(group);
  }root.append(area);
 }
 if(!data.visible.length)root.append(card(privateMode?'Žiadne súkromné položky':'Žiadne položky',note(isAdmin()?'Pridaj položku alebo prenes existujúce osobné údaje v Nastaveniach.':'Zatiaľ nemáš žiadne položky. Pridaj súkromnú alebo počkaj na sprístupnenie rodinných položiek.')));
 else root.append(button('Zobraziť všetky položky ('+data.visible.length+')',()=>navigate('items'),'primary wide'));
 root.append(button('+ Pridať položku',()=>addMenu(),'primary wide'));
}
function renderFinance(data){
 const scopes=reportScopes(data);
 if(!scopes.includes(drillScope))drillScope=scopes[0];
 const f=annualFinance(data,states,drillScope,privateMode),tot=f.totals;
 const diffClass=x=>x>0?'positive':x<0?'negative':'';
 const signed=x=>(x>0?'+':'')+x.toLocaleString('sk-SK',{style:'currency',currency:'EUR'});
 const head=card('Finančný prehľad · '+f.year);
 if(scopes.length>1){
  const filter=t('div','','financeFilter');filter.setAttribute('aria-label','Rozsah prehľadu');
  for(const scope of scopes){const b=button(scopeTitle[scope],()=>navigate('finance',scope),scope===drillScope?'primary':'');b.setAttribute('aria-pressed',String(scope===drillScope));filter.append(b)}
  head.append(filter);
 }else head.append(t('h3',scopeTitle[drillScope]));
 const grid=t('div','','grid annualGrid');
 for(const [label,value,cls] of [['Príjmy',tot.income,'positive'],['Výdavky',tot.expense,'negative'],['Mesačný priemer príjmov',tot.income/12,''],['Mesačný priemer výdavkov',tot.expense/12,''],['Ročné hospodárenie',tot.balance,diffClass(tot.balance)]]){
  const cell=t('div');cell.append(t('small',label),t('strong',label==='Ročné hospodárenie'?signed(value):money(value),cls));grid.append(cell);
 }
 head.append(grid,note('Príjmy sú len potvrdené. Výdavky zahŕňajú uhradené aj neuhradené platby do konca roka. Uhradené: '+money(tot.paidExpense)+' · Neuhradené: '+money(tot.plannedExpense)+'.'));
 if(tot.income>0)head.append(note('Výdavky tvoria '+(tot.expense/tot.income*100).toLocaleString('sk-SK',{maximumFractionDigits:1})+' % ročných príjmov.'));
 root.append(head);
 const monthly=card('Príjmy a výdavky po mesiacoch'),scroll=t('div','','financeTableScroll');scroll.setAttribute('tabindex','0');scroll.setAttribute('aria-label','Mesačná tabuľka – posuň do strany pre všetky stĺpce');
 const table=t('table','','financeTable'),thead=t('thead'),hr=t('tr');
 for(const [label,cls] of [['Mesiac',''],['Príjmy','incomeCell'],['Výdavky','expenseCell'],['Rozdiel','']]){const th=t('th',label,cls);th.setAttribute('scope','col');hr.append(th)}
 thead.append(hr);table.append(thead);const tbody=t('tbody');
 for(const m of f.months){const tr=t('tr'),name=new Date(m.month+'-01T12:00:00').toLocaleDateString('sk-SK',{month:'long'}),th=t('th',name.charAt(0).toUpperCase()+name.slice(1));th.setAttribute('scope','row');tr.append(th,t('td',money(m.income),'incomeCell'),t('td',money(m.expense),'expenseCell'),t('td',signed(m.balance),diffClass(m.balance)));tbody.append(tr)}
 table.append(tbody);scroll.append(table);monthly.append(scroll,note('Potvrdené položky podľa dátumu úhrady, ostatné výdavky podľa splatnosti.'));root.append(monthly);
 const breakdown=card('Rozdelenie ročných výdavkov');
 if(!f.categories.length)breakdown.append(note('Zatiaľ nie sú zaevidované výdavky.'));
 for(const c of f.categories){
  const category=t('div','','financeCategory'),percent=c.percent.toLocaleString('sk-SK',{minimumFractionDigits:1,maximumFractionDigits:1})+' %',line=t('div','','financeCategoryLine');line.append(t('span',displayCategory(c.name)),t('strong',money(c.amount)+' · '+percent));
  const track=t('div','','financeTrack'),bar=t('div');bar.setAttribute('style','width:'+Math.min(100,c.percent)+'%');track.setAttribute('aria-hidden','true');track.append(bar);category.append(line,track);breakdown.append(category);
 }
 root.append(breakdown,button('História úhrad a príjmov',()=>navigate('history',drillScope),'wide'),button('← Späť',()=>navigate('home'),'sectionBack'));
}
// The two confirmed-month drilldowns use exactly the same rows as the home tiles.
function renderConfirmedMonth(data,kind){
 const scoped=overviewScope(data,drillScope,privateMode),income=kind==='income';
 const rows=scoped.history.filter(o=>o.item.kind===kind&&o.reportDate.startsWith(data.month));
 const total=income?scoped.incomeTotal:scoped.paidExpenseTotal;
 const title=income?'Príjmy tento mesiac':'Uhradené výdavky tento mesiac';
 const section=card((drillScope==='all'?'':scopeTitle[drillScope]+' · ')+title,
   note(monthName(data.month)),
   t('strong',money(total),'financeDetailTotal '+(income?'positive':'negative')),
   note(income?'Započítané sú iba príjmy prijaté v tomto mesiaci podľa skutočného dátumu prijatia, ak je známy.':'Započítané sú výdavky uhradené v tomto mesiaci podľa skutočného dátumu úhrady, ak je známy.'));
 if(!rows.length)section.append(note(income?'Tento mesiac neevidujem žiadne potvrdené príjmy.':'Tento mesiac neevidujem žiadne uhradené výdavky.'));
 for(const o of rows){
   const r=t('div','','summaryRow');
   r.dataset.searchId=o.item.id;
   r.append(itemName(o.item),...(o.supplement?[note('Doplatok')]:[]),...(o.item.details.archived?[note('Archivované')]:[]),occurrenceRow(o.item,o,{confirm:false}));
   section.append(r);
 }
 root.append(section);
 if(income){
  const upcoming=[...scoped.incomes.filter(o=>!o.paid&&!o.item.details.archived),...data.upcoming.filter(o=>o.item.kind==='income'&&(drillScope==='all'||(privateMode||isPrivateItem(o.item))===(drillScope==='private')))];
  const pending=upcoming.sort((a,b)=>a.due.localeCompare(b.due));
  if(pending.length){const waiting=t('details','','card');waiting.append(t('summary','Nepotvrdené príjmy ('+pending.length+')'),note('Tieto príjmy ešte nie sú zahrnuté v prijatej sume.'),...pending.map(summaryRow));root.append(waiting)}
 }
 root.append(button('← Späť',()=>navigate('home'),'sectionBack'));
}
function renderHistory(data){
 const rows=overviewScope(data,drillScope,privateMode).history;
 const section=card('Analýzy a história'+(drillScope==='all'?'':' · '+scopeTitle[drillScope]),note('Potvrdené úhrady a príjmy podľa skutočného dátumu, ak je známy; inak podľa splatnosti. Zahrnuté sú aj položky archivované pre prehľady.'));
 if(!rows.length)section.append(note('Zatiaľ neevidujem žiadne potvrdené položky.'));
 const groups=new Map();
 for(const o of rows){const key=o.reportDate.slice(0,7);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)}
 for(const [key,os] of groups){
  const d=t('details','','card');const expense=os.filter(o=>o.item.kind==='payment').reduce((n,o)=>n+o.amount,0),income=os.filter(o=>o.item.kind==='income').reduce((n,o)=>n+o.amount,0);
  d.append(t('summary',monthName(key)),row(t('span','Uhradené výdavky'),t('b',money(expense))),row(t('span','Prijaté príjmy'),t('b',money(income))));
  for(const o of os){const r=t('div','','summaryRow');r.dataset.searchId=o.item.id;r.append(itemName(o.item),...(o.supplement?[note('Doplatok')]:[]),...(o.item.details.archived?[note('Archivované')]:[]),occurrenceRow(o.item,o,{confirm:false}));d.append(r)}
  section.append(d);
 }
 root.append(section,button('← Späť',()=>navigate('home'),'sectionBack'));
}
function render(){
 renderScreen();
 if(familySearchButton)familySearchButton.disabled=!loaded||!user||!me;
 if(familyHelpButton)familyHelpButton.disabled=!loaded||!user||!me;
 if(searchView&&modal.open&&modal.dataset.purpose==='search')searchView.update();
 maybeGuide();
 if(pendingScroll&&family&&me&&loaded&&items.every(x=>Object.hasOwn(states,x.id))){
  const restore=pendingScroll;pendingScroll=null;
  const apply=()=>{if(epoch===restore.epoch&&activeSection===restore.section)window.scrollTo(0,restore.y)};
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(apply);else apply();
 }
}
function renderScreen(){
 if(!family||!me||!user)return;
 for(const d of root.querySelectorAll('details[data-home-group]')){if(d.open)homeOpen.add(d.dataset.homeGroup);else homeOpen.delete(d.dataset.homeGroup)}
 for(const d of root.querySelectorAll('details[data-list-group]')){if(d.open)listOpen.add(d.dataset.listGroup);else listOpen.delete(d.dataset.listGroup)}
 for(const d of root.querySelectorAll('details[data-access-group]')){if(d.open)accessOpen.add(d.dataset.accessGroup);else accessOpen.delete(d.dataset.accessGroup)}
 const uid=user.uid,admin=isAdmin(),head=card(family.name,row(t('span',privateMode?'Len pre teba':me.name+' · '+(admin?'Administrátor':'Člen'))),...(!privateMode?[note('R – rodinné · S – súkromné (iba ty)')]:[]));
 head.className+=' accountSummary';root.replaceChildren(head);renderNav(admin);guideViewBanner();
 if(activeSection==='settings'){renderSettings();return}
 if(!loaded){root.append(card('',note('Čakám na údaje zo servera…')));return}
 const day=today(),month=day.slice(0,7),end=month+'-31',data=familyOverview(items,states,uid,admin,day);
 if(activeSection!=='items'){
  if(!data.ready){root.append(card('',note('Načítavam stavy položiek…')));return}
  if(activeSection==='finance'){renderFinance(data);return}
  if(activeSection==='history'){renderHistory(data);return}
  if(activeSection==='income-month'||activeSection==='paid-month'){renderConfirmedMonth(data,activeSection==='income-month'?'income':'payment');return}
  if(activeSection==='current'||activeSection==='past'){
   root.append(button('← Späť',()=>navigate('home'),'sectionBack'));
   const totals=overviewScope(data,drillScope,privateMode);
   const prefix=drillScope==='all'?'':scopeTitle[drillScope]+' · ';
   const current=activeSection==='current';
   const section=paymentSection(prefix+(current?'Neuhradené tento mesiac':'Neuhradené minulé mesiace'),current?totals.current:totals.past,current?'Tento mesiac neevidujem žiadne neuhradené platby.':'Neevidujem žiadne neuhradené platby z minulých mesiacov.',!current);
   const children=Array.from(section.children);
   section.replaceChildren(children[0],t('strong',money(current?totals.currentTotal:totals.pastTotal),'financeDetailTotal negative'),...children.slice(1));
   root.append(section);return;
  }
  renderHome(data);return;
 }
 if(admin||!privateMode)root.append(button('+ Pridať položku',()=>addMenu(),'primary wide'));
 for(const [kind,title] of [['income','Príjmy'],['payment','Výdavky'],['task','Udalosti']]){
  const list=data.visible.filter(x=>x.kind===kind),area=disclosure(title,list.length,kind,'listGroup',listOpen);if(!list.length)area.append(note('Žiadne položky.'));
  const categoryGroups=new Map();
  for(const x of list){
   const rights=permissions(x,uid,admin),a=t('article','','card'),header=t('div','','itemHeader');
   a.dataset.searchId=x.id;header.append(itemName(x,'h3'));if(kind!=='task'){const amount=t('span',money(x.details.amount),'amount');amount.dataset.moneyKind=kind;header.append(amount)}else header.className+=' itemHeaderSingle';a.append(header);
   a.append(note([x.details.category,kind==='task'&&x.details.eventDates?.length?'Nepravidelné termíny':frequencyLabel(x.details.freq),fmt(x.details.due)].filter(Boolean).join(' · ')));
   if(x.details.notes)a.append(note(x.details.notes));
   if(kind!=='income'){const days=Number(x.details.remind??x.legacy?.remind??(kind==='task'?(x.details.category==='Smeti'?1:30):3));const at=customReminder(x);a.append(note('Pripomenutie: '+(at&&Number.isFinite(Date.parse(at))?new Date(at).toLocaleString('sk-SK',{dateStyle:'medium',timeStyle:'short'}):days+(days===1?' deň':days===3?' dni':' dní')+' vopred')));}
   if(kind==='task'&&x.details.eventDates?.length){const dates=t('details');dates.append(t('summary','Termíny udalosti ('+x.details.eventDates.length+')'),...x.details.eventDates.map(v=>note(fmt(v))));a.append(dates)}
   if(kind==='payment'){const fields=['company','iban','vs','ks'].map((k,i)=>[["Spoločnosť","IBAN","Variabilný symbol","Konštantný symbol"][i],x.details[k]??x.legacy?.[k]]).filter(([,v])=>v);if(fields.length){const d=t('details');d.append(t('summary','Platobné údaje'));for(const [k,v] of fields)d.append(row(t('span',k),t('b',v)));a.append(d)}}
   const os=occurrences(x,end,states[x.id]),known={...(x.legacy?.importedStates||{}),...(states[x.id]||{})};
   const futurePaid=Object.keys(known).filter(d=>d>end&&validDate(d)&&known[d].paid).sort().at(-1);
   const nextIncome=kind==='income'?data.upcoming.find(o=>o.item.id===x.id):null;
   const unpaid=os.filter(o=>!o.paid),paid=[...os.filter(o=>o.paid),...(futurePaid?occurrences(x,futurePaid,states[x.id]).filter(o=>o.due>end&&o.paid):[])].reverse();
   if(states[x.id]===undefined)a.append(note('Načítavam stavy…'));
   else{
    for(const o of unpaid.slice(0,100))a.append(occurrenceRow(x,o,rights));
    if(unpaid.length>100)a.append(note('Ďalšie historické splátky sa zobrazia po potvrdení prvých 100.'));
    if(nextIncome)a.append(occurrenceRow(x,nextIncome,rights));
    if(kind==='income')a.append(incomeHistoryUI(x,rights));
    if(paid.length){const d=t('details');d.append(t('summary','História ('+paid.length+')'));for(const o of paid)d.append(occurrenceRow(x,o,rights));a.append(d)}
   }
   if(rights.edit||admin||isPrivateItem(x))a.append(action(...(rights.edit?[button('Upraviť',()=>editItem(x))]:[]),...(admin||isPrivateItem(x)?[...(!isPrivateItem(x)?[button('Prístupy',()=>editRights([x]))]:[]),button('Vymazať položku',()=>archive(x),'danger')]:[])));
   if(kind==='income')area.append(a);else{const label=displayCategory(x.details.category||guessCategory(x.details.name));let group=categoryGroups.get(label);if(!group){group=t('details','','card');const key=kind+':'+label;group.open=itemGroupOpen.get(key)??false;group.addEventListener('toggle',()=>itemGroupOpen.set(key,group.open));group.append(t('summary',label));categoryGroups.set(label,group);area.append(group)}group.append(a)}
  }root.append(area)
 }
}
function incomeHistoryUI(x,rights){
 const year=today().slice(0,4),dates=occurrences(x,today().slice(0,7)+'-31',states[x.id]),history=t('details','','incomeMonthHistory');
 history.append(t('summary','Mesačné príjmy '+year));
 for(let month=1;month<=Number(today().slice(5,7));month++){
  const key=year+'-'+String(month).padStart(2,'0'),matching=dates.filter(o=>o.due.startsWith(key));
  const scheduled=paymentBackfillRows(x.details,today()).filter(r=>r.month===key&&r.scheduled);
  const due=matching[0]?.due||scheduled[0]?.due||monthDue(key,Number(x.details.due.slice(8,10))||1);
  const actual=matching.length?matching:[{due,amount:0,paid:false}];
  const line=t('div','','occurrence'),paidTotal=actual.filter(o=>o.paid).reduce((n,o)=>n+o.amount,0),supplements=incomeSupplementRows(x,today()).filter(o=>o.due.startsWith(key)).reduce((n,o)=>n+o.amount,0);
  line.append(row(t('b',monthName(key)),t('strong',money(paidTotal+supplements))));if(supplements)line.append(note('Základ '+money(paidTotal)+' + doplatky '+money(supplements)));
  if(rights.confirm){
   for(const o of actual){
    if(!x.details.archived&&!o.paid&&(matching.length||scheduled.length))line.append(button(actual.length>1?'Potvrdiť '+fmt(o.due):'Potvrdiť príjem',()=>confirmUI(x,o,false)));
    else line.append(button(actual.length>1?'Upraviť '+fmt(o.due):'Upraviť',()=>editIncomeReceipt(x,o)));
   }
  }
  if(rights.edit&&(isAdmin()||isPrivateItem(x)))line.append(button('+ Doplatok',()=>addIncomeSupplementUI(x,key)));
  history.append(line);
 }
 history.append(button('Späť',()=>{history.open=false}));return history;
}
function addIncomeSupplementUI(x,key){
 if(modal.open||!permissions(x,user.uid,isAdmin()).edit||(!isAdmin()&&!isPrivateItem(x)))return;
 const amount=input('Doplatok (€)','number','');amount.i.min=.01;amount.i.step='.01';
 modal.dataset.scope=isPrivateItem(x)?'private':'family';
 showModal('Doplatok k príjmu',itemName(x),note(monthName(key)),amount.a,
  action(button('Zrušiť',()=>modal.close(),'danger'),button('Uložiť doplatok',()=>guarded(async()=>{const v=Number(amount.i.value);if(!Number.isFinite(v)||v<=0||key>today().slice(0,7))throw Error('Zadaj platný doplatok.');const old={...(x.legacy?.supplements||{}),...(x.details.incomeSupplements||{})};await updateItem(x,{details:{...x.details,incomeSupplements:{...old,[key]:[...(old[key]||[]),{amount:v,addedAt:today()}]}}});modal.close()}),'primary')));
}
function editIncomeReceipt(x,o){
 if(modal.open||!permissions(x,user.uid,isAdmin()).confirm)return;
 const amount=input('Skutočná suma (€)','number',o.paid?o.amount:0),date=input('Skutočný dátum prijatia','date',o.paidAt|| (o.due<=today()?o.due:today()));date.i.max=today();amount.i.min=0;amount.i.step='.01';
 modal.dataset.scope=isPrivateItem(x)?'private':'family';
 showModal('Upraviť príjem',itemName(x),note(monthName(o.due.slice(0,7))),amount.a,date.a,action(button('Zrušiť',()=>modal.close(),'danger'),button('Uložiť zmeny',()=>guarded(async()=>{const v=String(amount.i.value).trim();if(!v||!Number.isFinite(Number(v))||Number(v)<0||!validDate(date.i.value)||date.i.value>today())throw Error('Zadaj platnú sumu a dátum.');await setState(x,o,true,date.i.value,number(v));modal.close()}),'primary')));
}
function occurrenceRow(x,o,rights){
 const a=t('div','','occurrence'),label=t('div');label.append(t('b',fmt(o.due)),t('div',o.paid?(x.kind==='payment'?'Uhradené':'Potvrdené')+(o.paidAt?' · '+fmt(o.paidAt):'')+(o.actor?' · '+((o.actor===user.uid?'Ty':members.find(m=>m.uid===o.actor)?.name||'Bývalý člen')):''):(x.kind==='payment'?'Neuhradené':'Nepotvrdené'),'note'));
 const amount=t('span',x.kind==='task'?'':money(o.amount),'amount');amount.dataset.moneyKind=x.kind;a.append(row(label,amount));
 if(!x.details.archived&&rights.confirm&&(x.kind==='payment'||x.kind==='income'||o.paid||o.due<=today()))a.append(button(o.paid?(x.kind==='payment'?'Zmeniť na neuhradené':'Zmeniť na nepotvrdené'):x.kind==='payment'?'Potvrdiť úhradu':'Potvrdiť',()=>confirmUI(x,o,false)));
 return a
}
async function setState(x,o,paid,paidAt,amount){
 const personal=isPrivateItem(x),parent=itemRef(x),r=doc(parent,'states',o.due),expected=o.revision||0;
 await runTransaction(db,async tx=>{const p=await tx.get(parent);const s=await tx.get(r),rev=s.exists()?s.data().revision:0;if(!p.exists()||p.data().details.archived)throw Error('Položka už nie je aktívna.');if(rev!==expected)throw Error('Stav už zmenil iný člen. Obnov prehľad.');tx.set(r,{paid,paidAt:paid?paidAt:'',amount:number(amount),actor:user.uid,at:serverTimestamp(),revision:rev+1});if(personal)tx.update(parent,{revision:p.data().revision+1,updatedBy:user.uid,updatedAt:serverTimestamp()})});
}
function confirmUI(x,o,automatic){
 if(modal.open||x.details.archived||!permissions(x,user.uid,isAdmin()).confirm)return;
 const date=input(x.kind==='income'?'Skutočný dátum prijatia':x.kind==='task'?'Dátum splnenia':'Skutočný dátum úhrady','date',o.due<=today()?o.due:today());date.i.max=today();
 const variableIncome=x.kind==='income';
 const amount=input('Skutočná suma (€)','number',o.amount);amount.i.min=0;amount.i.step='.01';
 if(o.paid){
  modal.dataset.scope=isPrivateItem(x)?'private':'family';
  showModal('Zmeniť stav?',itemName(x),note(fmt(o.due)),action(button('Späť',()=>modal.close()),button('Potvrdiť zmenu',()=>guarded(async()=>{await setState(x,o,false,'',o.amount);modal.close()}),'primary')));return
 }
 const body=t('div'),question=t('div'),fields=t('div');
 body.append(itemName(x),note(fmt(o.due)));
 const dateTitle=x.kind==='task'?'Kedy bola udalosť splnená?':x.kind==='income'?'Kedy bol príjem prijatý?':'Kedy bola platba uhradená?';
 const initialTitle=automatic?'Splatná položka':dateTitle;
 const showDate=()=>{question.hidden=true;fields.hidden=false;modal.querySelector('h2').textContent=dateTitle};
 const goBack=()=>{if(!automatic){modal.close();return}fields.hidden=true;question.hidden=false;modal.querySelector('h2').textContent=initialTitle};
 question.hidden=!automatic;fields.hidden=automatic;
 if(automatic)question.append(t('p',x.kind==='task'?'Je udalosť splnená?':x.kind==='income'?'Už príjem prišiel?':'Už je platba uhradená?'),action(button('Áno',showDate,'primary'),button('Nie',()=>{snooze(x,o);modal.close();setTimeout(autoPrompt,200)},'danger')),button('Teraz prejsť na prehľad',()=>{promptPaused=true;modal.close();navigate('home')},'wide'));
 fields.append(date.a,...(variableIncome?[amount.a]:[]),action(button('Späť',goBack),button(x.kind==='income'?'Potvrdiť príjem':x.kind==='task'?'Potvrdiť splnenie':'Potvrdiť úhradu',()=>guarded(async()=>{if(!validDate(date.i.value)||date.i.value>today())throw Error('Vyber platný dátum, najneskôr dnes.');if(variableIncome&&(!String(amount.i.value).trim()||!Number.isFinite(Number(amount.i.value))||Number(amount.i.value)<0))throw Error('Zadaj skutočnú sumu príjmu.');await setState(x,o,true,date.i.value,variableIncome?number(amount.i.value):o.amount);modal.close();setTimeout(autoPrompt,200)}),'primary')));
 body.append(question,fields);prompting=automatic;modal.dataset.scope=isPrivateItem(x)?'private':'family';showModal(initialTitle,body);
}
function snoozeKey(x,o){return 'cf-family-snooze:'+user.uid+':'+(isPrivateItem(x)?'private:'+user.uid:fid)+':'+(x.docId||x.id)+':'+o.due}
function snooze(x,o){try{localStorage.setItem(snoozeKey(x,o),today())}catch{}}
function eventFollowup(x){
 const dates=x.details.eventDates||[];if(x.kind!=='task'||x.details.archived||!dates.length||!(x.details.eventAskAfter??x.legacy?.eventAskAfter)||!permissions(x,user.uid,isAdmin()).edit)return false;
 const last=dates.slice().sort().at(-1);if(last>=today())return false;
 const key=snoozeKey(x,{due:last})+':new-date';let until=x.legacy?.eventSnoozeUntil||'';
 try{until=localStorage.getItem(key)||until}catch{}if(until>today())return false;
 const choice=select('Pripomenúť znova',[['1','O 1 deň'],['3','O 3 dni'],['7','O týždeň'],['30','O mesiac'],['custom','Vlastný dátum']],'7'),date=input('Vlastný dátum','date','');date.a.hidden=true;choice.i.onchange=()=>{date.a.hidden=choice.i.value!=='custom'};
 const later=t('div');later.hidden=true;later.append(choice.a,date.a,button('Uložiť pripomenutie',()=>{let value=date.i.value;if(choice.i.value!=='custom'){const d=new Date(today()+'T12:00:00');d.setDate(d.getDate()+Number(choice.i.value));value=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}if(!validDate(value)||value<=today())throw Error('Vyber budúci dátum.');try{localStorage.setItem(key,value)}catch{}modal.close()},'primary'));
 modal.dataset.scope=isPrivateItem(x)?'private':'family';
 showModal('Nový termín: '+x.details.name,note('Posledný plánovaný termín už uplynul. Poznáš ďalší?'),button('Zadať nový termín',()=>{modal.close();setTimeout(()=>editItem(x),0)},'primary wide'),button('Ešte nepoznám nové termíny',()=>{later.hidden=false},'wide'),later,button('Späť',()=>{promptPaused=true;modal.close()},'wide'));return true;
}
const deliveredReminders=new Set();
function customReminderPrompt(){
 if(guide||needsShareChoice()||!loaded||!user||!me||busy||refreshing||modal.open||document.hidden)return false;
 for(const x of items){
  if(!reminderDue(x)||!permissions(x,user.uid,isAdmin()).see)continue;
  const at=customReminder(x),key='cf-custom-reminder-v1:'+JSON.stringify([user.uid,isPrivateItem(x)?'private':fid,x.docId||x.id,at]);
  if(deliveredReminders.has(key))continue;
  try{if(localStorage.getItem(key)==='1')continue}catch{}
  if(!showModal('Pripomienka',t('b',x.details.name),note('Naplánovaná na '+new Date(at).toLocaleString('sk-SK',{dateStyle:'medium',timeStyle:'short'})),button('Rozumiem',()=>modal.close(),'primary wide')))return false;
  deliveredReminders.add(key);try{localStorage.setItem(key,'1')}catch{}
  // No permission request and no financial details on the lock screen.
  if(typeof Notification!=='undefined'&&Notification.permission==='granted'&&typeof navigator!=='undefined'&&navigator.serviceWorker){
   navigator.serviceWorker.getRegistration('./').then(reg=>reg?.showNotification('Cash Flow – pripomienka',{body:'Máš naplánovanú pripomienku. Otvor Cash Flow.',tag:key,icon:'./icon-180.png'})).catch(()=>{});
  }
  return true;
 }
 return false;
}
function autoPrompt(){
 if(customReminderPrompt())return;
 if(guide||needsShareChoice()||promptPaused||!loaded||!user||!me||busy||refreshing||modal.open||document.hidden||!['home','items'].includes(activeSection))return;
 for(const x of items){if(x.details.archived||(x.kind==='income'&&(x.details.monthlyAsk??x.legacy?.monthlyAsk??(x.details.variable?x.legacy?.askMonthly:undefined))===false)||!['payment','income','task'].includes(x.kind)||states[x.id]===undefined||!permissions(x,user.uid,isAdmin()).confirm)continue;
  const dueRows=occurrences(x,today(),states[x.id]).filter(o=>x.kind==='payment'||o.due.slice(0,7)===today().slice(0,7));
  for(const o of dueRows)if(!o.paid){let skipped=false;try{skipped=localStorage.getItem(snoozeKey(x,o))===today()}catch{}if(!skipped){confirmUI(x,o,true);return}}
 }
 for(const x of items)if(eventFollowup(x))return;
}
function ensureOwnRights(value){if(!isAdmin()){for(const k of ['readers','confirmers','editors'])if(!value[k].includes(user.uid))value[k].push(user.uid)}return value}
function rightsUI(initial={}){
 const area=t('div'),rows=[];area.append(note('Administrátori vidia rodinné položky. Súkromné položky vidí iba ich vlastník. Ostatným členom môžeš vybrať oprávnenia.'));
 area.append(row(t('span','Člen'),t('small','Vidieť / Potvrdiť / Upraviť')));
 for(const m of members.filter(m=>m.role!=='admin'&&m.uid!==user.uid)){
  const a=t('div','','rightsRow'),r={uid:m.uid};a.append(t('span',m.name));
  for(const [k,list,label] of [['see','readers','Vidieť'],['confirm','confirmers','Potvrdiť'],['edit','editors','Upraviť']]){
   const l=t('label'),i=t('input');i.type='checkbox';i.checked=initial[list]?.includes(m.uid)||false;i.setAttribute('aria-label',m.name+' – '+label);l.append(i,t('small',label));a.append(l);r[k]=i;
   i.onchange=()=>{if(k==='see'&&!i.checked){r.confirm.checked=false;r.edit.checked=false}else if(k!=='see'&&i.checked)r.see.checked=true}
  }rows.push(r);area.append(a)
 }
 return {area,value:()=>rightsFromRows(rows.map(r=>({uid:r.uid,see:r.see.checked,confirm:r.confirm.checked,edit:r.edit.checked})))}
}
async function updateItem(x,patch){
 await runTransaction(db,async tx=>{const r=itemRef(x),s=await tx.get(r);if(!s.exists()||s.data().revision!==x.revision)throw Error('Položku už zmenil iný člen. Obnov zoznam.');tx.update(r,{...patch,revision:x.revision+1,updatedBy:user.uid,updatedAt:serverTimestamp()})})
}
function monthPicker(initial=[]){
 const area=t('fieldset','','monthPicker'),grid=t('div','','monthPickerGrid'),checks=[];
 const names=['Január','Február','Marec','Apríl','Máj','Jún','Júl','August','September','Október','November','December'];
 const selected=new Set(Array.isArray(initial)?initial.map(Number):[]);
 const error=t('p','Vyber aspoň jeden mesiac.','error monthPickerError');error.hidden=true;error.setAttribute('role','alert');
 area.append(t('legend','Vyber mesiace platby'));
 for(const [index,name] of names.entries()){
  const label=t('label','','monthChoice'),check=t('input');
  check.type='checkbox';check.value=String(index+1);check.checked=selected.has(index+1);
  check.onchange=()=>{if(checks.some(c=>c.checked))error.hidden=true};
  label.append(check,t('span',name));grid.append(label);checks.push(check);
 }
 area.append(grid,error);
 return {a:area,error,value:()=>checks.filter(c=>c.checked).map(c=>Number(c.value))};
}
function backfillUI(details,save,kind='payment'){
 const income=kind==='income',single=details.freq==='once',original=Array.from(modal.children);
 const candidates=paymentBackfillRows(details,today());
 const amountDefault=number(details.amount).toFixed(2);
 const error=t('p','','error');error.hidden=true;error.setAttribute('role','alert');
 const showError=message=>{error.textContent=message;error.hidden=false};
 const returnToForm=()=>{if(!busy){modal.replaceChildren(...original);modal.scrollTop=0}};
 const title=single?(income?'Bol jednorazový príjem už prijatý?':'Bola jednorazová platba už uhradená?'):(income?'Príjmy od 1. januára':'Platby od 1. januára');
 const question=single?(income?'Chceš zaevidovať tento príjem ako prijatý?':'Chceš zaevidovať túto platbu ako uhradenú?'):(income?'Chceš pridať príjmy od začiatku roka?':'Chceš pridať platby od začiatku roka?');
 const persist=async history=>{try{await save(history);modal.close()}catch(e){console.error(e);showError('Položku sa nepodarilo uložiť. '+(e?.message||String(e)))}};
 const showQuestion=()=>{
  error.hidden=true;
  modal.replaceChildren(t('h2',title),t('p',question),note(single?'Pri možnosti Áno môžeš skontrolovať sumu a dátum.':'Pri možnosti Áno predvyplním mesiace a sumy podľa opakovania. Pri možnosti Nie uložím položku bez doplnenia histórie.'),...(guide?.phase==='form'?[guideNote('Vyber podľa skutočnosti. Uloženie vytvorí iba túto jednu položku.')]:[]),error,
   action(button('Áno',()=>{if(!busy)showTable()},'primary'),button('Nie',()=>guarded(()=>persist({})),'danger')),button('Späť',returnToForm,'wide'));
  modal.scrollTop=0;
 };
 function showTable(){
  const area=t('div'),rows=[];
  const annualValue=t('strong','');const updateEstimate=()=>{if(income)return;const future=paymentBackfillRows(details,today().slice(0,4)+'-12-31').filter(r=>r.scheduled&&r.due>today()&&r.due.slice(0,4)===today().slice(0,4));annualValue.textContent=money(rows.filter(r=>r.include.checked).reduce((sum,r)=>sum+number(r.amount.i.value),0)+future.length*number(details.amount))};
  area.append(note(income?'Skontroluj predvyplnené mesiace a sumy. Neprijaté príjmy odškrtni. Až potvrdením výberu sa označené príjmy započítajú.':'Skontroluj predvyplnené mesiace a sumy. Označ, ktoré z nich sú skutočne uhradené.'));
  if(income&&details.variable)area.append(note('Pri variabilnom príjme môžeš predvyplnenú sumu každého mesiaca upraviť podľa skutočnosti.'));
  if(!candidates.length)area.append(note('Podľa zvoleného dátumu a opakovania nie sú od 1. januára žiadne termíny do dnešného dňa. Ak to nesedí, vráť sa a uprav dátum alebo opakovanie.'));
  const grid=t('div');
  for(const {due,scheduled,month} of candidates){
   const include=t('input');include.type='checkbox';include.checked=scheduled;
   const label=month?monthName(month):fmt(due);
   const includeLabel=t('label','','check');includeLabel.append(include,t('b',label.charAt(0).toUpperCase()+label.slice(1)));
   const paid=t('input');paid.type='checkbox';paid.checked=single&&scheduled;
   const paidLabel=t('label','','check');paidLabel.append(paid,t('span','Uhradené'));
   const paidDate=input(income?'Skutočný dátum prijatia':'Skutočný dátum úhrady','date',due<=today()?due:today());paidDate.i.max=today();
   const amount=input('Suma (€)','number',scheduled?amountDefault:'0.00');amount.i.min=0;amount.i.step='.01';
   const fields=t('div','','backfillPaymentDetails'),entry=t('div','','backfillEntry');
   const refresh=()=>{
    if(income){paid.checked=include.checked;amount.i.disabled=!include.checked;paidDate.a.hidden=!include.checked}
    else{amount.i.disabled=!include.checked;fields.hidden=!include.checked;paidDate.a.hidden=!include.checked||!paid.checked}
   };
   const selectMonth=value=>{if(include.checked!==value){include.checked=value;amount.i.value=value?amountDefault:'0.00';if(!value)paid.checked=false}refresh();updateEstimate()};
   include.onchange=()=>{amount.i.value=include.checked?amountDefault:'0.00';if(!include.checked)paid.checked=false;refresh();updateEstimate()};paid.onchange=refresh;amount.i.oninput=updateEstimate;
   const line=t('div','','incomeBackfillLine'+(income?'':' paymentBackfillLine'));amount.a.className='incomeBackfillAmount';line.append(includeLabel,amount.a);
   if(income)entry.append(line,paidDate.a);
   else{fields.append(paidLabel,paidDate.a);entry.append(line,fields)}
   refresh();grid.append(entry);rows.push({due,scheduled,include,paid,paidDate,amount,refresh,selectMonth});
  }
  const mark=value=>{for(const r of rows){if(income)r.selectMonth(value?(r.scheduled||r.include.checked):false);else{r.paid.checked=value&&r.include.checked;r.refresh()}}};
  if(candidates.length>1)area.append(action(button(income?'Všetky prijaté':'Všetky uhradené',()=>mark(true)),button(income?'Žiadne prijaté':'Všetky neuhradené',()=>mark(false))));
  error.hidden=true;area.append(grid);if(!income){area.append(card('Celkovo ročne',annualValue,note('Vybrané mesiace a plánované platby do konca roka.')));updateEstimate()}area.append(error);
  const finish=()=>guarded(async()=>{
   const history={};
   for(const r of rows.filter(r=>r.include.checked)){
    if(r.due>today()){showError('Budúci termín nemožno zahrnúť do histórie.');return}
    if(!r.amount.i.value.toString().trim()||!Number.isFinite(Number(r.amount.i.value))||Number(r.amount.i.value)<0){showError('Zadaj platnú sumu pri '+fmt(r.due)+'.');return}
    if(r.paid.checked&&(!validDate(r.paidDate.i.value)||r.paidDate.i.value>today())){showError('Vyber platný dátum pri '+fmt(r.due)+'.');return}
    history[r.due]={paid:r.paid.checked,paidAt:r.paid.checked?r.paidDate.i.value:'',amount:number(r.amount.i.value),actor:r.paid.checked?user.uid:''};
   }
   await persist(history);
  });
  modal.replaceChildren(t('h2',single?(income?'Potvrdiť príjem':'Potvrdiť platbu'):title),area,action(button('Späť',()=>{if(!busy)showQuestion()}),...(candidates.length?[button('Potvrdiť výber',finish,'primary')]:[])));
  modal.scrollTop=0;
 }
 showQuestion();
}
const expenseSubcategories={'Bývanie':['Hypotéka','Poistenie úveru','Spotrebný úver na dofinancovanie','Nájomné','Bytová správa','Elektrika','Plyn','Daň z nehnuteľnosti','Poistenie nehnuteľnosti','Poistenie domácnosti','Internet, TV','Daň za psa','Odvoz odpadu','Pridať vlastné'],'Auto a moto':['Leasing','PZP','Kasko','GAP','Garáž / Garážové státie','GPS monitoring','Iné'],'Poistenie':['Investičné životné poistenie','Úrazové poistenie','Cestovné poistenie','Poistenie zodpovednosti za škodu'],'Investície a sporenia':['III. pilier','Investičné konto','Sporiaci účet','Stavebné sporenie'],'Škola':['ZRPŠ','Stravné','Družina'],'Šport':['Posilňovňa','Krúžky','Gymnastika','Futbal','Tenis','Tanečná','Basketbal','Iné'],'Úvery':['Hypotéka','Spotrebný úver','Kreditná karta','Úver na auto','Stavebný úver'],'Telefón':['Mobilný telefón','Paušál','Iné']};
const incomeTypes=['Muž','Žena','Prídavky na deti','Dôchodok starobný','Dôchodok invalidný','Vdovský dôchodok','Sirotský dôchodok','13. plat','14. plat','Bonusy','Iné'];
const eventTypes=['Smeti','Komín','Elektrika','Filtrácia','Klimatizácie','Tepelné čerpadlo','Plyn','Kotol','Domáce zvieratá','Rozbor vody','Iné'];
const expenseTypes=['Bývanie','Auto a moto','Poistenie','Škola','Telefón','Úvery','Investície a sporenia','Šport'];
const wasteTypes=['Komunálny odpad','Plasty','Papier','Bio','Sklo','Kuchynský odpad','Pridať vlastné'];
function addMenu(initialKind=null){
 if(!isAdmin()&&!members.some(m=>m.uid===user.uid))return;
 const choose=(title,choices,onChoose,back)=>{
  const nodes=[t('h2',title),...guideContext(currentGuideStep()?.id,'category'),...choices.map(([value,label])=>button(label,()=>onChoose(value),'wide')),button('← Späť',back,'wide')];
  if(modal.open)modal.replaceChildren(...nodes);else{modal.replaceChildren(...nodes);modal.showModal()}modal.scrollTop=0;
 };
 const chooseKind=kind=>{
  if(kind==='income'){editItem(null,{kind,back:home});return}
  if(kind==='payment'){
   const categories=()=>choose('Vyber kategóriu',expenseTypes.map(v=>[v,v]),cat=>{
    const sub=()=>choose(cat,[...new Set([...(expenseSubcategories[cat]||[]),'Pridať vlastné'])].map(v=>[v,v]),name=>editItem(null,{kind,category:cat,name:['Pridať vlastné','Iné'].includes(name)?'':name,back:sub}),categories);sub();
   },home);categories();return;
  }
  const groups=()=>choose('Vyber skupinu udalostí',[['Smeti','Smeti'],['service','Revízie a servis']],g=>{
   if(g==='Smeti'){const sub=()=>choose('Smeti',wasteTypes.map(v=>[v,v]),name=>editItem(null,{kind,category:'Smeti',name:name==='Pridať vlastné'?'':name,back:sub}),groups);sub()}
   else{const sub=()=>choose('Revízie a servis',eventTypes.filter(v=>v!=='Smeti').map(v=>[v,v]),name=>editItem(null,{kind,category:name==='Iné'?'Revízie a servis':name,name:name==='Iné'?'':name,back:sub}),groups);sub()}
  },home);groups();
 };
 const home=()=>{if(initialKind&&guide?.phase==='form'){showGuideStep();return}choose('Pridať',[['income','Pridať príjem'],['payment','Pridať výdavky'],['task','Pridať udalosť']],chooseKind,()=>modal.close())};
 if(initialKind)chooseKind(initialKind);else home();
}

function editItem(x,preset=null){
 if(!x&&!isAdmin()&&!members.some(m=>m.uid===user.uid))return;
 const d=x?.details||{},legacy=x?.legacy||{},canExtra=!x||isAdmin()||isPrivateItem(x),name=input('Názov','text',d.name||preset?.name||''),amount=input('Suma (€)','number',d.amount??''),due=input('Splatnosť / termín','date',d.due||today()),category=input('Kategória','text',d.category||preset?.category||''),notes=input('Poznámka','text',d.notes||''),freq=select('Opakovanie',FREQUENCIES,d.freq||'once'),kind=select('Typ',[['payment','Výdavok'],['income','Príjem'],['task','Udalosť']],x?.kind||preset?.kind||'payment'),months=monthPicker(d.months);
 const incomeType=select('Typ príjmu',[...(x&&!d.category?[['','Bez kategórie']]:[]),...incomeTypes.map(v=>[v,v])],x?(d.category||''):'Muž');
 if(d.category&&!incomeTypes.includes(d.category)){const o=t('option',d.category);o.value=d.category;incomeType.i.append(o);}
 if(d.category)incomeType.i.value=d.category;
 const variable=t('input');variable.type='checkbox';variable.checked=!!d.variable;const variableLabel=t('label','','check variableIncome');variableLabel.append(variable,t('span','Variabilná výška príjmu'));
 const monthlyAsk=t('input');monthlyAsk.type='checkbox';monthlyAsk.checked=d.monthlyAsk??legacy.monthlyAsk??(d.variable?legacy.askMonthly:undefined)??true;monthlyAsk.disabled=!canExtra;
 const monthlyAskLabel=t('label','','check');monthlyAskLabel.append(monthlyAsk,t('span','Opýtaj sa ma v termíne príjmu na prijatú sumu'));
 const reminderOptions=[...([1,3,7,14,30].map(v=>[String(v),v===1?'1 deň':v===3?'3 dni':v+' dní'])),['custom','Vlastný dátum a čas']];
 const defaultRemind=()=>kind.i.value==='task'?(category.i.value==='Smeti'?1:30):3;
 const savedReminder=d.reminderAt??legacy.reminderAt??'',savedDate=new Date(savedReminder);
 const remind=select('Pripomenúť vopred',reminderOptions,savedReminder?'custom':String(d.remind??legacy.remind??defaultRemind()));remind.i.disabled=!canExtra;
 const reminderDate=input('Dátum pripomienky','date',Number.isFinite(savedDate.getTime())?[savedDate.getFullYear(),String(savedDate.getMonth()+1).padStart(2,'0'),String(savedDate.getDate()).padStart(2,'0')].join('-'):today());
 const reminderTime=input('Čas pripomienky','time',Number.isFinite(savedDate.getTime())?String(savedDate.getHours()).padStart(2,'0')+':'+String(savedDate.getMinutes()).padStart(2,'0'):'09:00');
 reminderTime.i.step=60;reminderDate.i.disabled=reminderTime.i.disabled=!canExtra;
 const reminderFields=t('div');reminderFields.append(reminderDate.a,reminderTime.a,note('Jednorazová pripomienka. Zobrazí sa v otvorenej aplikácii, prípadne pri najbližšom otvorení. Doručenie pri zatvorenej aplikácii zatiaľ nie je zaručené.'));
 const toggleReminder=()=>{reminderFields.hidden=kind.i.value==='income'||remind.i.value!=='custom'};remind.i.onchange=toggleReminder;
 const reminderError=t('p','','error');reminderError.hidden=true;reminderFields.append(reminderError);
 const eventPanel=t('div','','card'),eventList=t('div'),newDate=input('Ďalší termín','date','');let extraDates=[...new Set(d.eventDates||legacy.eventDates||[])].filter(v=>v!==due.i.value&&validDate(v)).sort();
 const askAfter=t('input');askAfter.type='checkbox';askAfter.checked=d.eventAskAfter??legacy.eventAskAfter??true;askAfter.disabled=!canExtra;
 const askAfterLabel=t('label','','check');askAfterLabel.append(askAfter,t('span','Po poslednom termíne sa ma spýtaj na nové termíny'));
 const paintDates=()=>{eventList.replaceChildren(...extraDates.map(v=>row(t('span',fmt(v)),button('Odstrániť',()=>{extraDates=extraDates.filter(k=>k!==v);paintDates()},'danger'))))};
 eventPanel.append(t('b','Nepravidelné termíny udalosti'),eventList,newDate.a,button('+ Pridať ďalší dátum',()=>{if(!validDate(newDate.i.value)||newDate.i.value===due.i.value)return;extraDates=[...new Set([...extraDates,newDate.i.value])].sort();newDate.i.value='';paintDates()}),askAfterLabel);paintDates();
 const extra=t('details','','card');extra.append(t('summary','Podrobné platobné údaje'));
 const extraFields={};for(const [key,label] of [['company','Spoločnosť'],['iban','IBAN'],['vs','Variabilný symbol'],['ks','Konštantný symbol (KS)']]){const field=input(label,'text',d[key]??legacy[key]??'');field.i.disabled=!canExtra;extraFields[key]=field;extra.append(field.a)}extraFields.ks.i.maxLength=4;extraFields.ks.i.inputMode='numeric';
 extra.append(note('Nepovinné. Rodinné platobné údaje vidia členovia s prístupom k položke. Nezadávaj údaje, ktoré nechceš zdieľať.'));
 const group=t('details');group.append(t('summary','Zmeniť skupinu'),category.a);
 const annual=card('Celkovo ročne'),annualValue=t('strong','');annual.append(annualValue,note('Odhad za 12 mesiacov podľa opakovania.'));
 const updateAnnual=()=>{const count=freq.i.value==='custom'?months.value().length:({monthly:12,quarterly:4,halfyear:2,yearly:1,weekly:52,once:1}[freq.i.value]||0);annualValue.textContent=money(number(amount.i.value)*count)};
 amount.i.oninput=updateAnnual;months.a.addEventListener('change',updateAnnual);
 const toggleMonths=()=>{months.a.hidden=freq.i.value!=='custom';if(months.a.hidden)months.error.hidden=true;updateAnnual()};freq.i.onchange=toggleMonths;toggleMonths();
 const toggleKind=()=>{const income=kind.i.value==='income',event=kind.i.value==='task';variableLabel.hidden=!income;incomeType.a.hidden=!income;monthlyAskLabel.hidden=!income;amount.a.hidden=event;group.hidden=income;eventPanel.hidden=!event;extra.hidden=kind.i.value!=='payment';annual.hidden=kind.i.value!=='payment';remind.a.hidden=income;if(!x&&remind.i.value!=='custom')remind.i.value=String(defaultRemind());toggleReminder()};
 kind.i.onchange=toggleKind;toggleKind();category.i.onchange=()=>{if(!x&&remind.i.value!=='custom')remind.i.value=String(defaultRemind());toggleReminder()};
 amount.i.min=0;amount.i.step='.01';kind.i.disabled=!!x||!!preset;kind.a.hidden=!!preset;
 const defaults={readers:members.map(m=>m.uid),confirmers:members.map(m=>m.uid),editors:[]};
 const scopeChoice=!x&&!privateMode?select('Položka patrí do',[['family','R – Rodinná'],['private','S – Súkromná (iba ja)']],'family'):null;
 const rights=scopeChoice?rightsUI(defaults):null,fields=[...(scopeChoice?[scopeChoice.a]:x?[itemName(x)]:[]),kind.a,incomeType.a,name.a,amount.a,variableLabel,monthlyAskLabel,due.a,eventPanel,freq.a,months.a,group,remind.a,reminderFields,extra,notes.a,annual];
 if(x&&!canExtra)fields.push(note('Doplňujúce platobné údaje a nastavenia pripomienok môže pri rodinnej položke upraviť administrátor.'));
 if(rights){const area=t('div');area.append(t('h3','Kto má prístup?'),rights.area);fields.push(area);scopeChoice.i.onchange=()=>{area.hidden=scopeChoice.i.value==='private'}}

 const title=x?'Upraviť položku':preset?.kind==='income'?'Pridať príjem':preset?.kind==='task'?'Pridať udalosť':'Nová položka';
 const formGuideText=()=>assist.guideHint(kind.i.value,'form',guide.mode,freq.i.value,{name:name.i.value,amount:amount.i.value,date:due.i.value,variable:variable.checked,scope:scopeChoice?.i.value,category:category.i.value});
 const guidance=guide?.phase==='form'&&!x&&assist?guideNote(formGuideText()):null;
 if(guidance){const refreshGuide=()=>{if(guide?.phase==='form')guidance.children[1].textContent=formGuideText()};for(const field of [name.i,amount.i,due.i,freq.i,kind.i,variable,incomeType.i,scopeChoice?.i].filter(Boolean)){field.addEventListener('change',refreshGuide);field.addEventListener('input',refreshGuide)}}
 const nodes=[t('h2',title),...(guidance?[guidance]:[]),...fields,action(button('Zrušiť',()=>modal.close(),'danger'),button(x?'Uložiť zmeny':'Uložiť',()=>guarded(async()=>{
  if((!name.i.value.trim()&&(kind.i.value!=='income'||!incomeType.i.value))||!validDate(due.i.value)||!Number.isFinite(Number(amount.i.value))||Number(amount.i.value)<0)throw Error('Vyplň názov, dátum a platnú sumu.');
  const ms=months.value();
  if(freq.i.value==='custom'&&!ms.length&&!(kind.i.value==='task'&&extraDates.length)){months.error.hidden=false;return}
  let reminderPatch={};
  if(canExtra&&kind.i.value!=='income'){
   const custom=remind.i.value==='custom',sameWall=Number.isFinite(savedDate.getTime())&&reminderDate.i.value===[savedDate.getFullYear(),String(savedDate.getMonth()+1).padStart(2,'0'),String(savedDate.getDate()).padStart(2,'0')].join('-')&&reminderTime.i.value===String(savedDate.getHours()).padStart(2,'0')+':'+String(savedDate.getMinutes()).padStart(2,'0');
   const instant=custom?(sameWall?savedReminder:reminderInstant(reminderDate.i.value,reminderTime.i.value)):'';
   if(custom&&(!instant||(instant!==savedReminder&&Date.parse(instant)<Math.floor(Date.now()/60000)*60000))){reminderError.textContent='Vyber platný dátum a čas pripomienky, ktorý ešte neuplynul.';reminderError.hidden=false;return}
   reminderError.hidden=true;reminderPatch={remind:custom?defaultRemind():Number(remind.i.value),reminderAt:instant};
  }
  const details={...d,name:(name.i.value.trim()||incomeType.i.value).slice(0,120),amount:kind.i.value==='task'?(d.amount??0):number(amount.i.value),due:due.i.value,freq:freq.i.value,months:ms,category:kind.i.value==='income'?incomeType.i.value:category.i.value,notes:notes.i.value,...(kind.i.value==='income'?{variable:variable.checked,...(canExtra?{monthlyAsk:monthlyAsk.checked}:{})}:{}),...(kind.i.value==='task'?{eventDates:extraDates.length||freq.i.value==='once'?[...new Set([due.i.value,...extraDates])].sort():[],...(canExtra?{eventAskAfter:askAfter.checked,...reminderPatch}:{})}:{}),...(kind.i.value==='payment'&&canExtra?{...reminderPatch,...Object.fromEntries(Object.entries(extraFields).map(([k,f])=>[k,f.i.value.trim()]))}:{})};
  if(kind.i.value==='task'&&details.eventDates.length){details.due=details.eventDates[0];details.freq='once'}
  if(kind.i.value==='payment'&&canExtra&&details.ks&&!/^\d{4}$/.test(details.ks))throw Error('Konštantný symbol musí mať štyri číslice.');
  if(x){await updateItem(x,{details});modal.close();return}
  const personal=privateMode||scopeChoice?.i.value==='private',itemKind=kind.i.value,access=personal?{readers:[],confirmers:[],editors:[]}:ensureOwnRights(rights.value()),target=doc(personal?privateItemsRef():col('items')),uid=user.uid,sessionEpoch=epoch;
  const save=async history=>{if(epoch!==sessionEpoch||user?.uid!==uid)throw Error('Prihlásenie sa zmenilo.');await setDoc(target,{kind:itemKind,details,legacy:Object.keys(history).length?{importedStates:history}:{},...access,updatedBy:uid,updatedAt:serverTimestamp(),revision:1});guideSaved(itemKind)};
  if((itemKind==='payment'||itemKind==='income')&&paymentBackfillRows(details,today()).length){backfillUI(details,save,itemKind);return}
  await save({});modal.close()
 }),'primary')),...(preset?[button('← Späť',preset.back,'wide')]:[])];
 if(preset&&modal.open){modal.replaceChildren(...nodes);modal.scrollTop=0}else showModal(title,...nodes.slice(1));
}
function editRights(xs){
 if(!isAdmin()||!xs.length||xs.some(isPrivateItem))return;
 const rights=rightsUI(xs.length===1?xs[0]:{});
 showModal(xs.length===1?'Prístup – '+xs[0].details.name:'Prístupy: '+xs.length+' položiek',note(xs.length>1?'Vybrané práva nahradia existujúce nastavenia všetkých označených položiek.':''),rights.area,action(button('Zrušiť',()=>modal.close()),button('Uložiť práva',()=>guarded(async()=>{
  const value=rights.value();for(const x of xs)await updateItem(x,value);selected.clear();modal.close();render();say('Prístupové práva uložené.')
 }),'primary')))
}
function archive(x){
 if(modal.open||x.details.archived||(!isAdmin()&&!isPrivateItem(x)))return;
 const error=t('p','','error');error.hidden=true;error.setAttribute('role','alert');
 const remove=retain=>guarded(async()=>{
  try{
   await updateItem(x,{details:{...x.details,archived:true,archiveHistory:retain,archivedAt:today()}});
   modal.close();say(retain?'Položka bola vyradená. História zostala v analýzach.':'Položka bola vyradená aj z analýz.');
  }catch(e){error.textContent='Položku sa nepodarilo vymazať. '+(e?.message||String(e));error.hidden=false}
 });
 showModal('Vymazať položku?',itemName(x),note('Chceš zachovať údaje o úhradách v prehľadoch a analýzach? Budúce ani neuhradené platby tejto položky sa už nebudú započítavať.'),error,
 button('Áno, archivovať históriu',()=>remove(true),'primary wide'),
 button('Nie, vyradiť aj históriu',()=>remove(false),'danger wide'),
 note('Pri oboch možnostiach zostáva technický záznam v databáze.'),
 button('Zrušiť',()=>{if(!busy)modal.close()},'wide'));
}
function guessCategory(name){if(/Hypoték/i.test(name))return 'Hypotéky';if(/Životn/i.test(name))return 'Životné poistenia';if(/Poistenie auta|PZP|havarijn/i.test(name))return 'PZP a havarijné poistenia';if(/invest/i.test(name))return 'Investície';if(/Elektrina|Plyn|Voda|Nájom|Fond opráv|odpad|domácnosti/i.test(name))return 'Energie a bývanie';if(/Internet|Mobiln/i.test(name))return 'Telekomunikácie';if(/úver|splátk/i.test(name))return 'Úvery a splátky';if(/Revízia|Servis|Výmena|STK/i.test(name))return 'Revízie a údržba';return 'Ostatné'}
function displayCategory(category){return category==='Energie a bývanie'?'Bývanie':category}function countLabel(n){return n+' '+(n===1?'položka':n>=2&&n<=4?'položky':'položiek')}
function accessSections(source){
 const ordered=source.slice().sort((a,b)=>String(a.details.due||'').localeCompare(String(b.details.due||'')));
 return [['income','Príjmy'],['payment','Výdavky'],['task','Udalosti']].map(([kind,title])=>{
  const list=ordered.filter(x=>x.kind===kind),groups=new Map();
  if(kind!=='income')for(const x of list){
   const category=displayCategory(x.details.category||guessCategory(x.details.name));
   if(!groups.has(category))groups.set(category,[]);
   groups.get(category).push(x);
  }
  return {kind,title,list,groups:[...groups]};
 });
}
function accessGroup(title,key,count){
 const d=t('details','','card accessGroup');d.dataset.accessGroup=key;d.open=accessOpen.has(key);
 const summary=t('summary');summary.append(t('b',title),t('small',countLabel(count)));d.append(summary);return d;
}
function accessRow(x){
 const l=t('label','','check'),c=t('input');c.type='checkbox';c.checked=selected.has(x.id);
 c.onchange=()=>{if(c.checked)selected.add(x.id);else selected.delete(x.id)};
 l.append(c,t('span',x.details.name+(x.details.archived?' (archivované)':'')));
 const r=t('div','','accessRow');r.append(l,button('Prístupy',()=>editRights([x])));return r;
}
function renderAccessGroups(b){
 for(const section of accessSections(items.filter(x=>!isPrivateItem(x)))){
  const d=accessGroup(section.title,section.kind,section.list.length);
  if(!section.list.length)d.append(note('Žiadne položky.'));
  else if(section.kind==='income')for(const x of section.list)d.append(accessRow(x));
  else for(const [category,list] of section.groups){
   const g=accessGroup(category,JSON.stringify([section.kind,category]),list.length);
   for(const x of list)g.append(accessRow(x));d.append(g);
  }
  b.append(d);
 }
}
function groupManagement(){
 const area=card('Správa skupín a kategórií',note('Presun nemení sumu, termíny, úhrady ani rodinné oprávnenia.'));
 area.append(button('Spravovať skupiny →',()=>{
  const eligible=items.filter(x=>x.kind==='payment'&&!x.details.archived&&permissions(x,user.uid,isAdmin()).edit),checks=[];
  const names=[...new Set([...expenseTypes,...eligible.map(x=>displayCategory(x.details.category||guessCategory(x.details.name)))])].sort((a,b)=>a.localeCompare(b,'sk'));
  const dest=select('Presunúť do skupiny',names.map(n=>[n,n]),names[0]||'Bývanie'),custom=input('Alebo nová skupina'),list=t('div');
  for(const x of eligible){const check=t('input');check.type='checkbox';const label=t('label','','check');label.append(check,itemName(x));checks.push({x,check});list.append(label)}
  showModal('Presun výdavkov',note('Označ výdavky, ktoré chceš presunúť.'),action(button('Označiť všetky',()=>checks.forEach(c=>c.check.checked=true)),button('Zrušiť výber',()=>checks.forEach(c=>c.check.checked=false))),list,dest.a,custom.a,
   action(button('Zrušiť',()=>modal.close(),'danger'),button('Potvrdiť presun',()=>guarded(async()=>{const target=custom.i.value.trim()||dest.i.value,chosen=checks.filter(c=>c.check.checked);if(!chosen.length||!target)throw Error('Označ položky a vyber skupinu.');if(chosen.length>100)throw Error('Presuň najviac 100 položiek naraz.');await runTransaction(db,async tx=>{const loaded=[];for(const {x} of chosen){const ref=itemRef(x),snap=await tx.get(ref);if(!snap.exists()||snap.data().revision!==x.revision||snap.data().details.archived)throw Error('Položky sa zmenili. Obnov výber.');loaded.push({ref,x})}for(const {ref,x} of loaded)tx.update(ref,{details:{...x.details,category:target},revision:x.revision+1,updatedBy:user.uid,updatedAt:serverTimestamp()})});modal.close();say('Presunuté: '+countLabel(chosen.length)+'.')}),'primary')));
 },'wide'));return area;
}
async function exportAccount(){
 if(!loaded||items.some(x=>!Object.hasOwn(states,x.id)))throw Error('Počkaj, kým sa načítajú všetky položky a história.');
 const visible=items.filter(x=>permissions(x,user.uid,isAdmin()).see).map(x=>({id:x.docId||x.id,scope:isPrivateItem(x)?'private':'family',kind:x.kind,details:x.details,legacy:x.legacy||{},states:Object.fromEntries(Object.entries(states[x.id]||{}).map(([k,v])=>[k,{paid:v.paid,paidAt:v.paidAt||'',amount:number(v.amount),actor:v.actor||''}]))}));
 const blob=new Blob([JSON.stringify({format:'cash-flow-account-v1',exportedAt:today(),items:visible},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=t('a');a.href=url;a.download='cash-flow-zaloha-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function restoreAccountFile(file){
 if(!file)return;if(file.size>20*1024*1024)throw Error('Záloha je príliš veľká.');
 const data=JSON.parse(await file.text()),rows=[];
 if(data?.format==='cash-flow-account-v1'&&Array.isArray(data.items)){
  if(data.items.length>5000)throw Error('Záloha má príliš veľa položiek.');
  for(const x of data.items){
   if(x.scope!=='private')continue; // shared entries must never be copied into private storage by surprise
   if(!['payment','income','task'].includes(x.kind)||!x.details||typeof x.details.name!=='string'||!x.details.name.trim()||x.details.name.length>120||!validDate(x.details.due)||typeof x.id!=='string'||!/^[-A-Za-z0-9_:]+$/.test(x.id)||!x.id.replace(/^private:/,''))throw Error('Neplatná súkromná položka v zálohe.');
   const importedStates={...(x.legacy?.importedStates||{})};for(const [k,v] of Object.entries(x.states||{}))if(validDate(k)&&v&&typeof v.paid==='boolean')importedStates[k]={paid:v.paid,paidAt:validDate(v.paidAt)?v.paidAt:'',amount:number(v.amount),actor:''};
   rows.push({id:x.id.replace(/^private:/,''),kind:x.kind,details:x.details,legacy:{...(x.legacy||{}),importedStates}});
  }
 }else{
  const old=Array.isArray(data)?data:null;if(!old||old.length>5000||old.some(x=>!x||typeof x.name!=='string'||!validDate(x.due)||typeof x.id!=='string'))throw Error('Neplatný súbor Cash Flow.');
  for(const x of old){const kind=x.type==='task'?'task':x.type==='income'?'income':'payment';rows.push({id:'legacy-'+await hashId(kind+':'+x.id),...normalizeLegacy(x,kind)})}
 }
 if(!rows.length){say('Záloha neobsahuje súkromné položky na obnovenie.');return}
 if(!confirm('Obnoviť '+countLabel(rows.length)+' iba do tvojho súkromného účtu? Existujúce položky sa neprepíšu ani nevymažú.'))return;
 for(const x of rows)await savePrivate(x);say('Obnovenie dokončené. Existujúce položky sa nezmenili.');
}
function backupSettings(){
 const file=input('Obnoviť z exportu (do súkromného účtu)','file','');file.i.accept='application/json,.json';file.i.onchange=()=>{const f=file.i.files?.[0];file.i.value='';if(f)guarded(()=>restoreAccountFile(f)).catch(fail)};
 return card('Export a záloha',note('Export obsahuje položky a históriu, ku ktorým máš prístup. Súbor si ulož bezpečne. Import obnoví iba súkromné záznamy, bez prepisovania existujúcich.'),button('Exportovať údaje',()=>guarded(exportAccount),'wide'),file.a);
}
const cashFlowVapidKey="BEk0FAgr85WgBhauWhoA7kH-GFdTxriFxX24CZOVc7AwYtatfwXwLPGJa26yCP2eD6ncvPLyHC-QScjjE-pX7VE";
let pushListener=false,delayedNotificationPending=false;
async function notificationRegistration(){
 if(!window.isSecureContext||!('serviceWorker' in navigator)||!('Notification' in window))throw Error('Notifikácie nie sú dostupné. Otvor Cash Flow z ikony na ploche iPhonu.');
 const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
 if(permission!=='granted')throw Error('Najprv povoľ hlásenia v nastaveniach zariadenia.');
 await navigator.serviceWorker.register('./sw.js');return navigator.serviceWorker.ready;
}
function notificationSettings(){
 const status=t('p','Zatiaľ bez testu.','note'),diagnostic=t('pre','','note');diagnostic.setAttribute('style','white-space:pre-wrap;overflow-wrap:anywhere');status.setAttribute('role','status');
 const run=fn=>async()=>{try{await fn()}catch(e){status.textContent=e.message||String(e)}};
 const test=run(async()=>{const reg=await notificationRegistration();await reg.showNotification('Cash Flow – test upozornenia',{body:'Testovacia notifikácia z Cash Flow.',icon:'./icon-180.png',tag:'cashflow-notification-test'});status.textContent='Testovacia notifikácia odoslaná systému.'});
 const delayed=run(async()=>{if(delayedNotificationPending){status.textContent='Test už je naplánovaný.';return}const reg=await notificationRegistration();delayedNotificationPending=true;status.textContent='Test naplánovaný o 30 sekúnd. iOS môže pri zamknutí časovač pozastaviť.';setTimeout(async()=>{try{await reg.showNotification('Cash Flow – test Apple Watch',{body:'Oneskorené testovacie upozornenie.',icon:'./icon-180.png'});status.textContent='Test odoslaný, skontroluj hodinky.'}catch(e){status.textContent=e.message}finally{delayedNotificationPending=false}},30000)});
 const register=run(async()=>{const reg=await notificationRegistration();const {getMessaging,getToken,isSupported,onMessage}=await import('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging.js');if(!await isSupported())throw Error('Firebase Messaging nie je podporovaný.');const messaging=getMessaging(app);const token=await getToken(messaging,{vapidKey:cashFlowVapidKey,serviceWorkerRegistration:reg});if(!token)throw Error('Firebase nevrátil registračný token.');localStorage.setItem('cashflow-fcm-token-v1',token);if(!pushListener){onMessage(messaging,async payload=>{try{await reg.showNotification(payload.notification?.title||payload.data?.title||'Cash Flow',{body:payload.notification?.body||payload.data?.body||'Nové upozornenie',icon:'./icon-180.png'})}catch{}});pushListener=true}status.textContent='Zariadenie registrované. Serverové plánovanie upozornení ešte nie je aktivované.'});
 const diagnose=run(async()=>{const lines=['HTTPS: '+(window.isSecureContext?'áno':'nie'),'Povolenie hlásení: '+('Notification' in window?Notification.permission:'nepodporované'),'FCM token uložený: '+(localStorage.getItem('cashflow-fcm-token-v1')?'áno':'nie')];if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration('./');lines.push('Service Worker: '+(reg?.active?.state||'neaktívny'));const sub=await reg?.pushManager?.getSubscription();lines.push('Push predplatné: '+(sub?'aktívne':'chýba'));if(sub?.options?.applicationServerKey){const b64=cashFlowVapidKey.replace(/-/g,'+').replace(/_/g,'/'),expected=atob(b64.padEnd(Math.ceil(b64.length/4)*4,'=')),actual=new Uint8Array(sub.options.applicationServerKey);lines.push('VAPID kľúč: '+(actual.length===expected.length&&actual.every((v,i)=>v===expected.charCodeAt(i))?'zhoduje sa':'nezhoduje sa'))}}try{const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('cashflow-push-diagnostics-v1',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('events'))req.result.createObjectStore('events',{keyPath:'id',autoIncrement:true})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)}),records=await new Promise((resolve,reject)=>{const req=db.transaction('events','readonly').objectStore('events').getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});db.close();const events=records.filter(r=>r.kind==='push doručený do SW');lines.push('Doručené push udalosti: '+events.length);if(events.length)lines.push('Posledná: '+new Date(events.at(-1).at).toLocaleString('sk-SK'))}catch{}diagnostic.textContent=lines.join('\n')});
 const copy=run(async()=>{const token=localStorage.getItem('cashflow-fcm-token-v1');if(!token)throw Error('Najprv pripoj zariadenie.');await navigator.clipboard.writeText(token);status.textContent='Token skopírovaný. Nezverejňuj ho.'});
 return card('Notifikácie – test',button('Otestovať notifikáciu',test,'primary wide'),button('Pripojiť iPhone k Firebase Push',register,'wide'),button('Skontrolovať push spojenie',diagnose,'wide'),diagnostic,button('Skopírovať FCM token na test',copy,'wide'),button('Test o 30 sekúnd (Apple Watch)',delayed,'wide'),status,note('Oneskorený test nemusí fungovať pri zamknutom iPhone. Na spoľahlivé doručenie pri zatvorenej aplikácii treba ešte serverové plánovanie.'));
}
function renderSettings(){
 const appearance=window.CashFlowAppearance?.settings();if(appearance)root.append(appearance);
 const local=localLink();
 if(privateMode){root.append(card('Súkromný účet',note('Tieto údaje vidíš iba ty na svojich prihlásených zariadeniach.'),button('Preniesť lokálne položky',()=>guarded(importPrivateLocal),'primary wide'),scopeLink(false,'Spojiť sa s rodinou / rodinný prehľad'),button('Odhlásiť',()=>signOut(auth)),local),groupManagement(),notificationSettings(),backupSettings());return}

 root.append(card('Účet',note('Rodinné aj tvoje súkromné položky nájdeš spolu v Prehľade a Zozname. Súkromné položky vidíš iba ty.'),button('Odhlásiť',()=>signOut(auth)),local));
 const admin=isAdmin();const a=card('Členovia rodiny');
 for(const m of members){const r=t('div','','memberRow');r.append(row(t('b',m.name),t('span',m.role==='admin'?'Administrátor':'Člen','pill')),note(m.email));if(admin&&m.uid!==user.uid&&m.uid!==family.ownerUid)r.append(action(button(m.role==='admin'?'Odobrať práva administrátora':'Urobiť administrátora',()=>guarded(()=>updateDoc(memberRef(m.uid),{role:m.role==='admin'?'member':'admin'}))),button('Odobrať prístup',()=>guarded(async()=>{if(confirm('Odobrať prístup člena '+m.name+'?'))await deleteDoc(memberRef(m.uid))}),'danger')));a.append(r)}
 if(admin){const email=input('E-mail pozývaného člena','email');a.append(email.a,button('Vytvoriť pozvánku',()=>guarded(async()=>{
  if(!email.i.value.includes('@'))throw Error('Zadaj e-mail člena.');
  const id=crypto.randomUUID();await setDoc(doc(col('invites'),id),{email:email.i.value.trim().toLowerCase(),expiresAt:Timestamp.fromMillis(Date.now()+7*86400000)});
  const code=fid+':'+id,box=input('Pozvánka platná 7 dní','text',code);box.i.readOnly=true;
  showModal('Pozvánka vytvorená',note('Pošli kód členovi rodiny. Musí sa prihlásiť overeným pozvaným e-mailom.'),box.a,action(button('Skopírovať',()=>navigator.clipboard.writeText(code),'primary'),button('Hotovo',()=>modal.close())))
 }),'primary wide'))}
 root.append(a,groupManagement(),notificationSettings(),backupSettings());
 root.append(card('Zdieľanie vlastných položiek',note('Vyber položky zo svojho súkromného účtu alebo pôvodného telefónu. Nič sa nezdieľa automaticky.'),button('Vybrať položky na zdieľanie',()=>shareChooser(),'primary wide'),button('Preniesť lokálne položky iba súkromne',()=>guarded(importPrivateLocal),'wide')));
 if(admin){
  const b=card('Správa prístupových práv',note('Označ položky a naraz nastav prístup vybraným členom.'));
  renderAccessGroups(b);
  b.append(button('Upraviť označené položky',()=>editRights(items.filter(x=>!isPrivateItem(x)&&selected.has(x.id))),'primary wide'));root.append(b);
  root.append(card('Prenos osobných údajov',note('Prenesie položky z tohto telefónu do rodiny. Pôvodné lokálne údaje sa nevymažú. Na začiatku ich uvidia iba administrátori.'),button('Vybrať údaje na prenos',()=>shareChooser(),'primary wide')))
 }
}
function localSource(){
 const read=k=>{const s=JSON.parse(localStorage.getItem(k)||'[]');if(!Array.isArray(s))throw Error('Neplatné lokálne údaje.');return s};
 return [...read('cashflow-test-v1').map(r=>[r,r.type==='task'?'task':'payment']),...read('cashflow-income-entries-v1').map(r=>[r,'income'])];
}
async function hashId(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
async function localRows(){
 const result=[];for(const [i,[raw,kind]] of localSource().entries()){
  const identity=kind+':'+(raw.id||raw.name+':'+raw.due+':'+i);
  result.push({id:'legacy-'+await hashId(identity),...normalizeLegacy(raw,kind)});
 }return result;
}
async function savePrivate(row){
 const r=doc(privateItemsRef(),row.id);
 await runTransaction(db,async tx=>{const old=await tx.get(r);if(old.exists())return;tx.set(r,{kind:row.kind,details:row.details,legacy:row.legacy,readers:[],confirmers:[],editors:[],revision:1,updatedBy:user.uid,updatedAt:serverTimestamp()})});
 return r;
}
async function importPrivateLocal(){
 const source=await localRows();if(!source.length){say('Žiadne lokálne údaje na prenos.');return}
 if(!confirm('Uložiť '+source.length+' lokálnych položiek do tvojho súkromného účtu? Záloha na telefóne zostane.'))return;
 for(const x of source)await savePrivate(x);say('Súkromné položky sú uložené. Existujúce sa neprepisujú.');
}
function mergeKey(){return 'cf-share-choice:'+user.uid+':'+fid+':'+members.map(m=>m.uid).sort().join(',')}
function needsShareChoice(){try{return !privateMode&&members.length>0&&!['done',today()].includes(localStorage.getItem(mergeKey()))}catch{return false}}
function markShareChoice(){try{localStorage.setItem(mergeKey(),'done')}catch{}}
async function movePrivateToFamily(row,rights){
 const source=doc(privateItemsRef(),row.id),target=doc(col('items'),'shared-'+await hashId(user.uid+':'+row.id));
 const original=await getDocFromServer(source);if(!original.exists()||original.data().details.archived)return;
 const existing=original.data();const ss=await getDocsFromServer(collection(source,'states'));
 const importedStates=Object.fromEntries(ss.docs.map(d=>{const x=d.data();return [d.id,{paid:x.paid,paidAt:x.paidAt,amount:x.amount,actor:x.actor}]}));
 await runTransaction(db,async tx=>{
  const fresh=await tx.get(source);if(!fresh.exists()||fresh.data().revision!==existing.revision||fresh.data().details.archived)throw Error('Položka sa medzitým zmenila, obnov výber.');
  tx.set(target,{kind:existing.kind,details:existing.details,legacy:{...existing.legacy,importedStates:{...(existing.legacy.importedStates||{}),...importedStates}},...ensureOwnRights(rights),revision:1,updatedBy:user.uid,updatedAt:serverTimestamp()});
  tx.update(source,{details:{...existing.details,archived:true},revision:existing.revision+1,updatedBy:user.uid,updatedAt:serverTimestamp()});
 });
}
async function shareChooser(){
 if(privateMode||!family||!user){say('Najprv sa pripoj k rodine.',true);return}
 if(busy){say('Počkaj, kým sa dokončí prebiehajúca akcia.',true);return}
 if(modal.open)return;
 const token=epoch,content=t('div');
 const isCurrent=()=>token===epoch&&modal.open&&modal.dataset.purpose==='share'&&content.parentNode===modal;
 content.append(note('Načítavam tvoje položky…'),button('Späť',()=>modal.close()));
 if(!showModal('Ktoré položky chceš zdieľať?',content))return;
 modal.dataset.purpose='share';
 try{
 if(!members.length)throw Error('Zoznam členov rodiny sa ešte načítava. Skús znova.');
 const p=await getDocsFromServer(privateItemsRef()),allPrivate=p.docs.map(d=>({id:d.id,...d.data()})),seen=new Set(allPrivate.map(x=>x.id));
 const local=await localRows();
 if(!isCurrent())return;
 // Existing legacy sharing is preserved and is never silently duplicated.
 const familyLegacy=new Set([...familyKnownIds,...items.filter(x=>!isPrivateItem(x)).map(x=>x.id)]);
 const source=[...allPrivate.filter(x=>!x.details.archived&&!familyLegacy.has(x.id)),...local.filter(x=>!seen.has(x.id)&&!familyLegacy.has(x.id))];
 const area=t('div'),choices=[];
 area.append(note('Nezaškrtnuté položky zostanú súkromné. Zaškrtnuté sa presunú do rodiny so zvolenými prístupmi. Pôvodná lokálna záloha sa nevymaže.'));
 area.append(button('Vybrať všetky na zdieľanie',()=>choices.forEach(c=>c.check.checked=true)),button('Všetky ponechať súkromné',()=>choices.forEach(c=>c.check.checked=false)));
 for(const x of source){
  const check=t('input');check.type='checkbox';const label=t('label','','check');label.append(check,t('span',x.details.name+' · '+(x.kind==='task'?'Udalosť':money(x.details.amount))));
  const d=t('details');d.append(t('summary','Kto môže vidieť a potvrdiť?'));
  const r=rightsUI({readers:members.map(m=>m.uid),confirmers:members.map(m=>m.uid),editors:[]});d.append(r.area);
  area.append(card('',label,d));choices.push({x,check,r});
 }
 if(allPrivate.some(x=>!x.details.archived&&familyLegacy.has(x.id)))area.append(note('Položky, ktoré už existujú v rodine, sa neprenášajú druhýkrát. Súkromnú kópiu nemeníme.'));
 if(!source.length)area.append(note('Nemáš ďalšie súkromné alebo lokálne položky na výber.'));
 content.replaceChildren(area,action(button('Späť',()=>modal.close()),button('Potvrdiť výber',()=>guarded(async()=>{
  if(!isCurrent())return;
  const sharing=choices.filter(c=>c.check.checked).length;
  if(sharing&&!confirm('Sprístupniť '+sharing+' položiek rodine podľa vybraných prístupov? Rodinní administrátori ich tiež uvidia.'))return;
  try{
   for(const c of choices){if(!isCurrent())return;await savePrivate(c.x);if(!isCurrent())return;if(c.check.checked)await movePrivateToFamily(c.x,c.r.value())}
   if(!isCurrent())return;
   markShareChoice();modal.close();render();say('Výber uložený. Nezdieľané položky zostali v súkromnom účte.');
  }catch(e){if(!isCurrent())return;console.error(e);content.replaceChildren(t('p','Výber sa nepodarilo dokončiť. Niektoré položky už mohli byť uložené. '+(e?.message||String(e)),'error'),action(button('Späť',()=>modal.close()),button('Obnoviť výber',()=>{modal.close();setTimeout(shareChooser,0)},'primary')))}
 }),'primary')));
 }catch(e){
  if(!isCurrent())return;
  console.error(e);
  const message=e?.code==='permission-denied'?'Databáza zamietla prístup k súkromným položkám. Skontroluj prihlásenie a verziu aplikácie.':e?.message||String(e);
  content.replaceChildren(t('p','Položky sa nepodarilo načítať. '+message,'error'),action(button('Späť',()=>modal.close()),button('Skúsiť znova',()=>{modal.close();setTimeout(shareChooser,0)},'primary')));
 }
}
refreshButton.addEventListener('click',refreshFamily);
/* Assistance is UI-only; permissions and persistence are unchanged. */
const assist=window.CashFlowAssist;
const familySearchButton=document.getElementById('familySearch'),familyHelpButton=document.getElementById('familyHelp');
let searchView=null,guide=null,guideAttempted=false;
const guideMode=()=>privateMode?'personal':isAdmin()?'admin':'member';
const guideKey=()=> 'cf-guide-v1:'+user.uid+':'+fid+':'+guideMode();
const guidePendingKey=()=> 'cf-guide-pending:'+user.uid;
function markGuidePending(){try{localStorage.setItem(guidePendingKey(),'1')}catch{}}
function markGuideSeen(){if(!user||!fid)return;try{localStorage.setItem(guideKey(),'1');localStorage.removeItem(guidePendingKey())}catch{}}
function resetAssistance(){guide=null;guideAttempted=false;searchView=null;if(familySearchButton)familySearchButton.disabled=true;if(familyHelpButton)familyHelpButton.disabled=true}
function searchRecords(){
 if(!user||!loaded)return [];
 const day=today(),horizon=new Date(day+'T12:00:00');horizon.setFullYear(horizon.getFullYear()+1);
 const until=[horizon.getFullYear(),String(horizon.getMonth()+1).padStart(2,'0'),String(horizon.getDate()).padStart(2,'0')].join('-');
 return items.filter(x=>retainedItem(x)&&permissions(x,user.uid,isAdmin()).see).map(x=>{
  const known={...(x.legacy?.importedStates||{}),...(states[x.id]||{})};
  const extended=Object.keys(known).filter(validDate).sort().at(-1)||until;
  const end=[until,x.details.due,extended].filter(validDate).sort().at(-1);
  const rows=occurrences(x,end,states[x.id]);
  return {...x,rows:[...rows.filter(o=>!x.details.archived||o.paid),...incomeSupplementRows(x,day)]};
 });
}
function searchablePendingIncome(x){
 if(x.kind!=='income'||x.details.archived||states[x.id]===undefined||!permissions(x,user.uid,isAdmin()).confirm)return [];
 const end=today().slice(0,7)+'-31',pending=x.rows.filter(o=>!o.paid&&!o.supplement);
 const next=pending.find(o=>o.due>end);
 return [...pending.filter(o=>o.due<=end),...(next?[next]:[])];
}
function confirmSearchIncome(id,token){
 if(epoch!==token||!user||!loaded||modal.open)return;
 const x=searchRecords().find(v=>v.id===id);if(!x)return;
 const pending=searchablePendingIncome(x);if(!pending.length)return;
 if(pending.length===1){confirmUI(x,pending[0],false);return}
 const preferred=pending.find(o=>o.due.startsWith(today().slice(0,7)))||pending.find(o=>o.due>=today())||pending.at(-1);
 const choice=select('Vyber plánovaný termín',pending.map(o=>[o.due,fmt(o.due)+' · '+money(o.amount)]),preferred.due);
 showModal('Potvrdiť príjem',itemName(x),choice.a,action(button('Späť',()=>modal.close()),button('Pokračovať',()=>{const o=pending.find(v=>v.due===choice.i.value);if(!o||epoch!==token)return;modal.close();setTimeout(()=>{if(epoch===token)confirmUI(x,o,false)},0)},'primary')));
}
function openSearch(){
 if(!assist||!loaded||!user||!me||modal.open||busy)return;
 const token=epoch;
 searchView=assist.searchPanel({records:()=>epoch===token?searchRecords():[],family:!privateMode,onClose:()=>modal.close(),extraActions:r=>searchablePendingIncome(r).length?[button('Potvrdiť príjem',()=>{if(token!==epoch)return;searchView=null;modal.close();promptPaused=true;setTimeout(()=>confirmSearchIncome(r.id,token),0)},'wide')]:[],onOpen:r=>{
  const x=searchRecords().find(v=>v.id===r.id);if(!x||token!==epoch)return;
  searchView=null;modal.close();promptPaused=true;
  if(x.details.archived){navigate('history');for(const d of root.querySelectorAll('details'))d.open=true;const target=Array.from(root.querySelectorAll('[data-search-id]')).find(el=>el.dataset.searchId===x.id);if(target){target.classList.add('cfSearchHighlight');target.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>target.classList.remove('cfSearchHighlight'),2400)}return}
  activeSection='items';drillScope='all';listOpen.add(x.kind);
  if(x.kind!=='income')itemGroupOpen.set(x.kind+':'+displayCategory(x.details.category||guessCategory(x.details.name)),true);
  render();const target=Array.from(root.querySelectorAll('[data-search-id]')).find(el=>el.dataset.searchId===x.id);
  if(target){for(let p=target.parentElement;p&&p!==root;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;target.classList.add('cfSearchHighlight');target.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>target.classList.remove('cfSearchHighlight'),2400)}
 }});
 if(showModal('Vyhľadávanie',searchView.panel)){modal.dataset.purpose='search';searchView.focus()}else searchView=null;
}
function currentGuideStep(){return guide?.steps[guide.index]}
function guideNote(message){const node=t('div','','cfGuideNote');node.append(t('strong','Sprievodca · '+(guide.index+1)+'/'+guide.steps.length),note(message));return node}
function guideContext(kind,stage){return guide?.phase==='form'&&assist?[guideNote(assist.guideHint(kind,stage,guide.mode))]:[]}
function finishGuide(){markGuideSeen();guide=null;if(modal.open)modal.close();activeSection='home';drillScope='all';render();window.scrollTo(0,0)}
function startGuide(){if(!assist||!loaded||!user||!me||busy||modal.open)return;guideAttempted=true;guide={mode:guideMode(),steps:assist.guideSteps(guideMode()),index:0,phase:'screen',token:epoch};showGuideStep()}
function showGuideStep(){
 if(!guide||guide.token!==epoch||!user||!me)return;
 const step=currentGuideStep();if(!step)return finishGuide();guide.phase='screen';
 const progress=t('p','Krok '+(guide.index+1)+' z '+guide.steps.length,'cfGuideProgress'),nodes=[t('h2',step.title),progress,note(step.text)];
 if(step.id==='welcome'){
  const img=t('img','','cfGuideWallet');img.src='./wallet.webp?version=v2026.12.26.01';img.alt='Kožená peňaženka';nodes.splice(1,0,img);
  nodes.push(button('Začať sprievodcu',()=>nextGuide(),'primary wide'));
 }else if(['payment','income','task'].includes(step.id)){
  nodes.push(note('Vyplníš svoje skutočné údaje. Nič sa neuloží, kým sám nepotvrdíš uloženie.'),button(step.title.replace('Pridaj','Pridať'),()=>{guide.phase='form';addMenu(step.id)},'primary wide'),button('Preskočiť tento krok',()=>nextGuide(),'wide'));
 }else if(step.id==='settings'||step.id==='finance'){
  nodes.push(button(step.id==='settings'?'Otvoriť nastavenia':'Otvoriť finančný prehľad',()=>{guide.phase='view';modal.close();activeSection=step.id;drillScope='all';render();window.scrollTo(0,0)},'primary wide'),button('Pokračovať',()=>nextGuide(),'wide'));
 }else{
  nodes.push(button('Zopakovať úvod',()=>{guide.index=0;showGuideStep()},'wide'),button('Prejdi do aplikácie',finishGuide,'primary wide'));
 }
 if(step.id!=='finish')nodes.push(action(...(guide.index?[button('← Späť',()=>{guide.index--;showGuideStep()})]:[]),button('Ukončiť sprievodcu',finishGuide)));
 if(modal.open)modal.replaceChildren(...nodes);else{modal.replaceChildren(...nodes);modal.showModal()}modal.dataset.purpose='guide';modal.scrollTop=0;
}
function nextGuide(){if(!guide)return;guide.index=Math.min(guide.index+1,guide.steps.length-1);showGuideStep()}
function guideSaved(kind){if(guide?.phase==='form'&&currentGuideStep()?.id===kind){guide.index=Math.min(guide.index+1,guide.steps.length-1);guide.phase='saved'}}
function guideAfterClose(){
 if(!guide||guide.token!==epoch)return;
 if(guide.phase==='form'||guide.phase==='saved'){guide.phase='screen';setTimeout(()=>{if(guide?.phase==='screen'&&!modal.open)showGuideStep()},0)}
 else if(guide.phase==='screen'){markGuideSeen();guide=null}
}
function guideViewBanner(){
 if(guide?.phase!=='view')return;
 const step=currentGuideStep(),box=guideNote(step?.text||'');box.append(action(button('Pokračovať v sprievodcovi',()=>nextGuide(),'primary'),button('Ukončiť',finishGuide)));root.append(box);
}
function maybeGuide(){
 if(!assist||guideAttempted||guide||!loaded||!user||!me||busy||modal.open||refreshing||document.hidden||activeSection!=='home')return;
 if(items.some(x=>!Object.hasOwn(states,x.id)))return;
 guideAttempted=true;let seen=false,pending=false;try{seen=!!localStorage.getItem(guideKey());pending=localStorage.getItem(guidePendingKey())==='1'}catch{}
 if(!seen&&(pending||items.length===0)&&!pendingScroll)startGuide();
}
function helpMenu(){
 if(!assist||modal.open||busy||!loaded||!user||!me)return;
 showModal('Pomoc',note('Sprievodcu môžeš kedykoľvek zopakovať. Pridávaš pritom skutočné vlastné údaje, nie ukážkové položky.'),button('Spustiť sprievodcu',()=>{guideAttempted=true;guide={mode:guideMode(),steps:assist.guideSteps(guideMode()),index:0,phase:'screen',token:epoch};showGuideStep()},'primary wide'),button('Vyhľadávanie',()=>{modal.close();setTimeout(openSearch,0)},'wide'),note('Použi lupu na vyhľadanie názvu, sumy, termínu, kategórie alebo platobných údajov. Potiahnutím nadol obnovíš aplikáciu.'),button('Zavrieť',()=>modal.close(),'wide'));
}
if(familySearchButton)familySearchButton.onclick=openSearch;
if(familyHelpButton)familyHelpButton.onclick=helpMenu;

onAuthStateChanged(auth,u=>session(u).catch(fail));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){promptPaused=false;autoPrompt()}});
window.addEventListener('pageshow',autoPrompt);setInterval(autoPrompt,3000);



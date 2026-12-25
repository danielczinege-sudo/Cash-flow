export const today = () => {const d=new Date();return iso(d)};
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const date=s=>new Date(s+'T12:00:00');
export const validDate=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(date(s))===s;
export const number=v=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)&&n>=0?n:0};
// A custom reminder is a one-off instant, stored independently of the recurring due date.
export function reminderInstant(day,time){
 if(!validDate(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return '';
 const local=new Date(day+'T'+time+':00');
 if(!Number.isFinite(local.getTime())||iso(local)!==day||String(local.getHours()).padStart(2,'0')+':'+String(local.getMinutes()).padStart(2,'0')!==time)return '';
 return local.toISOString();
}
export const customReminder=item=>item.details?.reminderAt??item.legacy?.reminderAt??'';
export const reminderDue=(item,now=Date.now())=>{const at=Date.parse(customReminder(item));return !item.details?.archived&&Number.isFinite(at)&&at<=now};
export const monthDue=(key,day)=>key+'-'+String(Math.min(day,new Date(+key.slice(0,4),+key.slice(5,7),0).getDate())).padStart(2,'0');
export function advance(d,freq,months=[]){
 const x=date(d),day=x.getDate(),m=x.getMonth()+1,y=x.getFullYear();
 if(freq==='weekly'){x.setDate(day+7);return iso(x)}
 if(freq==='custom'){const sorted=[...new Set(months.map(Number))].filter(n=>n>=1&&n<=12).sort((a,b)=>a-b);if(!sorted.length)return d;const next=sorted.find(n=>n>m)||sorted[0];return monthDue((next>m?y:y+1)+'-'+String(next).padStart(2,'0'),day)}
 const step={monthly:1,quarterly:3,halfyear:6,yearly:12}[freq];if(!step)return d;
 x.setDate(1);x.setMonth(x.getMonth()+step);return monthDue(iso(x).slice(0,7),day);
}
export function normalizeLegacy(raw,kind){
 const details={name:String(raw.name||raw.category||'Položka').slice(0,120),amount:number(raw.amount),due:validDate(raw.due)?raw.due:today(),freq:raw.freq||'once',months:Array.isArray(raw.months)?raw.months.filter(Number.isInteger):[],category:String(raw.category||''),notes:String(raw.notes||''),variable:!!raw.variable,eventDates:Array.isArray(raw.eventDates)?raw.eventDates.filter(validDate):[]};
 return {kind,details,legacy:JSON.parse(JSON.stringify(raw))};
}
export function permissions(row,uid,isAdmin){
 if(row.scope==='private'){const own=row.ownerUid===uid;return {see:own,confirm:own,edit:own}}
 return {see:isAdmin||row.readers.includes(uid),confirm:isAdmin||row.confirmers.includes(uid),edit:isAdmin||row.editors.includes(uid)};
}
export function occurrences(item,until,states={}){
 const {details:d,kind,legacy:l={}}=item;const rows=new Map();
 const put=(due,amount,paid=false,paidAt='',actor='')=>{if(validDate(due)&&due<=until)rows.set(due,{due,amount:number(amount),paid:!!paid,paidAt,actor})};
 const day=+(d.due||'').slice(8,10)||1;
 const ledger=kind==='payment'?(l.monthLedger||{}):{},keys=Object.keys(ledger).sort(),last=keys.at(-1)||'';
 for(const key of keys){const r=ledger[key];put(monthDue(key,day),r.amount,r.paid,r.paidAt||'')}
 if(kind==='income' && l.months && !Array.isArray(l.months))for(const [key,amount] of Object.entries(l.months))if(/^\d{4}-\d{2}$/.test(key))put(monthDue(key,day),amount,true,'');
 for(const h of (Array.isArray(l.history)?l.history:[]))put(h.due,h.amount,true,h.paidAt||'');
 if(kind==='task'&&d.eventDates?.length){for(const due of d.eventDates)if(!rows.has(due))put(due,0,!!l.done&&due===l.due)}
 else if(validDate(d.due)){let cursor=d.due;
 for(let n=0;cursor<=until&&n<2400;n++){
  if((!last||cursor.slice(0,7)>last)&&!rows.has(cursor))put(cursor,d.amount,!!(l.paid||l.done)&&cursor===l.due);
  const next=advance(cursor,d.freq,d.months||[]);if(next<=cursor)break;cursor=next;
 }}
 for(const [due,state] of Object.entries({...l.importedStates,...states}))if(validDate(due)&&due<=until){const base=rows.get(due)||{due,amount:d.amount};rows.set(due,{...base,...state,due})}
 return [...rows.values()].sort((a,b)=>a.due.localeCompare(b.due));
}
// Dates from January through today, anchored to the entered due date.
export function backfillDates(details,day=today()){
 const {due,freq,months=[]}=details;
 if(!validDate(due)||!validDate(day)||!['weekly','monthly','quarterly','halfyear','yearly','custom'].includes(freq))return [];
 const year=day.slice(0,4),start=year+'-01-01',dates=new Set();
 const step={monthly:1,quarterly:3,halfyear:6,yearly:12}[freq];
 const anchorMonth=Number(due.slice(0,4))*12+Number(due.slice(5,7)),anchorDay=Number(due.slice(8,10));
 if(freq==='weekly'){
  const utc=s=>Date.parse(s+'T00:00:00Z');
  for(let ms=utc(start);ms<=utc(day);ms+=86400000){const key=new Date(ms).toISOString().slice(0,10);if(key<due&&(utc(due)-ms)%604800000===0)dates.add(key)}
 }else{
  for(let m=1;m<=Number(day.slice(5,7));m++){
   const key=monthDue(year+'-'+String(m).padStart(2,'0'),anchorDay);
   const scheduled=freq==='custom'?months.map(Number).includes(m):(anchorMonth-(Number(year)*12+m))%step===0;
   if(scheduled&&key<due&&key<=day)dates.add(key);
  }
 }
 // After the starting date use the same recurrence engine as the normal overview.
 if(due<=day)for(const o of occurrences({kind:'payment',details,legacy:{}},day))if(o.due>=start)dates.add(o.due);
 return [...dates].sort();
}
// Restore the original month-by-month payment editor: only dates through today,
// with scheduled months selected and unscheduled months zero by default.
export function paymentBackfillRows(details,day=today()){
 const {due,freq,months=[]}=details;
 if(!validDate(due)||!validDate(day))return [];
 if(freq==='once')return due<=day?[{due,scheduled:true}]:[];
 const step={monthly:1,quarterly:3,halfyear:6,yearly:12}[freq];
 if(!step&&freq!=='custom')return backfillDates(details,day).map(due=>({due,scheduled:true}));
 const year=day.slice(0,4),end=monthDue(day.slice(0,7),31),anchorMonth=Number(due.slice(0,4))*12+Number(due.slice(5,7)),anchorDay=Number(due.slice(8,10));
 const actual=new Map(occurrences({kind:'payment',details,legacy:{}},end).filter(o=>o.due.startsWith(year+'-')).map(o=>[o.due.slice(0,7),o.due]));
 return Array.from({length:Number(day.slice(5,7))},(_,i)=>{
  const month=i+1,key=year+'-'+String(month).padStart(2,'0');
  const scheduled=actual.has(key)||(freq==='custom'?months.map(Number).includes(month):(anchorMonth-(Number(year)*12+month))%step===0);
  return {month:key,due:actual.get(key)||monthDue(key,anchorDay),scheduled};
 }).filter(r=>r.due<=day);
}
export function rightsFromRows(rows){
 const rights={readers:[],confirmers:[],editors:[]};
 for(const r of rows){if(r.see||r.confirm||r.edit)rights.readers.push(r.uid);if(r.confirm)rights.confirmers.push(r.uid);if(r.edit)rights.editors.push(r.uid)}
 return rights;
}

// Only explicitly retained archived data participates in completed-transaction reports.
export function retainedItem(x){return !x.details.archived||x.details.archiveHistory===true}
export function incomeSupplementRows(item,day=today()){
 if(item.kind!=='income')return [];
 const all={...(item.legacy?.supplements||{}),...(item.details.incomeSupplements||{})};
 const rows=[];
 for(const [month,entries] of Object.entries(all)){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!Array.isArray(entries))continue;
  for(const entry of entries){
   const amount=number(entry?.amount),due=monthDue(month,Number(item.details.due?.slice(8,10))||1);
   const reportDate=validDate(entry?.addedAt)&&entry.addedAt.startsWith(month)?entry.addedAt:(due<=day?due:day);
   if(amount>0&&month<=day.slice(0,7)&&reportDate<=day&&(!validDate(entry?.addedAt)||entry.addedAt<=day))rows.push({due,amount,paid:true,paidAt:reportDate,reportDate,supplement:true,item});
  }
 }
 return rows;
}
function confirmedHistory(item,states,day){
 const cutoff=item.details.archived&&validDate(item.details.archivedAt)&&item.details.archivedAt<day?item.details.archivedAt:day;
 const known={...(item.legacy?.importedStates||{}),...states};
 const extended=Object.keys(known).filter(d=>validDate(d)&&known[d].paid).sort().at(-1);
 const until=extended&&extended>cutoff?extended:cutoff;
 return [...occurrences(item,until,states).filter(o=>o.paid).map(o=>({...o,item,reportDate:validDate(o.paidAt)?o.paidAt:o.due})).filter(o=>o.reportDate<=cutoff),...incomeSupplementRows(item,cutoff)];
}
export function familyOverview(items,states,uid,admin,day=today()){
 const reportItems=items.filter(x=>retainedItem(x)&&permissions(x,uid,admin).see);
 const visible=reportItems.filter(x=>!x.details.archived);
 const month=day.slice(0,7),end=month+'-31';
 const ready=reportItems.every(x=>Object.hasOwn(states,x.id));
 const all=visible.flatMap(item=>Object.hasOwn(states,item.id)?occurrences(item,end,states[item.id]).map(o=>({...o,item})):[]).sort((a,b)=>a.due.localeCompare(b.due));
 const unpaid=all.filter(o=>o.item.kind==='payment'&&!o.paid);
 const current=unpaid.filter(o=>o.due.startsWith(month)),past=unpaid.filter(o=>o.due.slice(0,7)<month);
 const history=reportItems.flatMap(item=>Object.hasOwn(states,item.id)?confirmedHistory(item,states[item.id],day):[]).sort((a,b)=>b.reportDate.localeCompare(a.reportDate));
 const incomes=[...all.filter(o=>o.item.kind==='income'&&o.due.startsWith(month)),...history.filter(o=>o.item.kind==='income'&&o.reportDate.startsWith(month)&&(o.item.details.archived||o.supplement||!o.due.startsWith(month)))].sort((a,b)=>a.due.localeCompare(b.due));
 const tasks=all.filter(o=>o.item.kind==='task'&&!o.paid);
 const horizonDate=date(day);horizonDate.setFullYear(horizonDate.getFullYear()+1);
 const horizon=iso(horizonDate);
 const upcoming=visible.flatMap(item=>{
  if(!Object.hasOwn(states,item.id))return [];
  const until=item.details.due>horizon?item.details.due:horizon;
  const next=occurrences(item,until,states[item.id]).find(o=>o.due>end&&!o.paid);
  return next?[{...next,item}]:[];
 }).sort((a,b)=>a.due.localeCompare(b.due));
 const sum=rows=>rows.reduce((s,o)=>s+o.amount,0);
 return {visible,reportItems,history,ready,current,past,incomes,tasks,upcoming,paidExpenseTotal:sum(history.filter(o=>o.item.kind==='payment'&&o.reportDate.startsWith(month))),currentTotal:sum(current),pastTotal:sum(past),incomeTotal:sum(history.filter(o=>o.item.kind==='income'&&o.reportDate.startsWith(month))),month};
}

// Split only already-visible occurrences, so access and paid-state rules remain identical.
export function overviewScope(data,scope,privateOnly=false){
 if(scope==='all')return data;
 const matches=o=>(privateOnly||o.item.scope==='private')===(scope==='private');
 const current=data.current.filter(matches),past=data.past.filter(matches),incomes=data.incomes.filter(matches),history=data.history.filter(matches);
 const sum=rows=>rows.reduce((s,o)=>s+o.amount,0);
 return {current,past,incomes,history,paidExpenseTotal:sum(history.filter(o=>o.item.kind==='payment'&&o.reportDate.startsWith(data.month))),currentTotal:sum(current),pastTotal:sum(past),incomeTotal:sum(history.filter(o=>o.item.kind==='income'&&o.reportDate.startsWith(data.month)))};
}

// Annual analysis combines confirmed cash movements with still-unpaid obligations.
// A confirmed movement is assigned to its actual payment date, never counted again at its due date.
// The overview's permission-filtered item/history collections are the only report sources.
export function annualFinance(data,states,scope='all',privateOnly=false,year=data.month.slice(0,4)){
 const key=String(year),end=key+'-12-31';
 const months=Array.from({length:12},(_,i)=>({month:key+'-'+String(i+1).padStart(2,'0'),income:0,expense:0,paidExpense:0,plannedExpense:0,balance:0}));
 const groups=new Map();
 const matches=item=>scope==='all'||(privateOnly||item.scope==='private')===(scope==='private');
 const add=(item,date,amount,paid)=>{
  if(!validDate(date)||!date.startsWith(key+'-'))return;
  const m=months[Number(date.slice(5,7))-1],value=Math.round(number(amount)*100);
  if(item.kind==='income'&&paid)m.income+=value;
  else if(item.kind==='payment'){
   m.expense+=value;m[paid?'paidExpense':'plannedExpense']+=value;
   const raw=item.details.category||'Ostatné',category=raw==='Energie a bývanie'?'Bývanie':raw;groups.set(category,(groups.get(category)||0)+value);
  }
 };
 for(const o of data.history)if(matches(o.item))add(o.item,o.reportDate,o.amount,true);
 for(const item of data.visible){
  if(item.kind!=='payment'||!matches(item)||!Object.hasOwn(states,item.id))continue;
  for(const o of occurrences(item,end,states[item.id]))if(!o.paid)add(item,o.due,o.amount,false);
 }
 const totals={income:0,expense:0,paidExpense:0,plannedExpense:0,balance:0};
 for(const m of months){m.balance=m.income-m.expense;for(const k of Object.keys(totals)){totals[k]+=m[k];m[k]/=100}}
 const categories=[...groups].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'sk')).map(([name,n])=>({name,amount:n/100,percent:totals.expense?n/totals.expense*100:0}));
 for(const k of Object.keys(totals))totals[k]/=100;
 return {year:key,months,totals,categories};
}

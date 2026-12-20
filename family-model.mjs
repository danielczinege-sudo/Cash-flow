export const today = () => {const d=new Date();return iso(d)};
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const date=s=>new Date(s+'T12:00:00');
export const validDate=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(date(s))===s;
export const number=v=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)&&n>=0?n:0};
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
export function rightsFromRows(rows){
 const rights={readers:[],confirmers:[],editors:[]};
 for(const r of rows){if(r.see||r.confirm||r.edit)rights.readers.push(r.uid);if(r.confirm)rights.confirmers.push(r.uid);if(r.edit)rights.editors.push(r.uid)}
 return rights;
}

export function familyOverview(items,states,uid,admin,day=today()){
 const visible=items.filter(x=>!x.details.archived&&permissions(x,uid,admin).see);
 const month=day.slice(0,7),end=month+'-31';
 const ready=visible.every(x=>Object.hasOwn(states,x.id));
 const all=visible.flatMap(item=>Object.hasOwn(states,item.id)?occurrences(item,end,states[item.id]).map(o=>({...o,item})):[]).sort((a,b)=>a.due.localeCompare(b.due));
 const unpaid=all.filter(o=>o.item.kind==='payment'&&!o.paid);
 const current=unpaid.filter(o=>o.due.startsWith(month)),past=unpaid.filter(o=>o.due.slice(0,7)<month);
 const incomes=all.filter(o=>o.item.kind==='income'&&o.due.startsWith(month));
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
 return {visible,ready,current,past,incomes,tasks,upcoming,currentTotal:sum(current),pastTotal:sum(past),incomeTotal:sum(incomes.filter(o=>o.paid))};
}

// Split only already-visible occurrences, so access and paid-state rules remain identical.
export function overviewScope(data,scope,privateOnly=false){
 if(scope==='all')return data;
 const matches=o=>(privateOnly||o.item.scope==='private')===(scope==='private');
 const current=data.current.filter(matches),past=data.past.filter(matches),incomes=data.incomes.filter(matches);
 const sum=rows=>rows.reduce((s,o)=>s+o.amount,0);
 return {current,past,incomes,currentTotal:sum(current),pastTotal:sum(past),incomeTotal:sum(incomes.filter(o=>o.paid))};
}

// Run only against the Firestore emulator (never against production).
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,collection,setDoc,getDoc,getDocs,query,where,updateDoc,deleteDoc,writeBatch,serverTimestamp,Timestamp} from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('FIRESTORE_EMULATOR_HOST is required');
const env=await initializeTestEnvironment({projectId:'demo-cash-flow-family',firestore:{rules:readFileSync(new URL('./firestore.family.rules',import.meta.url),'utf8')}});
try{
 const db=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:verified}).firestore();
 const admin=db('owner'),mom=db('mom'),kid=db('kid'),outsider=db('outsider'),unverified=db('mom',false);
 const f='test-family',p='familyV1/'+f,member=(d,u)=>doc(d,p+'/members/'+u),item=d=>doc(d,p+'/items/loan'),state=d=>doc(d,p+'/items/loan/states/2026-12-03');
 const batch=writeBatch(admin);batch.set(doc(admin,p),{name:'Family',ownerUid:'owner',createdAt:serverTimestamp()});batch.set(member(admin,'owner'),{name:'Owner',email:'owner@example.test',role:'admin',inviteId:''});batch.set(doc(admin,'familyProfileV1/owner'),{familyId:f});await assertSucceeds(batch.commit());
 const inviteId='invite-mom';
 await assertSucceeds(setDoc(doc(admin,p+'/invites/'+inviteId),{email:'mom@example.test',expiresAt:Timestamp.fromMillis(Date.now()+3600000)}));
 await assertFails(getDoc(doc(outsider,p+'/invites/'+inviteId)));
 await assertFails(getDoc(doc(unverified,p+'/invites/'+inviteId)));
 await assertFails(setDoc(member(outsider,'outsider'),{name:'Outsider',email:'outsider@example.test',role:'admin',inviteId:''}));
 const join=writeBatch(mom);join.set(member(mom,'mom'),{name:'Mom',email:'mom@example.test',role:'member',inviteId});join.delete(doc(mom,p+'/invites/'+inviteId));join.set(doc(mom,'familyProfileV1/mom'),{familyId:f});await assertSucceeds(join.commit());
 await env.withSecurityRulesDisabled(async c=>setDoc(member(c.firestore(),'kid'),{name:'Kid',email:'kid@example.test',role:'member',inviteId:''}));
 const data={kind:'payment',details:{name:'Loan',amount:95,due:'2026-12-03',freq:'monthly'},legacy:{},readers:['mom','kid'],confirmers:['mom'],editors:[],updatedBy:'owner',updatedAt:serverTimestamp(),revision:1};
 await assertSucceeds(setDoc(item(admin),data));
 await assertSucceeds(getDoc(item(mom)));await assertSucceeds(getDoc(item(kid)));
 await assertFails(getDoc(item(outsider)));await assertFails(getDoc(item(unverified)));
 await assertFails(getDocs(collection(kid,p+'/items')));
 await assertSucceeds(getDocs(query(collection(kid,p+'/items'),where('readers','array-contains','kid'))));
 const s={paid:true,paidAt:'2026-12-19',amount:95,actor:'mom',at:serverTimestamp(),revision:1};
 await assertFails(setDoc(state(kid),{...s,actor:'kid'}));await assertFails(setDoc(state(mom),{...s,actor:'owner'}));
 await assertSucceeds(setDoc(state(mom),s));await assertSucceeds(getDoc(state(kid)));await assertFails(getDoc(state(outsider)));
 await assertFails(updateDoc(item(mom),{readers:['mom'],updatedBy:'mom',updatedAt:serverTimestamp(),revision:2}));
 await assertFails(updateDoc(member(mom,'mom'),{role:'admin'}));
 await assertSucceeds(updateDoc(member(admin,'mom'),{role:'admin'}));await assertFails(deleteDoc(member(mom,'owner')));
 await assertSucceeds(updateDoc(member(admin,'mom'),{role:'member'}));await assertSucceeds(updateDoc(item(admin),{readers:['mom'],editors:['mom'],updatedBy:'owner',updatedAt:serverTimestamp(),revision:2}));
 await assertFails(getDoc(item(kid)));await assertFails(getDoc(state(kid)));
 await assertSucceeds(updateDoc(item(mom),{details:{...data.details,name:'New'},updatedBy:'mom',updatedAt:serverTimestamp(),revision:3}));
 await assertFails(updateDoc(item(mom),{details:{...data.details,archived:true},updatedBy:'mom',updatedAt:serverTimestamp(),revision:4}));
 // Owner-only personal data: even a family admin cannot read or edit.
 const privatePath='personalCashFlowV1/mom/items/private', priv=d=>doc(d,privatePath), privState=d=>doc(d,privatePath+'/states/2026-12-03');
 const personal={...data,readers:[],confirmers:[],editors:[],updatedBy:'mom',updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(priv(mom),personal));
 await assertSucceeds(getDoc(priv(mom)));
 await assertFails(getDoc(priv(admin)));await assertFails(getDoc(priv(kid)));await assertFails(getDoc(priv(unverified)));
 await assertFails(getDocs(collection(admin,'personalCashFlowV1/mom/items')));
 await assertFails(setDoc(priv(admin),{...personal,updatedBy:'owner'}));
 await assertFails(setDoc(privState(mom),s));
 const pay=writeBatch(mom);pay.set(privState(mom),s);pay.update(priv(mom),{revision:2,updatedBy:'mom',updatedAt:serverTimestamp()});await assertSucceeds(pay.commit());
 await assertFails(getDoc(privState(admin)));await assertFails(getDoc(privState(kid)));
 const share=writeBatch(mom);share.set(doc(mom,p+'/items/shared'),{...data,readers:['mom','kid'],confirmers:['mom','kid'],editors:['mom'],updatedBy:'mom',updatedAt:serverTimestamp()});
 share.update(priv(mom),{details:{...personal.details,archived:true},revision:3,updatedBy:'mom',updatedAt:serverTimestamp()});await assertSucceeds(share.commit());
 await assertSucceeds(getDoc(doc(kid,p+'/items/shared')));await assertFails(getDoc(priv(admin)));
 await assertFails(setDoc(doc(outsider,p+'/items/bad'),{...data,readers:['outsider'],confirmers:['outsider'],editors:['outsider'],updatedBy:'outsider',updatedAt:serverTimestamp()}));
 await assertSucceeds(deleteDoc(member(admin,'mom')));await assertFails(getDoc(item(mom)));await assertFails(getDoc(state(mom)));
 console.log('PASS: emulator permission matrix, bootstrap, invite, revocation, per-item rights and actor integrity');
}finally{await env.cleanup()}


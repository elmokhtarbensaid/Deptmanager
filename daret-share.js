/* Daret plan sharing. Separate from the private financial database. */
(function(root){
'use strict';
const ID=/^[a-f0-9]{64}$/, isId=x=>typeof x==='string'&&ID.test(x), equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const core=()=>root.daret || (typeof module==='object'&&module.exports?require('./daret.js'):null);
function encode(g){
 core().validate([g]);
 const {id,name,currency,amount,start,members,mine,order,reservations,previousCycleId}=g;
 const meta={id,name,currency,amount,start,members,mine,order,roundKeys:order.map((_,i)=>String(i))};
 if(reservations!==undefined)meta.reservations=reservations;
 if(previousCycleId!==undefined)meta.previousCycleId=previousCycleId;
 const payments={},payouts={};
 for(let i=0;i<g.rounds.length;i++){
  const r=g.rounds[i];for(const p of r.payments)(payments[p.member]??={})[String(i)]={amount:p.amount,date:p.date};
  if(r.payout)payouts[String(i)]=r.payout;
 }
 return {meta,payments,payouts};
}
function decode(doc){
 if(!doc||typeof doc.enabled!=='boolean'||!Number.isInteger(doc.revision)||doc.revision<1||!doc.meta||!doc.payments||!doc.payouts)throw Error('Invalid shared Daret plan.');
 const {roundKeys,...meta}=doc.meta;
 if(!Array.isArray(meta.order)||!equal(roundKeys,meta.order.map((_,i)=>String(i))))throw Error('Invalid shared Daret schedule.');
 const rounds=meta.order.map(()=>({payments:[],payout:null}));
 for(const [member,records] of Object.entries(doc.payments)){
  if(!meta.order.includes(member)||!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid shared contribution.');
  for(const [key,entry] of Object.entries(records)){if(!roundKeys.includes(key)||!entry||Object.keys(entry).some(x=>!['amount','date'].includes(x)))throw Error('Invalid shared contribution month.');rounds[Number(key)].payments.push({member,amount:entry.amount,date:entry.date});}
 }
 for(const [key,date] of Object.entries(doc.payouts)){if(!roundKeys.includes(key))throw Error('Invalid shared payout month.');rounds[Number(key)].payout=date}
 const g={...meta,rounds};core().validate([g]);return g;
}
function mutation(before,after){
 const a=encode(before),b=encode(after);
 if(!equal(a.meta,b.meta)){
  if(before.id!==after.id||before.previousCycleId!==after.previousCycleId||!equal(a.payments,b.payments)||!equal(a.payouts,b.payouts))throw Error('Settings cannot replace payment history.');
  if(core().hasActivity(before)){
   const {name:oldName,mine:oldMine,...oldMeta}=a.meta,{name:newName,mine:newMine,...newMeta}=b.meta;
   if(!equal(oldMeta,newMeta))throw Error('Payout order and group settings are locked by existing payments.');
  }
  return {...b,change:{kind:'settings',member:'',keys:[]}};
 }
 const members=[...new Set([...Object.keys(a.payments),...Object.keys(b.payments)])].filter(id=>!equal(a.payments[id]||{},b.payments[id]||{}));
 const payouts=[...new Set([...Object.keys(a.payouts),...Object.keys(b.payouts)])].filter(k=>a.payouts[k]!==b.payouts[k]);
 if(members.length===1&&!payouts.length){const member=members[0],old=a.payments[member]||{},next=b.payments[member]||{},keys=[...new Set([...Object.keys(old),...Object.keys(next)])].filter(k=>!equal(old[k],next[k]));return {...b,change:{kind:'contribution',member,keys}}}
 if(!members.length&&payouts.length===1)return {...b,change:{kind:'payout',member:'',keys:payouts}};
 if(!members.length&&!payouts.length)return null;
 throw Error('Record one participant or payout at a time.');
}
const newToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
async function createRelated(fb,db,parentToken,expected,next,rollover){
 const childToken=newToken(),encoded=encode(next);
 await fb.runTransaction(db,async tx=>{
  const parent=fb.doc(db,'daretShares',parentToken),snap=await tx.get(parent),old=snap.data();
  if(!snap.exists()||!old.enabled||old.revision!==expected)throw Error('changed');
  const previous=decode(old);
  if(rollover){if(old.nextToken||next.previousCycleId!==previous.id||!core().cycleComplete(previous))throw Error('changed');core().nextCycle(previous,next)}
  else throw Error('A new independent group requires its own Plan ID from the main app.');
  const children=old.children||[];if(children.length>=100)throw Error('Too many related plans.');
  const child=fb.doc(db,'daretShares',childToken),index=fb.doc(db,'users',old.owner,'daretShares',next.id);
  tx.set(child,{owner:old.owner,enabled:true,...encoded,revision:1,change:{kind:'owner',member:'',keys:[]},createdAt:fb.serverTimestamp(),updatedAt:fb.serverTimestamp(),parentToken});
  tx.set(index,{token:childToken,createdAt:fb.serverTimestamp()});
  tx.update(parent,{children:[...children,childToken],...(rollover?{nextToken:childToken}:{}),revision:expected+1,change:{kind:'child',member:'',keys:[childToken]},updatedAt:fb.serverTimestamp()});
 });
 return childToken;
}
const api={isId,encode,decode,mutation,createRelated,newToken};
if(typeof module==='object'&&module.exports){module.exports=api;return}
root.daretShareCore=api;
const host=document.getElementById('daretApp');if(!host)return;
let fb,db,account=null,ready=false,failed=false,generation=0,stopIndex=null;
const entries=new Map(),subs=new Map();
const render=()=>root.renderDaret?.();
const validMeta=(entry,id)=>entry&&isId(entry.token)&&typeof id==='string';
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
const ref=id=>fb.doc(db,'daretShares',id);
const indexRef=id=>fb.doc(db,'users',account.uid,'daretShares',id);
function stop(){generation++;stopIndex?.();stopIndex=null;for(const unsub of subs.values())unsub();subs.clear();entries.clear();ready=false;failed=false}
function connect(next,tools,firestore){
 stop();account=next;fb=tools;db=firestore;render();if(!next)return;
 const stamp=generation,uid=next.uid;
 stopIndex=fb.onSnapshot(fb.collection(db,'users',uid,'daretShares'),{includeMetadataChanges:true},snap=>{
  if(stamp!==generation||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
  const seen=new Set();for(const doc of snap.docs){const info=doc.data();if(!validMeta(info,doc.id))continue;seen.add(doc.id);const prior=entries.get(doc.id);if(prior?.token===info.token&&subs.has(doc.id))continue;
   subs.get(doc.id)?.();const e={token:info.token,group:null,revision:0,enabled:false,ready:false,error:false};entries.set(doc.id,e);
   subs.set(doc.id,fb.onSnapshot(ref(info.token),{includeMetadataChanges:true},s=>{
    if(stamp!==generation||entries.get(doc.id)!==e||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
    try{const d=s.data();if(!s.exists()||d.owner!==uid||d.meta.id!==doc.id)throw Error('Invalid plan');if(d.revision<e.revision)return;if(d.revision===e.revision&&e.ready)return;const group=decode(d);Object.assign(e,{group,revision:d.revision,enabled:d.enabled,ready:true,error:false});}
    catch{e.ready=false;e.error=true}render();
   },()=>{e.ready=false;e.error=true;render()}));
  }
  for(const id of entries.keys())if(!seen.has(id)){subs.get(id)?.();subs.delete(id);entries.delete(id)}
  ready=true;failed=false;render();
 },()=>{ready=false;failed=true;render()});
}
function merge(local){
 const result=local.map(g=>entries.get(g.id)?.group||g);for(const [id,e] of entries)if(e.group&&!result.some(g=>g.id===id))result.push(e.group);return result;
}
function canEdit(g){if(g?.sharedDaret&&!entries.has(g.id))return false;return !account||ready&&!failed&&(!g||!entries.has(g.id)||entries.get(g.id).ready)}
function status(id){const e=entries.get(id);return e?{token:e.token,enabled:e.enabled,ready:e.ready,error:e.error}:null}
async function createShare(g){
 if(!account||!ready||failed)throw Error('Sign in and wait for Daret sharing to connect.');
 if(entries.has(g.id))throw Error('This plan is already shared.');
 const uid=account.uid,stamp=generation,planId=token(),snapshot=encode(g),pending={token:planId,group:g,revision:0,ready:false,enabled:true};entries.set(g.id,pending);render();
 try{await fb.runTransaction(db,async tx=>{
  const index=indexRef(g.id),existing=await tx.get(index);if(existing.exists())throw Error('This plan is already shared on another device.');
  tx.set(ref(planId),{owner:uid,enabled:true,...snapshot,revision:1,change:{kind:'owner',member:'',keys:[]},createdAt:fb.serverTimestamp(),updatedAt:fb.serverTimestamp()});
  tx.set(index,{token:planId,createdAt:fb.serverTimestamp()});
 });}catch(error){if(entries.get(g.id)===pending)entries.delete(g.id);render();throw error}
 if(stamp!==generation)throw Error('Account changed. Reopen Daret.');
 return planId;
}
async function write(g,next){
 const e=entries.get(g.id);if(!account||!ready||!e?.ready||e.group!==g)throw Error('This plan changed. Reopen the payment editor.');
 const stamp=generation,expected=e.revision,encoded=encode(next),uid=account.uid;
 const result=await fb.runTransaction(db,async tx=>{
  const target=ref(e.token),s=await tx.get(target),d=s.data();
  if(!s.exists()||d.owner!==uid||d.revision!==expected)throw Error('The plan changed on another device. Reopen and try again.');
  // A new payment from the guest could lock the draw; the revision check prevents overwriting it.
  tx.update(target,{...encoded,revision:expected+1,change:{kind:'owner',member:'',keys:[]},updatedAt:fb.serverTimestamp()});
  return {...d,...encoded,revision:expected+1};
 });
 if(stamp!==generation)throw Error('Account changed. Reopen Daret.');
 if(e.revision<result.revision){Object.assign(e,{group:decode(result),revision:result.revision,ready:true});render()}
}
async function setEnabled(id,value){
 const e=entries.get(id);if(!account||!e?.ready)throw Error('Connect to your shared plan first.');
 const expected=e.revision,uid=account.uid,stamp=generation;
 await fb.runTransaction(db,async tx=>{const target=ref(e.token),s=await tx.get(target),d=s.data();if(!s.exists()||d.owner!==uid||d.revision!==expected)throw Error('Plan changed. Try again.');tx.update(target,{enabled:!!value,revision:expected+1,change:{kind:'owner',member:'',keys:[]},updatedAt:fb.serverTimestamp()})});
 if(stamp!==generation)throw Error('Account changed.');
}
async function related(g,next,rollover){const e=entries.get(g.id);if(!e?.ready||e.group!==g)throw Error('The plan changed. Reopen the editor.');return createRelated(fb,db,e.token,e.revision,next,rollover)}
root.daretShare={connect,merge,canEdit,status,createShare,write,setEnabled,related,available:()=>!!account&&ready&&!failed};
})(globalThis);

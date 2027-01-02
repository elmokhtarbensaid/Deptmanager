const assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp}=require('firebase/firestore');
const D=require('../daret.js'),S=require('../daret-share.js');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-tax-manager',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
  const owner=env.authenticatedContext('daret-owner').firestore(),other=env.authenticatedContext('daret-other').firestore(),guest=env.unauthenticatedContext().firestore();
  const token='d'.repeat(64),path='daretShares/'+token,dir='users/daret-owner/daretShares/plan1',finance='users/daret-owner/finance/state';
  let g=D.create({id:'plan1',name:'Family',currency:'MAD',amount:50000,start:'2027-01-05',members:['A','B','C','D'].map((name,i)=>({id:'m'+i,name})),mine:null,order:['m0','m1','m2','m3']});
  const initial={owner:'daret-owner',enabled:true,...S.encode(g),revision:1,change:{kind:'owner',member:'',keys:[]},createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await assertFails(setDoc(doc(guest,path),initial));await assertFails(setDoc(doc(owner,'daretShares/short'),initial));
  const batch=writeBatch(owner);batch.set(doc(owner,path),initial);batch.set(doc(owner,dir),{token,createdAt:serverTimestamp()});await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(owner,dir)));await assertFails(getDoc(doc(guest,dir)));await assertFails(getDocs(collection(other,'users/daret-owner/daretShares')));await assertFails(getDocs(collection(guest,'daretShares')));
  await assertSucceeds(setDoc(doc(owner,finance),{payload:'{}',revision:1,updatedAt:serverTimestamp()}));await assertFails(getDoc(doc(guest,finance)));
  assert.equal((await assertSucceeds(getDoc(doc(guest,path)))).data().meta.name,'Family');
  let revision=1;
  const patch=(next)=>({payments:next.payments,payouts:next.payouts,change:next.change,revision:revision+1,updatedAt:serverTimestamp()});
  async function apply(next){const m=S.mutation(g,next);await assertSucceeds(updateDoc(doc(guest,path),patch(m)));revision++;g=next;assert.deepEqual(S.decode((await getDoc(doc(owner,path))).data()).rounds,g.rounds)}
  await assertFails(updateDoc(doc(guest,path),{enabled:false,revision:2,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(guest,path),{meta:{...S.encode(g).meta,name:'Wrong'},revision:2,updatedAt:serverTimestamp()}));
  const advance=D.setAdvance(g,0,'m0',3,'2027-01-02'),a=S.mutation(g,advance);
  await assertFails(updateDoc(doc(guest,path),patch({...a,payments:{m0:{...a.payments.m0,'1':{amount:999999,date:'2027-01-02'}}}})));
  await apply(advance);
  await apply(D.setPayment(g,1,'m0',{amount:25000,date:'2027-01-03'}));
  await apply(D.setPayment(g,1,'m0',null));
  await apply(D.setPayout(g,0,'2027-01-05'));
  await apply(D.setPayout(g,0,null));
  const valid=S.mutation(g,D.setPayment(g,1,'m1',{amount:50000,date:'2027-01-06'}));
  await assertFails(updateDoc(doc(guest,path),patch({...valid,payments:{...valid.payments,m1:{'1':{amount:50001,date:'2027-01-06'}}}})));
  await assertFails(updateDoc(doc(guest,path),patch({...valid,payments:{...valid.payments,m2:{'1':{amount:50000,date:'2027-01-06'}}}})));
  await assertFails(updateDoc(doc(guest,path),{...patch(valid),revision}));
  await assertSucceeds(updateDoc(doc(owner,path),{enabled:false,revision:++revision,change:{kind:'owner',member:'',keys:[]},updatedAt:serverTimestamp()}));
  await assertFails(getDoc(doc(guest,path)));await assertFails(updateDoc(doc(guest,path),patch(valid)));await assertSucceeds(getDoc(doc(owner,path)));await assertFails(deleteDoc(doc(guest,path)));
  await assertSucceeds(updateDoc(doc(owner,path),{enabled:true,revision:++revision,change:{kind:'owner',member:'',keys:[]},updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(doc(guest,path)));
  // Owner changes are visible to the invited device; no access to sibling private data.
  const next=D.setPayment(g,1,'m1',{amount:50000,date:'2027-01-06'});
  await assertSucceeds(updateDoc(doc(owner,path),{...S.encode(next),revision:++revision,change:{kind:'owner',member:'',keys:[]},updatedAt:serverTimestamp()}));
  assert.equal(S.decode((await getDoc(doc(guest,path))).data()).rounds[1].payments.find(p=>p.member==='m1').date,'2027-01-06');
  console.log('PASS Daret scoped Plan ID, owner index, guest contribution/advance/payout/undo, dates, revocation, invalid writes, private finance isolation and owner updates.');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});

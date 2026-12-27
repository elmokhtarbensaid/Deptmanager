const assert=require('node:assert/strict');
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,deleteDoc,writeBatch,serverTimestamp,Bytes}=require('firebase/firestore');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-tax-manager',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
  const owner=env.authenticatedContext('alice').firestore(),other=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore();
  const p='users/alice/taxDocumentYears/2026/documents/test',part=p+'/chunks/0';
  const meta={name:'test.pdf',category:'return',note:'Test file',type:'application/pdf',size:5,chunks:1,createdAt:serverTimestamp()};
  const chunk={bytes:Bytes.fromUint8Array(new Uint8Array([37,80,68,70,45]))};
  await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,p),meta);await setDoc(doc(db,part),chunk)});
  for(const db of [owner,other,anon]){
   await assertFails(getDoc(doc(db,p)));await assertFails(getDoc(doc(db,part)));
   await assertFails(getDocs(collection(db,'users/alice/taxDocumentYears/2026/documents')));
   await assertFails(getDocs(collection(db,p+'/chunks')));
   await assertFails(setDoc(doc(db,p+'2'),meta));await assertFails(setDoc(doc(db,p+'/chunks/1'),chunk));
   await assertFails(deleteDoc(doc(db,p)));await assertFails(deleteDoc(doc(db,part)));
   const batch=writeBatch(db);batch.set(doc(db,p+'3'),meta);batch.set(doc(db,p+'3/chunks/0'),chunk);await assertFails(batch.commit());
  }
  const finance='users/alice/finance/state';
  await assertSucceeds(setDoc(doc(owner,finance),{payload:'{}',revision:1,updatedAt:serverTimestamp()}));
  assert.equal((await assertSucceeds(getDoc(doc(owner,finance)))).data().revision,1);
  await assertFails(getDoc(doc(other,finance)));
  await assertFails(getDoc(doc(anon,finance)));
  console.log('Document storage denied for all users; finance sync permissions preserved');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});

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
  const batch=writeBatch(owner);batch.set(doc(owner,p),meta);batch.set(doc(owner,part),chunk);
  await assertSucceeds(batch.commit());
  assert.equal((await assertSucceeds(getDoc(doc(owner,part)))).data().bytes.toUint8Array().length,5);
  await assertSucceeds(getDocs(collection(owner,'users/alice/taxDocumentYears/2026/documents')));
  for(const db of [other,anon]){
   await assertFails(getDoc(doc(db,p)));await assertFails(getDoc(doc(db,part)));
   await assertFails(getDocs(collection(db,'users/alice/taxDocumentYears/2026/documents')));
   await assertFails(getDocs(collection(db,p+'/chunks')));
   await assertFails(setDoc(doc(db,p+'/chunks/1'),chunk));await assertFails(deleteDoc(doc(db,p)));
  }
  await assertFails(setDoc(doc(owner,p+'/chunks/14'),chunk));
  await assertFails(setDoc(doc(owner,p+'/chunks/1'),{bytes:Bytes.fromUint8Array(new Uint8Array(393217))}));
  await assertFails(setDoc(doc(owner,p+'2'),{...meta,type:'text/html'}));
  await assertFails(setDoc(doc(owner,p+'3'),{...meta,size:5242881}));
  await assertFails(setDoc(doc(owner,p),meta)); // immutable contents
  const del=writeBatch(owner);del.delete(doc(owner,part));del.delete(doc(owner,p));await assertSucceeds(del.commit());
  assert.equal((await getDoc(doc(owner,p))).exists(),false);
  console.log('Tax document rules: owner-only listing, reads and writes; validated types and sizes; atomic upload/delete passed');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});

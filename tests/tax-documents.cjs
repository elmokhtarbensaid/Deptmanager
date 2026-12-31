const assert=require('node:assert/strict');
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,deleteField,writeBatch,serverTimestamp,Bytes}=require('firebase/firestore');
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
  const token='a'.repeat(64),unshared='b'.repeat(64),share='groceryShares/'+token,ptr='users/alice/grocery/access',item=share+'/items/milk';
  const shareMeta={owner:'alice',enabled:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  const groceryItem={name:'Milk',quantity:'2 bottles',store:'Costco',urgent:true,status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  // The access pointer and share are created atomically by the signed-in owner.
  await assertFails(setDoc(doc(anon,share),shareMeta));
  await assertFails(setDoc(doc(owner,'groceryShares/short'),shareMeta));
  await assertFails(setDoc(doc(other,share),shareMeta));
  const batch=writeBatch(owner);batch.set(doc(owner,share),shareMeta);batch.set(doc(owner,ptr),{shareId:token,createdAt:serverTimestamp()});await assertSucceeds(batch.commit());
  assert.equal((await assertSucceeds(getDoc(doc(owner,ptr)))).data().shareId,token);
  for(const guest of [anon,other]){
    await assertFails(getDoc(doc(guest,ptr)));
    await assertFails(getDoc(doc(guest,share)));
    await assertFails(getDocs(collection(guest,'groceryShares')));
    await assertFails(getDoc(doc(guest,finance)));
    await assertFails(getDocs(collection(guest,'groceryShares/'+unshared+'/items')));
    await assertFails(setDoc(doc(guest,'groceryShares/'+unshared+'/items/milk'),groceryItem));
    await assertFails(setDoc(doc(guest,share+'/items/bad'),{...groceryItem,status:'done'}));
    await assertFails(setDoc(doc(guest,share+'/items/bad'),{...groceryItem,name:'x'.repeat(101)}));
    await assertFails(setDoc(doc(guest,share+'/items/bad'),{...groceryItem,owner:'fake'}));
  }
  await assertSucceeds(setDoc(doc(anon,item),groceryItem));
  assert.equal((await assertSucceeds(getDoc(doc(owner,item)))).data().quantity,'2 bottles');
  assert.equal((await assertSucceeds(getDocs(collection(anon,share+'/items')))).size,1);
  await assertFails(updateDoc(doc(anon,item),{status:'done',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(other,item),{status:'done',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(anon,item),{quantity:'3',updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(doc(owner,item))).data().quantity,'3');
  await assertFails(updateDoc(doc(anon,item),{quantity:'',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(anon,item),{quantity:'4',status:'done',updatedAt:serverTimestamp()}));
  const remove=share+'/items/remove';await assertSucceeds(setDoc(doc(anon,remove),groceryItem));await assertSucceeds(deleteDoc(doc(anon,remove)));
  assert.equal((await getDoc(doc(owner,remove))).exists(),false);
  const second=share+'/items/second',alias=share+'/storeAliases/store-costko';
  await assertSucceeds(setDoc(doc(anon,second),{...groceryItem,name:'Bread',store:'Costko'}));
  const move={status:'archived',archiveId:'c'.repeat(32),archivedAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await assertFails(updateDoc(doc(owner,item),move)); // pending cannot be archived
  await assertSucceeds(updateDoc(doc(owner,item),{status:'done',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(owner,second),{status:'done',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(anon,item),move));await assertFails(updateDoc(doc(other,item),move));
  const archived=writeBatch(owner);archived.update(doc(owner,item),move);archived.update(doc(owner,second),move);await assertSucceeds(archived.commit());
  const a=(await getDoc(doc(anon,item))).data(),b=(await getDoc(doc(anon,second))).data();
  assert.equal(a.archiveId,b.archiveId);assert.equal(a.archivedAt.toMillis(),b.archivedAt.toMillis());
  await assertFails(updateDoc(doc(anon,item),{name:'Changed',updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(anon,item)));await assertFails(deleteDoc(doc(owner,item)));
  await assertFails(updateDoc(doc(owner,item),{status:'pending',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(owner,item),{status:'done',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(owner,item),{status:'done',archiveId:deleteField(),archivedAt:deleteField(),updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(doc(owner,item))).data().archiveId,undefined);
  await assertSucceeds(setDoc(doc(owner,alias),{from:'Costko',to:'Costco',updatedAt:serverTimestamp()}));
  assert.equal((await assertSucceeds(getDocs(collection(anon,share+'/storeAliases')))).size,1);
  await assertFails(setDoc(doc(anon,alias),{from:'Costko',to:'Fake',updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(anon,alias)));
  await assertSucceeds(deleteDoc(doc(owner,alias)));
  const saved=share+'/stores/store-publix';
  await assertSucceeds(setDoc(doc(owner,saved),{name:'Publix',updatedAt:serverTimestamp()}));
  await assertSucceeds(getDoc(doc(anon,saved)));
  await assertSucceeds(setDoc(doc(anon,share+'/stores/store-aldi'),{name:'Aldi',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(anon,saved),{name:'Changed',updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(anon,saved)));
  await assertFails(setDoc(doc(anon,'groceryShares/'+unshared+'/stores/store-x'),{name:'X',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(anon,share+'/stores/store-bad'),{name:'',updatedAt:serverTimestamp()}));
  console.log('PASS shared store directory with owner-only rename and guest create/read');
  console.log('PASS Grocery archive batch, restore, protected history, guest edit/delete and owner-only store aliases');
  await assertFails(updateDoc(doc(other,share),{enabled:false,updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(owner,item),{status:'done',updatedAt:serverTimestamp()}));
  assert.equal((await assertSucceeds(getDoc(doc(anon,item)))).data().status,'done');
  await assertSucceeds(updateDoc(doc(owner,item),{status:'not_found',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(owner,item),{status:'pending',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(owner,share),{enabled:false,updatedAt:serverTimestamp()}));
  await assertFails(getDoc(doc(anon,item)));
  await assertFails(getDocs(collection(anon,share+'/items')));
  await assertFails(setDoc(doc(anon,share+'/items/blocked'),groceryItem));
  await assertFails(updateDoc(doc(anon,item),{quantity:'5',updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(anon,item)));
  await assertFails(getDocs(collection(anon,share+'/storeAliases')));
  await assertFails(getDocs(collection(anon,share+'/stores')));
  await assertFails(setDoc(doc(anon,share+'/stores/store-blocked'),{name:'Blocked',updatedAt:serverTimestamp()}));
  await assertSucceeds(getDoc(doc(owner,item)));
  await assertSucceeds(updateDoc(doc(owner,share),{enabled:true,updatedAt:serverTimestamp()}));
  await assertSucceeds(getDoc(doc(anon,item)));
  console.log('PASS Grocery List: owner setup, guest capability, status sync, validation, pause/resume, no finance access, no share discovery');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});


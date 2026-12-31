/* Grocery List — separate collection, no financial data dependencies.
   The guest page uses only the 256-bit link and Firestore's scoped rules. */
(()=>{
'use strict';
const root=document.getElementById('groceryApp');
if(!root)return;
const guest=root.dataset.mode==='guest';
const TOKEN=/^[a-f0-9]{64}$/;
const statuses={pending:'To buy',done:'Done',not_found:'Not found'};
const storesLabel='Any store';
let api,db,uid,token='',items=[],active=false,ready=false,online=false,pending=false,unsubPointer,unsubShare,unsubItems,generation=0,listGeneration=0;
let filter=guest?'all':'pending',storeFilter='';
const text=(el,value)=>{el.textContent=value;return el};
const elem=(tag,value,cls)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e};
const select=(sel)=>root.querySelector(sel);
function message(value,error=false){const e=select('[data-grocery-message]');e.textContent=value;e.classList.toggle('grocery-error',error)}
function errorMessage(error){if(error?.code==='permission-denied')return guest?'This grocery link is unavailable. Ask for an active link.':'Grocery access is not enabled yet. Publish the Grocery List Firestore security rules, then retry.';if(error?.code==='unavailable')return 'Connection unavailable. Please reconnect and try again.';return 'Could not sync the grocery list. Please try again.'}
function setState(value,error=false){text(select('[data-grocery-status]'),value);select('[data-grocery-status]').classList.toggle('grocery-error',error)}
const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6h15.4l-2 9h-12z" fill="currentColor" fill-opacity=".22"/><path d="M3 3h2l2.4 12h12.2l2-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg>';
root.innerHTML=`<div class="grocery-heading"><h2><span class="page-title-icon" aria-hidden="true">${icon}</span>Grocery List</h2><span class="grocery-sync" data-grocery-status role="status">Connecting…</span></div>
${guest?'':'<div class="grocery-share" data-grocery-share hidden><div><strong>Shared shopping list</strong><small data-grocery-share-status>Share a private link with your wife. No finance access.</small></div><div class="grocery-share-actions"><button type="button" class="secondary" data-grocery-copy>Copy link</button><button type="button" class="secondary" data-grocery-toggle>Pause link</button></div></div><div data-grocery-setup hidden class="grocery-setup"><p>Create a private grocery link that works on your wife’s phone. Anyone who has the link can add and view grocery items, but cannot access your finances.</p><button type="button" class="primary" data-grocery-create>Create grocery link</button></div>'}
<div data-grocery-content hidden>
  <div class="grocery-counts" aria-label="List summary"><div><small>To buy</small><strong data-count="pending">0</strong></div><div><small>Urgent</small><strong data-count="urgent">0</strong></div><div><small>Done</small><strong data-count="done">0</strong></div><div><small>Not found</small><strong data-count="not_found">0</strong></div></div>
  <form data-grocery-form class="grocery-add"><h3>Add item</h3><div class="grocery-fields"><label>Item<input name="name" required maxlength="100" placeholder="e.g. Milk" autocomplete="off"></label><label>Quantity<input name="quantity" required maxlength="40" value="1" placeholder="e.g. 2 bottles"></label><label>Store<input name="store" maxlength="100" list="groceryStores" placeholder="Any store" autocomplete="off"><datalist id="groceryStores"></datalist></label><label class="grocery-urgent"><input name="urgent" type="checkbox">Urgent</label><button class="primary" data-grocery-add type="submit">+ Add item</button></div></form>
  <div class="grocery-list-head"><h3>Shopping list</h3><label class="grocery-store-filter">Store <select data-grocery-store><option value="">All stores</option></select></label></div>
  <div class="grocery-filters" aria-label="Filter items">${[['all','All'],...Object.entries(statuses)].map(([key,label])=>`<button class="secondary" data-filter="${key}" type="button" aria-pressed="${filter===key}">${label}</button>`).join('')}</div>
  <div data-grocery-items class="grocery-items"></div>
</div><p class="grocery-message" role="status" aria-live="polite" data-grocery-message></p><button type="button" class="secondary" data-grocery-retry hidden>Retry connection</button>`;
const form=select('[data-grocery-form]');
function toggleControls(){select('[data-grocery-content]').hidden=!ready;const enabled=ready&&online&&!pending;
 for(const c of form.elements)c.disabled=!enabled;
 select('[data-grocery-share]')?.querySelectorAll('button').forEach(b=>b.disabled=!enabled);
 select('[data-grocery-create]')&&(select('[data-grocery-create]').disabled=!online||pending);
 for(const b of root.querySelectorAll('[data-item-action]'))b.disabled=!enabled;
}
function stopList(){listGeneration++;unsubShare?.();unsubItems?.();unsubShare=null;unsubItems=null;items=[];token='';ready=false;active=false;render();if(!guest)select('[data-grocery-share]').hidden=true;}
function showFailure(error){online=false;ready=false;items=[];render();setState('Unavailable',true);message(errorMessage(error),true);select('[data-grocery-retry]').hidden=false;}
function setBusy(value){pending=value;toggleControls()}
function sortItems(a,b){return Number(b.urgent)-Number(a.urgent)||a.name.localeCompare(b.name,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id)}
function render(){
 for(const k of ['pending','done','not_found'])text(select('[data-count="'+k+'"]'),items.filter(i=>i.status===k).length);
 text(select('[data-count="urgent"]'),items.filter(i=>i.status==='pending'&&i.urgent).length);
 const options=[...new Set(items.map(i=>i.store||storesLabel))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
 const dl=select('#groceryStores');dl.replaceChildren(...options.filter(s=>s!==storesLabel).map(s=>{const e=elem('option');e.value=s;return e}));
 const sf=select('[data-grocery-store]');if(storeFilter&&!options.includes(storeFilter))storeFilter='';
 sf.replaceChildren(new Option('All stores',''),...options.map(s=>new Option(s,s)));sf.value=storeFilter;
 root.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 const host=select('[data-grocery-items]');host.replaceChildren();
 const visible=items.filter(i=>(filter==='all'||i.status===filter)&&(!storeFilter||(i.store||storesLabel)===storeFilter));
 if(visible.length===0){host.append(elem('p',items.length?'No items match these filters.':'No grocery items yet.','grocery-empty'));toggleControls();return}
 const groups=new Map();for(const item of visible){const key=item.store||storesLabel;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item)}
 const order=[...groups].sort(([a,x],[b,y])=>Number(y.some(i=>i.urgent&&i.status==='pending'))-Number(x.some(i=>i.urgent&&i.status==='pending'))||a.localeCompare(b));
 for(const [store,group] of order){
  const section=elem('section',undefined,'grocery-store-group');const h=elem('div',undefined,'grocery-store-heading');h.append(elem('h4',store),elem('span',String(group.length)));section.append(h);
  for(const item of group.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||sortItems(a,b))){
   const row=elem('div',undefined,'grocery-item');row.dataset.status=item.status;
   const info=elem('div',undefined,'grocery-item-info');const title=elem('div',undefined,'grocery-item-title');title.append(elem('strong',item.name));if(item.urgent&&item.status==='pending')title.append(elem('span','Urgent','grocery-badge urgent'));
   const meta=elem('div',undefined,'grocery-item-meta');meta.append(elem('span','Qty: '+item.quantity),elem('span',statuses[item.status]||'To buy','grocery-badge '+item.status));info.append(title,meta);row.append(info);
   if(!guest){const actions=elem('div',undefined,'grocery-item-actions');const addAction=(status,label)=>{const b=elem('button',label,'secondary '+status);b.type='button';b.dataset.itemAction=status;b.onclick=()=>changeStatus(item.id,status);actions.append(b)};
    if(item.status==='pending'){addAction('done','✓ Done');addAction('not_found','Not found')}else addAction('pending','↶ To buy');row.append(actions);}
   section.append(row);
  }host.append(section);
 }toggleControls();
}
function updateShare(){if(guest)return;select('[data-grocery-share]').hidden=!token;const label=select('[data-grocery-share-status]');text(label,active?'Link active · Anyone with it can add and view grocery items.':'Link paused · Your list is still available to you.');text(select('[data-grocery-toggle]'),active?'Pause link':'Resume link');}
function listenList(id){
 stopList();if(!TOKEN.test(id)){showFailure({code:'permission-denied'});return}
 token=id;const stamp=listGeneration;
 if(!guest){select('[data-grocery-setup]').hidden=true;unsubShare=api.onSnapshot(api.doc(db,'groceryShares',id),{includeMetadataChanges:true},snap=>{if(stamp!==listGeneration)return;if(!snap.exists()){if(!snap.metadata.fromCache)showFailure({code:'permission-denied'});return}active=snap.data().enabled===true;updateShare();},error=>{if(stamp===listGeneration)showFailure(error)})}
 const collection=api.collection(db,'groceryShares',id,'items');
 unsubItems=api.onSnapshot(collection,{includeMetadataChanges:true},snap=>{if(stamp!==listGeneration)return;items=snap.docs.map(d=>({id:d.id,...d.data()}));ready=!snap.metadata.fromCache||ready;online=!snap.metadata.fromCache&&navigator.onLine!==false;setState(online?'Synced':'Connecting…');select('[data-grocery-retry]').hidden=true;render()},error=>{if(stamp===listGeneration)showFailure(error)});
}
function connect(next,fb,firestore){if(guest)return;generation++;const stamp=generation;unsubPointer?.();unsubPointer=null;stopList();uid=next?.uid;api=fb;db=firestore;pending=false;online=false;select('[data-grocery-setup]').hidden=true;select('[data-grocery-retry]').hidden=true;message('');
 if(!uid||!api||!db){setState('Sign in to sync');return}
 setState('Connecting…');
 const ref=api.doc(db,'users',uid,'grocery','access');
 unsubPointer=api.onSnapshot(ref,{includeMetadataChanges:true},snap=>{if(stamp!==generation)return;
  if(snap.exists()){const id=snap.data().shareId;if(id!==token||!unsubItems)listenList(id)}
  else if(!snap.metadata.fromCache){stopList();online=navigator.onLine!==false;select('[data-grocery-setup]').hidden=false;setState('Ready to set up');toggleControls()}
 },error=>{if(stamp===generation)showFailure(error)});
}
function connectGuest(fb,firestore){api=fb;db=firestore;const id=location.hash.slice(1);if(!TOKEN.test(id)){setState('Invite required',true);message('Open the private Grocery List link shared with you.',true);return}setState('Connecting…');listenList(id)}
async function createLink(){
 if(guest||!uid||!online||pending)return;
 const owner=uid,stamp=generation;setBusy(true);message('Creating grocery link…');
 try{const rand=crypto.getRandomValues(new Uint8Array(32));const id=Array.from(rand,b=>b.toString(16).padStart(2,'0')).join('');
  const ptr=api.doc(db,'users',owner,'grocery','access'),share=api.doc(db,'groceryShares',id);
  await api.runTransaction(db,async tx=>{const existing=await tx.get(ptr);if(existing.exists())return;tx.set(share,{owner,enabled:true,createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});tx.set(ptr,{shareId:id,createdAt:api.serverTimestamp()})});
  if(stamp===generation)message('Grocery link ready. Copy it to share.');
 }catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
const link=()=>new URL('/grocery/#'+token,location.origin).href;
async function copyLink(){if(!TOKEN.test(token))return;const url=link();try{await navigator.clipboard.writeText(url);message('Link copied. Send it to your wife.')}catch{prompt('Copy your grocery link:',url)}}
async function toggleLink(){if(!uid||!ready||!online||pending)return;const stamp=generation,id=token,value=!active;
 if(!value&&!confirm('Pause the grocery link? Your wife will not be able to view or add items until you resume it.'))return;
 setBusy(true);try{await api.updateDoc(api.doc(db,'groceryShares',id),{enabled:value,updatedAt:api.serverTimestamp()});if(stamp===generation)message(value?'Grocery link resumed.':'Grocery link paused.') }catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function addItem(event){event.preventDefault();if(!ready||!online||pending||!TOKEN.test(token))return;
 const v=new FormData(form);const name=String(v.get('name')||'').trim(),quantity=String(v.get('quantity')||'').trim(),store=String(v.get('store')||'').trim();
 if(!name||!quantity){message('Enter the item and quantity.',true);return}
 const stamp=generation,id=token,urgent=v.has('urgent');setBusy(true);message('Adding item…');
 try{await api.addDoc(api.collection(db,'groceryShares',id,'items'),{name,quantity,store,urgent,status:'pending',createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});if(stamp===generation&&token===id){const lastStore=store;form.reset();form.elements.store.value=lastStore;filter=guest?'all':'pending';storeFilter='';render();message('Item added.');form.elements.name.focus()}}
 catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function changeStatus(id,status){if(guest||!uid||!ready||!online||pending||!Object.hasOwn(statuses,status))return;const stamp=generation;setBusy(true);
 try{await api.updateDoc(api.doc(db,'groceryShares',token,'items',id),{status,updatedAt:api.serverTimestamp()});if(stamp===generation)message(status==='done'?'Item marked done.':status==='not_found'?'Item marked not found.':'Item returned to shopping list.')}
 catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
form.addEventListener('submit',addItem);
root.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render()});
select('[data-grocery-store]').onchange=e=>{storeFilter=e.target.value;render()};
select('[data-grocery-create]')?.addEventListener('click',createLink);
select('[data-grocery-copy]')?.addEventListener('click',copyLink);
select('[data-grocery-toggle]')?.addEventListener('click',toggleLink);
select('[data-grocery-retry]').onclick=()=>{message('');if(guest)connectGuest(api,db);else connect({uid},api,db)};
window.addEventListener('offline',()=>{online=false;setState('Offline',true);toggleControls()});
window.addEventListener('online',()=>{if(!ready&&api&&db){if(guest)connectGuest(api,db);else connect({uid},api,db)}});
window.groceryList={connect,connectGuest};
if(!guest&&typeof user!=='undefined'&&typeof fb!=='undefined'&&typeof db!=='undefined'){if(window.PFM_TEST_MODE)setState('Grocery sharing unavailable in test mode');else if(fb&&db)connect(user,fb,db)}
})();

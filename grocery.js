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
let filter=guest?'all':'pending',storeFilter='',editId='',aliases=[],unsubAliases,savedStores=[],unsubStores,storesReady=false,storeEdit='';
const selectedStores=new Set();
let primaryId='',ownerLists=[],unsubDirectory,directoryReady=false;
let syncEpoch=0,retryTimer=null,lastRefresh=0,refreshAfterWrite=false,storeSyncFailed=false,aliasSyncFailed=false,itemSyncFailed=false;
const selectedDone=new Set(),openBatches=new Set();
const NEW_STORE='__new_store__';
const regular=i=>['pending','done','not_found'].includes(i.status);
const storeKey=v=>String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function canonicalStore(value){
 const original=String(value||'').trim().replace(/\s+/g,' ');if(!original)return '';
 let result=original,seen=new Set();
 for(let i=0;i<=aliases.length;i++){const key=storeKey(result);if(seen.has(key))break;seen.add(key);const alias=aliases.find(a=>storeKey(a.from)===key);if(!alias)break;result=alias.to}
 return result;
}
function storeNames(){
 const names=new Map();for(const value of [...savedStores.map(a=>a.name),...aliases.map(a=>a.to),...items.map(i=>i.store)]){const name=canonicalStore(value),key=storeKey(name);if(key&&!names.has(key))names.set(key,name)}
 return [...names.values()].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
}
function itemStore(i){const name=canonicalStore(i.store);return storeNames().find(n=>storeKey(n)===storeKey(name))||name||storesLabel}
function storeMatches(i){return !storeFilter||storeKey(itemStore(i))===storeKey(storeFilter)}
function archiveDate(v){const ms=typeof v?.toMillis==='function'?v.toMillis():typeof v==='number'?v:0;return Number.isFinite(ms)?ms:0}
function dateLabel(value){const ms=archiveDate(value);return ms?new Date(ms).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Archiving…'}
const text=(el,value)=>{el.textContent=value;return el};
const elem=(tag,value,cls)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e};
const select=(sel)=>root.querySelector(sel);
function message(value,error=false){const e=select('[data-grocery-message]');e.textContent=value;e.classList.toggle('grocery-error',error)}
function errorMessage(error){if(error?.code==='permission-denied')return guest?'This grocery link is unavailable. Ask for an active link.':'Grocery access is not enabled yet. Publish the Grocery List Firestore security rules, then retry.';if(error?.code==='unavailable')return 'Connection unavailable. Please reconnect and try again.';return 'Could not sync the grocery list. Please try again.'}
function setState(value,error=false){text(select('[data-grocery-status]'),value);select('[data-grocery-status]').classList.toggle('grocery-error',error)}
const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6h15.4l-2 9h-12z" fill="currentColor" fill-opacity=".22"/><path d="M3 3h2l2.4 12h12.2l2-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg>';
root.innerHTML=`<div class="grocery-heading"><h2><span class="page-title-icon" aria-hidden="true">${icon}</span>Grocery List</h2><span class="grocery-sync" data-grocery-status role="status">Connecting…</span></div>
${guest?'':'<section class="grocery-list-manager" data-list-manager hidden><div class="grocery-list-manager-top"><label>Grocery list<select data-list-choice></select></label><form data-list-rename><label>List name<input name="name" maxlength="80" required></label><button type="submit" class="secondary">Rename</button></form></div><form data-list-create><label>New list name<input name="name" maxlength="80" required placeholder="e.g. Family, neighbor"></label><button type="submit" class="primary">+ Create list</button></form><p data-list-message role="status" aria-live="polite"></p></section><div class="grocery-share" data-grocery-share hidden><div><strong>Shared shopping list</strong><small data-grocery-share-status>Share this list ID or link. No finance access.</small></div><div class="grocery-share-actions"><button type="button" class="secondary" data-grocery-copy-id>Copy list ID</button><button type="button" class="secondary" data-grocery-copy>Copy link</button><button type="button" class="secondary" data-grocery-toggle>Pause link</button></div></div><div data-grocery-setup hidden class="grocery-setup"><p>Create a private grocery list that works on the recipient’s phone. Anyone who has the link can add and view grocery items, but cannot access your finances.</p><button type="button" class="primary" data-grocery-create>Create grocery link</button></div>'}
<div data-grocery-content hidden>
  <div class="grocery-counts" aria-label="List summary"><div><small>To buy</small><strong data-count="pending">0</strong></div><div><small>Urgent</small><strong data-count="urgent">0</strong></div><div><small>Done</small><strong data-count="done">0</strong></div><div><small>Not found</small><strong data-count="not_found">0</strong></div></div>
  <form data-grocery-form class="grocery-add"><h3 data-grocery-form-title>Add item</h3><div class="grocery-fields"><label>Item<input name="name" required maxlength="100" placeholder="e.g. Milk" autocomplete="off"></label><label>Quantity<input name="quantity" required maxlength="40" value="1" placeholder="e.g. 2 bottles"></label><label>Store<select name="store" data-grocery-store-choice><option value="">Any store</option><option value="__new_store__">+ Add new store</option></select></label><label data-new-store-wrap hidden>New store name<input name="newStore" maxlength="100" placeholder="e.g. Costco" autocomplete="off"></label><label class="grocery-urgent"><input name="urgent" type="checkbox">Urgent</label><button class="primary" data-grocery-add type="submit">+ Add item</button><button class="secondary" data-cancel-edit type="button" hidden>Cancel edit</button></div></form>
  <div class="grocery-list-head"><h3>Shopping list</h3><label class="grocery-store-filter">Store <select data-grocery-store><option value="">All stores</option></select></label></div>
  <div class="grocery-filters" aria-label="Filter items">${[['all','All'],...Object.entries(statuses)].map(([key,label])=>`<button class="secondary" data-filter="${key}" type="button" aria-pressed="${filter===key}">${label}</button>`).join('')}</div>
  ${guest?'':'<div class="grocery-archive-tools" data-archive-tools hidden><label><input type="checkbox" data-select-all-done> Select all shown</label><button class="primary" type="button" data-archive-selected>Archive selected (0)</button></div>'}
  ${guest?'':'<div class="grocery-archive-tools" data-not-found-tools hidden><button class="secondary" type="button" data-return-not-found>Return all shown to To buy</button></div>'}
  <div data-grocery-items class="grocery-items"></div>
  <details class="grocery-archive" data-archive><summary>Archive <span data-archive-count></span></summary><div data-archive-lists></div></details>
  ${guest?'':'<details class="grocery-archive grocery-merge"><summary>Manage store names <span data-store-count></span></summary><form data-store-add><label>New store name<input name="name" required maxlength="100" placeholder="e.g. Costco"></label><button class="primary" type="submit">+ Add store</button></form><div data-store-directory></div><form data-merge-form><label>Keep store name<select name="to" required></select></label><button type="submit" class="primary" data-merge-submit>Merge selected</button><small>Select stores above, then choose the name to keep.</small></form><div data-alias-list></div><p data-store-message role="status" aria-live="polite"></p></details>'}
</div><p class="grocery-message" role="status" aria-live="polite" data-grocery-message></p><button type="button" class="secondary" data-grocery-retry hidden>Retry connection</button>`;
const form=select('[data-grocery-form]');
function toggleControls(){select('[data-grocery-content]').hidden=!ready;const enabled=ready&&online&&!pending;
 for(const c of form.elements)c.disabled=!enabled;
 select('[data-grocery-share]')?.querySelectorAll('button').forEach(b=>b.disabled=!enabled);
 select('[data-grocery-create]')&&(select('[data-grocery-create]').disabled=!online||pending);
 for(const b of root.querySelectorAll('[data-item-action],[data-guest-action],[data-merge-action],[data-merge-form] button,[data-return-not-found]'))b.disabled=!enabled;
 for(const b of root.querySelectorAll('[data-done-check],[data-select-all-done]'))b.disabled=!enabled;
 if(select('[data-merge-form]'))for(const field of select('[data-merge-form]').elements)field.disabled=!enabled;
 for(const el of root.querySelectorAll('[data-store-add] input,[data-store-add] button,[data-store-directory] input,[data-store-directory] button'))el.disabled=!enabled;
 if(!guest){for(const el of select('[data-store-add]').elements)el.disabled=!enabled||!storesReady;updateMergeControls()}

 updateArchiveControls();
 if(!guest)updateListManagerControls();
 if(!guest){const count=items.filter(i=>i.status==='not_found'&&storeMatches(i)).length;const tools=select('[data-not-found-tools]');tools.hidden=filter!=='not_found'||!count;select('[data-return-not-found]').textContent='Return all shown to To buy ('+count+')';}
}
function stopList(){listGeneration++;syncEpoch++;clearTimeout(retryTimer);retryTimer=null;lastRefresh=0;refreshAfterWrite=false;storeSyncFailed=aliasSyncFailed=itemSyncFailed=false;unsubShare?.();unsubItems?.();unsubAliases?.();unsubStores?.();unsubShare=null;unsubItems=null;unsubAliases=null;unsubStores=null;items=[];aliases=[];savedStores=[];storesReady=false;selectedStores.clear();storeEdit='';selectedDone.clear();editId='';resetForm();token='';ready=false;active=false;openBatches.clear();storeFilter='';filter=guest?'all':'pending';render();if(!guest)select('[data-grocery-share]').hidden=true;}
function showFailure(error){online=false;ready=false;items=[];render();setState('Unavailable',true);message(errorMessage(error),true);select('[data-grocery-retry]').hidden=false;}
function setBusy(value){pending=value;toggleControls();if(!value&&refreshAfterWrite){refreshAfterWrite=false;refreshList(true)}}
function sortItems(a,b){return Number(b.urgent)-Number(a.urgent)||a.name.localeCompare(b.name,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id)}
function updateArchiveControls(){
 if(guest)return;
 const tools=select('[data-archive-tools]'),button=select('[data-archive-selected]'),all=select('[data-select-all-done]');
 const visibleDone=items.filter(i=>i.status==='done'&&storeMatches(i));
 tools.hidden=filter!=='done'||!visibleDone.length;all.checked=visibleDone.length>0&&visibleDone.every(i=>selectedDone.has(i.id));all.indeterminate=visibleDone.some(i=>selectedDone.has(i.id))&&!all.checked;
 button.textContent='Archive selected ('+selectedDone.size+')';button.disabled=!ready||!online||pending||!selectedDone.size;
 for(const box of root.querySelectorAll('[data-done-check]'))box.checked=selectedDone.has(box.value);
}
function resetForm(){
 editId='';form.reset();select('[data-grocery-form-title]').textContent='Add item';select('[data-grocery-add]').textContent='+ Add item';select('[data-cancel-edit]').hidden=true;setNewStore();
}
function setNewStore(){const add=form.elements.store.value===NEW_STORE;select('[data-new-store-wrap]').hidden=!add;form.elements.newStore.required=add;}
function updateStoreSelectors(){
 const names=storeNames(),choice=form.elements.store,old=choice.value,oldNew=form.elements.newStore.value;
 choice.replaceChildren(new Option(storesLabel,''),...names.map(n=>new Option(n,n)),new Option('+ Add new store',NEW_STORE));
 const chosen=names.find(n=>storeKey(n)===storeKey(canonicalStore(old)));
 choice.value=old===NEW_STORE?NEW_STORE:chosen||'';form.elements.newStore.value=oldNew;setNewStore();
 const sf=select('[data-grocery-store]'),activeNames=[...new Set(items.filter(regular).map(itemStore))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
 if(storeFilter&&!activeNames.includes(storeFilter))storeFilter=activeNames.find(n=>storeKey(n)===storeKey(canonicalStore(storeFilter)))||'';
 sf.replaceChildren(new Option('All stores',''),...activeNames.map(n=>new Option(n,n)));sf.value=storeFilter;
 if(!guest)renderStoreDirectory(names);
}
function storeMessage(value,error=false){const el=select('[data-store-message]');if(el){el.textContent=value;el.classList.toggle('grocery-error',error)}}
function updateMergeControls(){
 const f=select('[data-merge-form]');if(!f)return;
 const n=[...selectedStores].filter(name=>storeKey(name)!==storeKey(f.elements.to.value)).length;
 const btn=select('[data-merge-submit]');btn.textContent='Merge selected ('+n+')';btn.disabled=!ready||!online||pending||!f.elements.to.value||!n;
}
function renderStoreDirectory(names){
 const host=select('[data-store-directory]'),f=select('[data-merge-form]'),target=f.elements.to.value;
 // Keep typed edits and checkbox selections across realtime snapshots.
 const oldInput=host.querySelector('[data-store-rename-input]'),draft=oldInput?.value;
 for(const name of [...selectedStores])if(!names.includes(name))selectedStores.delete(name);
 text(select('[data-store-count]'),' · '+names.length);
 host.replaceChildren();
 if(!names.length)host.append(elem('p','No stores yet. Add a store above.','grocery-empty'));
 for(const name of names){
  const row=elem('div',undefined,'grocery-directory-row'),check=elem('input');check.type='checkbox';check.checked=selectedStores.has(name);check.dataset.storeSelect='';check.value=name;check.setAttribute('aria-label','Select '+name+' for merge');check.onchange=()=>{if(check.checked)selectedStores.add(name);else selectedStores.delete(name);updateMergeControls()};row.append(check);
  if(storeEdit===name){
   const input=elem('input');input.value=draft??name;input.maxLength=100;input.dataset.storeRenameInput='';input.setAttribute('aria-label','New name for '+name);
   const save=elem('button','Save','primary');save.type='button';save.onclick=()=>renameStore(name,input.value);
   const cancel=elem('button','Cancel','secondary');cancel.type='button';cancel.onclick=()=>{storeEdit='';render()};row.append(input,save,cancel);
  }else{
   const info=elem('div',undefined,'grocery-directory-name');info.append(elem('strong',name));const count=items.filter(i=>storeKey(canonicalStore(i.store))===storeKey(name)).length;info.append(elem('small',count?count+' '+(count===1?'item':'items'):'Saved store'));row.append(info);
   const edit=elem('button','Edit','secondary');edit.type='button';edit.dataset.storeEdit=name;edit.onclick=()=>{storeEdit='';host.querySelector('[data-store-rename-input]')?.remove();storeEdit=name;render();select('[data-store-rename-input]')?.focus()};row.append(edit);
  }host.append(row);
 }
 f.elements.to.replaceChildren(new Option('Select correct name',''),...names.map(n=>new Option(n,n)));if(names.includes(target))f.elements.to.value=target;
 const list=select('[data-alias-list]');list.replaceChildren();
 for(const alias of aliases){const row=elem('div',undefined,'grocery-alias-row');row.append(elem('span',alias.from+' → '+alias.to));const undo=elem('button','Undo name change','secondary');undo.type='button';undo.dataset.mergeAction='undo';undo.onclick=()=>undoMerge(alias);row.append(undo);list.append(row)}
 updateMergeControls();
}
const cleanStore=value=>String(value||'').trim().replace(/\s+/g,' ');
const storeDocId=name=>'store-'+encodeURIComponent(storeKey(name));
const validStore=name=>!!name&&name.length<=100&&name!==NEW_STORE;
function storeRef(name,id=token){return api.doc(db,'groceryShares',id,'stores',storeDocId(name))}
async function saveStore(event){
 event.preventDefault();if(guest||!uid||!ready||!online||pending||!storesReady)return;
 const f=event.target,name=cleanStore(f.elements.name.value);
 if(!validStore(name)){storeMessage('Enter a valid store name.',true);return}
 if(storeNames().some(n=>storeKey(n)===storeKey(canonicalStore(name)))){storeMessage('This store already exists.',true);return}
 const stamp=generation;setBusy(true);
 try{await api.setDoc(storeRef(name),{name,updatedAt:api.serverTimestamp()});if(stamp===generation){f.reset();storeMessage('Store added. It is available in both apps.')}}
 catch(error){if(stamp===generation)storeMessage(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function renameStore(from,raw){
 if(guest||!uid||!ready||!online||pending)return;
 const to=cleanStore(raw);if(!validStore(to)){storeMessage('Enter a valid store name.',true);return}if(from===to){storeEdit='';render();return}
 const existing=storeNames().find(n=>storeKey(n)===storeKey(canonicalStore(to)));
 if(existing&&storeKey(existing)!==storeKey(from)){storeMessage('That name already exists. Select the stores and use Merge selected.',true);return}
 if(!confirm('Rename "'+from+'" to "'+to+'" in all lists, including archives?'))return;
 const stamp=generation;setBusy(true);
 try{
  const batch=api.writeBatch(db),oldAlias=aliases.find(a=>storeKey(a.from)===storeKey(to));
  // Renaming back to a previous spelling must not create an alias cycle.
  if(oldAlias&&storeKey(from)!==storeKey(to))batch.delete(api.doc(db,'groceryShares',token,'storeAliases',oldAlias.id));
  batch.set(api.doc(db,'groceryShares',token,'storeAliases',storeDocId(from)),{from,to,updatedAt:api.serverTimestamp()});
  // The alias itself retains the new name, including for a previously unused saved store.
  await batch.commit();if(stamp===generation){storeEdit='';selectedStores.clear();render();storeMessage('Store renamed in all lists, including archives.')}
 }catch(error){if(stamp===generation)storeMessage(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}

function appendItem(section,item,{archived=false}={}){
 const row=elem('div',undefined,'grocery-item');row.dataset.status=item.status;
 if(!guest&&!archived&&filter==='done'&&item.status==='done'){const box=elem('input');box.type='checkbox';box.value=item.id;box.dataset.doneCheck='';box.setAttribute('aria-label','Select '+item.name+' for archive');box.checked=selectedDone.has(item.id);box.onchange=()=>{if(box.checked)selectedDone.add(item.id);else selectedDone.delete(item.id);updateArchiveControls()};row.append(box)}
 const info=elem('div',undefined,'grocery-item-info'),title=elem('div',undefined,'grocery-item-title');title.append(elem('strong',item.name));if(item.urgent&&item.status==='pending')title.append(elem('span','Urgent','grocery-badge urgent'));
 const meta=elem('div',undefined,'grocery-item-meta');meta.append(elem('span','Qty: '+item.quantity),elem('span',archived?itemStore(item):statuses[item.status]||'To buy','grocery-badge '+item.status));info.append(title,meta);row.append(info);
 if(!guest){const actions=elem('div',undefined,'grocery-item-actions');const addAction=(status,label)=>{const b=elem('button',label,'secondary '+status);b.type='button';b.dataset.itemAction=status;b.onclick=()=>changeStatus(item.id,status);actions.append(b)};
  if(archived)addAction('restore','Restore to Done');else if(item.status==='pending'){addAction('done','✓ Done');addAction('not_found','Not found')}else addAction('pending',item.status==='not_found'?'Move back to To buy':'↶ To buy');row.append(actions);
 }else if(!archived){const actions=elem('div',undefined,'grocery-item-actions');for(const [key,label,fn] of [['edit','Edit',()=>beginEdit(item)],['delete','Delete',()=>deleteItem(item)]]){const b=elem('button',label,'secondary '+key);b.type='button';b.dataset.guestAction=key;b.onclick=fn;actions.append(b)}row.append(actions)}
 section.append(row);
}
function renderArchive(){
 const archive=items.filter(i=>i.status==='archived'),groups=new Map();
 for(const i of archive){const id=i.archiveId||'legacy';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(i)}
 text(select('[data-archive-count]'),archive.length?' · '+groups.size+' '+(groups.size===1?'list':'lists')+' · '+archive.length+' '+(archive.length===1?'item':'items'):' · Empty');
 const host=select('[data-archive-lists]');host.replaceChildren();
 if(!groups.size){host.append(elem('p','No archived lists yet.','grocery-empty'));return}
 const sorted=[...groups].sort((a,b)=>archiveDate(b[1][0].archivedAt)-archiveDate(a[1][0].archivedAt)||b[0].localeCompare(a[0]));
 for(const [id,group] of sorted){
  const details=elem('details',undefined,'grocery-archive-batch');details.dataset.archiveId=id;details.open=openBatches.has(id);
  const summary=elem('summary');summary.append(elem('span',dateLabel(group[0].archivedAt)),elem('span',group.length+' '+(group.length===1?'item':'items'),'grocery-archive-size'));details.append(summary);
  details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open)openBatches.add(id);else openBatches.delete(id)});
  for(const item of group.sort((a,b)=>itemStore(a).localeCompare(itemStore(b))||sortItems(a,b)))appendItem(details,item,{archived:true});host.append(details);
 }
}
function render(){
 const activeItems=items.filter(regular);
 for(const id of [...selectedDone])if(!activeItems.some(i=>i.id===id&&i.status==='done'&&storeMatches(i)))selectedDone.delete(id);
 if(editId&&!activeItems.some(i=>i.id===editId)){resetForm();message('The item is no longer on the active list.',true)}
 for(const k of ['pending','done','not_found'])text(select('[data-count="'+k+'"]'),activeItems.filter(i=>i.status===k).length);
 text(select('[data-count="urgent"]'),activeItems.filter(i=>i.status==='pending'&&i.urgent).length);
 updateStoreSelectors();
 root.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 const host=select('[data-grocery-items]');host.replaceChildren();
 const visible=activeItems.filter(i=>(filter==='all'||i.status===filter)&&storeMatches(i));
 if(!visible.length)host.append(elem('p',activeItems.length?'No items match these filters.':'No grocery items yet.','grocery-empty'));
 const groups=new Map();for(const item of visible){const key=itemStore(item);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item)}
 const order=[...groups].sort(([a,x],[b,y])=>Number(y.some(i=>i.urgent&&i.status==='pending'))-Number(x.some(i=>i.urgent&&i.status==='pending'))||a.localeCompare(b));
 for(const [store,group] of order){
  const section=elem('section',undefined,'grocery-store-group'),h=elem('div',undefined,'grocery-store-heading');h.append(elem('h4',store),elem('span',String(group.length)));section.append(h);
  for(const item of group.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||sortItems(a,b)))appendItem(section,item);host.append(section);
 }
 renderArchive();toggleControls();
}
function updateShare(){if(guest)return;select('[data-grocery-share]').hidden=!token;const label=select('[data-grocery-share-status]');text(label,active?'Link active · Anyone with it can add and view grocery items.':'Link paused · Your list is still available to you.');text(select('[data-grocery-toggle]'),active?'Pause link':'Resume link');}
function listenList(id){
 stopList();if(!TOKEN.test(id)){showFailure({code:'permission-denied'});return}
 token=id;online=false;const stamp=listGeneration;if(!guest)renderListManager();
 if(!guest){select('[data-grocery-setup]').hidden=true;unsubShare=api.onSnapshot(api.doc(db,'groceryShares',id),{includeMetadataChanges:true},snap=>{if(stamp!==listGeneration)return;if(!snap.exists()){if(!snap.metadata.fromCache)showFailure({code:'permission-denied'});return}active=snap.data().enabled===true;updateShare();},error=>{if(stamp===listGeneration)showFailure(error)})}
 subscribeData(id);
}
function updateSyncState(){
 const failed=storeSyncFailed||aliasSyncFailed||itemSyncFailed;
 select('[data-grocery-retry]').hidden=!failed;
 if(itemSyncFailed)return;
 if(!online){setState(navigator.onLine===false?'Offline':'Connecting…');return}
 setState(failed?'Store sync retrying…':'Synced',failed);
}
function scheduleSyncRetry(){
 if(retryTimer||!TOKEN.test(token))return;
 retryTimer=setTimeout(()=>{retryTimer=null;if(document.visibilityState!=='hidden'&&navigator.onLine!==false)refreshList(true)},15000);
}
function subscribeData(id){
 const stamp=listGeneration,epoch=++syncEpoch,valid=()=>stamp===listGeneration&&epoch===syncEpoch;
 unsubAliases?.();unsubStores?.();unsubItems?.();
 unsubAliases=api.onSnapshot(api.collection(db,'groceryShares',id,'storeAliases'),{includeMetadataChanges:true},snap=>{if(!valid())return;if(!snap.metadata.fromCache){aliasSyncFailed=false;aliases=snap.docs.map(d=>({id:d.id,...d.data()}));render();updateSyncState()}},error=>{if(!valid())return;aliasSyncFailed=true;if(error?.code==='permission-denied')aliases=[];render();updateSyncState();scheduleSyncRetry()});
 unsubStores=api.onSnapshot(api.collection(db,'groceryShares',id,'stores'),{includeMetadataChanges:true},snap=>{if(!valid())return;if(!snap.metadata.fromCache){storeSyncFailed=false;storesReady=true;savedStores=snap.docs.map(d=>({id:d.id,...d.data()}));render();updateSyncState()}},error=>{if(!valid())return;storeSyncFailed=true;storesReady=false;if(error?.code==='permission-denied')savedStores=[];render();updateSyncState();scheduleSyncRetry()});
 unsubItems=api.onSnapshot(api.collection(db,'groceryShares',id,'items'),{includeMetadataChanges:true},snap=>{if(!valid())return;
  if(snap.metadata.fromCache){if(!ready){online=false;setState('Connecting…');toggleControls()}return}
  const recovered=itemSyncFailed;itemSyncFailed=false;items=snap.docs.map(d=>({id:d.id,...d.data()}));ready=true;online=navigator.onLine!==false;if(recovered)message('');render();updateSyncState();
 },error=>{if(!valid())return;itemSyncFailed=true;showFailure(error);scheduleSyncRetry()});
}
function refreshList(force=false){
 if(!api||!db||!TOKEN.test(token)||navigator.onLine===false||document.visibilityState==='hidden')return;
 if(pending){refreshAfterWrite=true;return}
 const now=Date.now();if(!force&&now-lastRefresh<1000)return;lastRefresh=now;
 clearTimeout(retryTimer);retryTimer=null;
 // Renew the listeners without rebuilding the form, changing the private link, or discarding drafts.
 subscribeData(token);
}


function listMessage(value,error=false){const el=select('[data-list-message]');if(el){el.textContent=value;el.classList.toggle('grocery-error',error)}}
function listChoices(){
 const byId=new Map();if(TOKEN.test(primaryId))byId.set(primaryId,{id:primaryId,name:'Original list'});
 for(const entry of ownerLists)if(TOKEN.test(entry.id))byId.set(entry.id,entry);
 return [...byId.values()];
}
function updateListManagerControls(){
 if(guest)return;
 const choice=select('[data-list-choice]');if(!choice)return;choice.disabled=pending||!token;
 for(const el of root.querySelectorAll('[data-list-create] input,[data-list-create] button,[data-list-rename] input,[data-list-rename] button'))el.disabled=pending||!directoryReady||!TOKEN.test(token)||!online;
}
function renderListManager(){
 if(guest)return;
 const manager=select('[data-list-manager]'),choice=select('[data-list-choice]'),rename=select('[data-list-rename]').elements.name,lists=listChoices();
 manager.hidden=!TOKEN.test(primaryId)||!uid;
 choice.replaceChildren(...lists.map(i=>new Option(i.name,i.id)));choice.value=token||primaryId;
 const current=lists.find(i=>i.id===token);
 if(rename.dataset.listId!==token||document.activeElement!==rename){rename.dataset.listId=token;rename.value=current?.name||''}
 updateListManagerControls();
}
function maySwitchList(){
 if(pending)return false;
 const draft=!!(editId||form.elements.name.value.trim()||form.elements.newStore.value.trim()||storeEdit||select('[data-store-add]')?.elements.name.value.trim());
 return !draft||confirm('Switch lists and discard unsaved grocery changes?');
}
function resetOwnerListDrafts(){if(guest)return;select('[data-store-add]')?.reset();select('[data-merge-form]')?.reset();storeMessage('')}
function switchList(id){
 if(guest||id===token)return;
 if(!listChoices().some(i=>i.id===id)||!maySwitchList()){renderListManager();return}
 listMessage('');message('');resetOwnerListDrafts();listenList(id);
}
function validListName(name){return name.length>0&&name.length<=80}
async function createNamedList(event){
 event.preventDefault();if(guest||!uid||!directoryReady||!online||!maySwitchList())return;
 const f=event.target,name=cleanStore(f.elements.name.value);
 if(!validListName(name)){listMessage('Enter a list name.',true);return}
 if(listChoices().some(i=>storeKey(i.name)===storeKey(name))){listMessage('Choose a different list name.',true);return}
 const owner=uid,stamp=generation,id=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 setBusy(true);
 try{
  const batch=api.writeBatch(db);
  batch.set(api.doc(db,'groceryShares',id),{owner,enabled:true,createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});
  batch.set(api.doc(db,'users',owner,'groceryLists',id),{name,createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});
  await batch.commit();
  if(stamp===generation){if(!ownerLists.some(i=>i.id===id))ownerLists.push({id,name});f.reset();message('');resetOwnerListDrafts();listenList(id);listMessage('List created. Copy its List ID to share it.')}
 }catch(error){if(stamp===generation)listMessage(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function renameNamedList(event){
 event.preventDefault();if(guest||!uid||!directoryReady||!online||pending||!TOKEN.test(token))return;
 const name=cleanStore(event.target.elements.name.value),id=token,stamp=generation;
 if(!validListName(name)){listMessage('Enter a list name.',true);return}
 if(listChoices().some(i=>i.id!==id&&storeKey(i.name)===storeKey(name))){listMessage('Choose a different list name.',true);return}
 setBusy(true);
 try{const ref=api.doc(db,'users',uid,'groceryLists',id);
  if(ownerLists.some(i=>i.id===id))await api.updateDoc(ref,{name,updatedAt:api.serverTimestamp()});else await api.setDoc(ref,{name,createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});
  if(stamp===generation){const existing=ownerLists.find(i=>i.id===id);if(existing)existing.name=name;else ownerLists.push({id,name});renderListManager();listMessage('List renamed. Its ID and items are unchanged.')}
 }catch(error){if(stamp===generation)listMessage(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}

function connect(next,fb,firestore){if(guest)return;generation++;const stamp=generation;unsubPointer?.();unsubDirectory?.();unsubPointer=null;unsubDirectory=null;primaryId='';ownerLists=[];directoryReady=false;stopList();uid=next?.uid;api=fb;db=firestore;pending=false;online=false;renderListManager();select('[data-grocery-setup]').hidden=true;select('[data-grocery-retry]').hidden=true;message('');
 if(!uid||!api||!db){setState('Sign in to sync');return}
 setState('Connecting…');
 const ref=api.doc(db,'users',uid,'grocery','access');
 unsubPointer=api.onSnapshot(ref,{includeMetadataChanges:true},snap=>{if(stamp!==generation)return;
  if(snap.exists()){primaryId=snap.data().shareId;if(!token)listenList(primaryId);renderListManager()}
  else if(!snap.metadata.fromCache){stopList();online=navigator.onLine!==false;select('[data-grocery-setup]').hidden=false;setState('Ready to set up');toggleControls()}
 },error=>{if(stamp===generation)showFailure(error)});
 unsubDirectory=api.onSnapshot(api.collection(db,'users',uid,'groceryLists'),{includeMetadataChanges:true},snap=>{if(stamp!==generation||snap.metadata.fromCache)return;directoryReady=true;ownerLists=snap.docs.map(d=>({id:d.id,...d.data()})).filter(d=>TOKEN.test(d.id));renderListManager()},error=>{if(stamp!==generation)return;directoryReady=false;renderListManager();listMessage('Publish the latest Firestore rules to create or rename additional lists.',true)});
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
async function copyListId(){if(!TOKEN.test(token))return;try{await navigator.clipboard.writeText(token);message('List ID copied. Paste it into the Grocery List app.')}catch{prompt('Copy your private Grocery List ID:',token)}}
async function copyLink(){if(!TOKEN.test(token))return;const url=link();try{await navigator.clipboard.writeText(url);message('Link copied. Send it to your recipient.')}catch{prompt('Copy your grocery link:',url)}}
async function toggleLink(){if(!uid||!ready||!online||pending)return;const stamp=generation,id=token,value=!active;
 if(!value&&!confirm('Pause the grocery link? Your wife will not be able to view or add items until you resume it.'))return;
 setBusy(true);try{await api.updateDoc(api.doc(db,'groceryShares',id),{enabled:value,updatedAt:api.serverTimestamp()});if(stamp===generation)message(value?'Grocery link resumed.':'Grocery link paused.') }catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
function beginEdit(item){
 if(!guest||!regular(item)||!ready||!online||pending)return;
 editId=item.id;form.elements.name.value=item.name;form.elements.quantity.value=item.quantity;form.elements.urgent.checked=item.urgent;
 form.elements.store.value=item.store?storeNames().find(n=>storeKey(n)===storeKey(canonicalStore(item.store)))||'':'';setNewStore();
 select('[data-grocery-form-title]').textContent='Edit item';select('[data-grocery-add]').textContent='Save changes';select('[data-cancel-edit]').hidden=false;form.scrollIntoView({behavior:'smooth',block:'start'});form.elements.name.focus();
}
function featureError(error){return error?.code==='permission-denied'?'This action was denied. Publish the latest grocery security rules if you have not already done so, then retry.':errorMessage(error)}
async function addItem(event){event.preventDefault();if(!ready||!online||pending||!TOKEN.test(token))return;
 const v=new FormData(form),name=String(v.get('name')||'').trim(),quantity=String(v.get('quantity')||'').trim(),choice=String(v.get('store')||'');
 const typed=choice===NEW_STORE?String(v.get('newStore')||'').trim().replace(/\s+/g,' '):choice;
 const store=storeNames().find(n=>storeKey(n)===storeKey(canonicalStore(typed)))||canonicalStore(typed);
 if(!name||!quantity||(choice===NEW_STORE&&!store)){message('Enter the item, quantity and store name.',true);return}
 const stamp=generation,id=token,editing=editId,urgent=v.has('urgent');setBusy(true);message(editing?'Saving changes…':'Adding item…');
 try{
  for(const used of new Set([store,editing?canonicalStore(items.find(i=>i.id===editing)?.store):''])){if(used&&storesReady&&!savedStores.some(n=>storeKey(n.name)===storeKey(used))){try{await api.setDoc(storeRef(used,id),{name:used,updatedAt:api.serverTimestamp()})}catch{/* Item writes remain available even before the new rules are published. */}}}
  if(editing){await api.updateDoc(api.doc(db,'groceryShares',id,'items',editing),{name,quantity,store,urgent,updatedAt:api.serverTimestamp()})}
  else await api.addDoc(api.collection(db,'groceryShares',id,'items'),{name,quantity,store,urgent,status:'pending',createdAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});
  if(stamp===generation&&token===id){resetForm();filter=guest?'all':'pending';storeFilter='';render();form.elements.store.value=store;setNewStore();message(editing?'Item updated.':'Item added.')}
 }catch(error){if(stamp===generation)message(editing?featureError(error):errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function deleteItem(item){
 if(!guest||!regular(item)||!online||!ready||pending||!confirm('Delete '+item.name+' from the grocery list?'))return;
 const stamp=generation;setBusy(true);try{const name=canonicalStore(item.store);if(name&&storesReady&&!savedStores.some(n=>storeKey(n.name)===storeKey(name))){try{await api.setDoc(storeRef(name),{name,updatedAt:api.serverTimestamp()})}catch{}}await api.deleteDoc(api.doc(db,'groceryShares',token,'items',item.id));if(stamp===generation)message('Item deleted.')}catch(error){if(stamp===generation)message(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function changeStatus(id,status){
 const item=items.find(i=>i.id===id);
 if(guest||!uid||!ready||!online||pending||!item||!(status==='restore'?item.status==='archived':regular(item)&&Object.hasOwn(statuses,status)))return;
 const stamp=generation;setBusy(true);
 try{const update=status==='restore'?{status:'done',archiveId:api.deleteField(),archivedAt:api.deleteField(),updatedAt:api.serverTimestamp()}:{status,updatedAt:api.serverTimestamp()};await api.updateDoc(api.doc(db,'groceryShares',token,'items',id),update);if(stamp===generation)message(status==='restore'?'Item restored to Done.':status==='done'?'Item marked done.':status==='not_found'?'Item marked not found.':'Item returned to shopping list.')}
 catch(error){if(stamp===generation)message(status==='restore'?featureError(error):errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function returnNotFound(){
 if(guest||!uid||!ready||!online||pending||filter!=='not_found')return;
 const chosen=items.filter(i=>i.status==='not_found'&&storeMatches(i));
 if(!chosen.length)return;if(chosen.length>400){message('Return up to 400 items at a time. Choose a store to narrow the list.',true);return}
 if(!confirm('Move '+chosen.length+' not found '+(chosen.length===1?'item':'items')+' back to To buy?'))return;
 const stamp=generation,id=token;setBusy(true);
 try{const batch=api.writeBatch(db);for(const item of chosen)batch.update(api.doc(db,'groceryShares',id,'items',item.id),{status:'pending',updatedAt:api.serverTimestamp()});await batch.commit();if(stamp===generation&&token===id){message('Returned '+chosen.length+' '+(chosen.length===1?'item':'items')+' to To buy.');filter='pending';render()}}
 catch(error){if(stamp===generation)message(errorMessage(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function archiveSelected(){
 if(guest||!uid||!ready||!online||pending||filter!=='done')return;
 const chosen=items.filter(i=>i.status==='done'&&selectedDone.has(i.id)&&storeMatches(i));
 if(!chosen.length)return;if(chosen.length>400){message('Select at most 400 completed items per dated list.',true);return}
 const stamp=generation,id=token,archiveId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 setBusy(true);message('Archiving '+chosen.length+' items…');
 try{const batch=api.writeBatch(db);for(const item of chosen)batch.update(api.doc(db,'groceryShares',id,'items',item.id),{status:'archived',archiveId,archivedAt:api.serverTimestamp(),updatedAt:api.serverTimestamp()});await batch.commit();if(stamp===generation&&token===id){selectedDone.clear();render();message('Archived '+chosen.length+' '+(chosen.length===1?'item':'items')+' in one dated list.')}}
 catch(error){if(stamp===generation)message(featureError(error)+' No selected items were moved by this batch.',true)}finally{if(stamp===generation)setBusy(false)}
}
async function mergeStores(event){
 event.preventDefault();if(guest||!uid||!ready||!online||pending)return;
 const f=event.target,to=f.elements.to.value,from=[...selectedStores].filter(n=>storeKey(n)!==storeKey(to));
 if(!to||!from.length){storeMessage('Select at least one duplicate and the store name to keep.',true);return}
 if(from.length>400){storeMessage('Select up to 400 stores at a time.',true);return}
 if(!confirm('Merge '+from.join(', ')+' into "'+to+'" in every list, including archives?'))return;
 const stamp=generation;setBusy(true);
 try{const batch=api.writeBatch(db);for(const name of from)batch.set(api.doc(db,'groceryShares',token,'storeAliases',storeDocId(name)),{from:name,to,updatedAt:api.serverTimestamp()});await batch.commit();if(stamp===generation){selectedStores.clear();f.reset();render();storeMessage('Stores merged into '+to+' in all lists, including archives.')}}
 catch(error){if(stamp===generation)storeMessage(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}
async function undoMerge(alias){
 if(guest||!uid||!ready||!online||pending||!confirm('Undo the store name merge?'))return;const stamp=generation;setBusy(true);
 try{await api.deleteDoc(api.doc(db,'groceryShares',token,'storeAliases',alias.id));if(stamp===generation)message('Store name merge undone.')}
 catch(error){if(stamp===generation)message(featureError(error),true)}finally{if(stamp===generation)setBusy(false)}
}
form.addEventListener('submit',addItem);
root.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{if(filter!==b.dataset.filter)selectedDone.clear();filter=b.dataset.filter;render()});
select('[data-grocery-store]').onchange=e=>{storeFilter=e.target.value;selectedDone.clear();render()};
form.elements.store.onchange=setNewStore;
select('[data-cancel-edit]').onclick=()=>resetForm();
select('[data-archive-selected]')?.addEventListener('click',archiveSelected);
select('[data-return-not-found]')?.addEventListener('click',returnNotFound);
select('[data-select-all-done]')?.addEventListener('change',e=>{for(const i of items.filter(i=>i.status==='done'&&storeMatches(i))){if(e.target.checked)selectedDone.add(i.id);else selectedDone.delete(i.id)}updateArchiveControls()});
select('[data-merge-form]')?.addEventListener('submit',mergeStores);
select('[data-merge-form]')?.elements.to.addEventListener('change',updateMergeControls);
select('[data-store-add]')?.addEventListener('submit',saveStore);
select('[data-grocery-create]')?.addEventListener('click',createLink);
select('[data-grocery-copy]')?.addEventListener('click',copyLink);
select('[data-grocery-copy-id]')?.addEventListener('click',copyListId);
select('[data-list-choice]')?.addEventListener('change',e=>switchList(e.target.value));
select('[data-list-create]')?.addEventListener('submit',createNamedList);
select('[data-list-rename]')?.addEventListener('submit',renameNamedList);
select('[data-grocery-toggle]')?.addEventListener('click',toggleLink);
select('[data-grocery-retry]').onclick=()=>{if(TOKEN.test(token))refreshList(true);else{message('');if(guest)connectGuest(api,db);else connect({uid},api,db)}};
window.addEventListener('offline',()=>{online=false;setState('Offline',true);toggleControls()});
window.addEventListener('online',()=>{if(TOKEN.test(token))refreshList(true);else if(!ready&&api&&db){if(guest)connectGuest(api,db);else connect({uid},api,db)}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshList()});
window.addEventListener('focus',()=>refreshList());
window.addEventListener('pageshow',()=>refreshList());
window.groceryList={connect,connectGuest,updateState:()=>({writing:pending,draft:!!(editId||form.elements.name.value.trim()||form.elements.newStore.value.trim())})};
if(!guest&&typeof user!=='undefined'&&typeof fb!=='undefined'&&typeof db!=='undefined'){if(window.PFM_TEST_MODE)setState('Grocery sharing unavailable in test mode');else if(fb&&db)connect(user,fb,db)}
})();

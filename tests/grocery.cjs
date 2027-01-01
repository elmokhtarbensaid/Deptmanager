const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('grocery.js','utf8'),guest=fs.readFileSync('grocery/index.html','utf8'),rules=fs.readFileSync('firestore.rules','utf8'),sw=fs.readFileSync('service-worker.js','utf8');
assert(html.includes('data-tab="grocery"')&&html.includes('id="groceryApp"')&&html.includes('grocery.js?v=355'));
assert(guest.includes('data-mode="guest"')&&!/app[1-6]\.js|tax\.js|phone\.js|finance\/state/.test(guest));
assert(!js.includes('Undo name change')&&!js.includes('data-alias-list'));
assert(!/localStorage|autoSaveDatabase|finance\/state|window\.data/.test(js));
assert(rules.includes('match /groceryShares/{shareId}')&&rules.includes('allow list, delete: if false')&&rules.includes("d.status == 'pending'"));
assert(js.includes('crypto.getRandomValues(new Uint8Array(32))')&&js.includes("'/grocery/#'"));
assert(sw.includes('grocery.js?v=355')&&sw.includes('grocery.css?v=355'));
console.log('PASS grocery tab and standalone page, random capability, no finance state dependency');
const vm=require('node:vm');
const helpers=js.slice(js.indexOf('const storeKey='),js.indexOf('function storeMatches'));
const context={items:[{store:'Costko',status:'archived'},{store:'Costco',status:'done'}],savedStores:[{name:'Publix'},{name:'Costco'}],aliases:[{from:'Costko',to:'Costco'},{from:'Costco',to:'Costco Wholesale'}],storesLabel:'Any store'};
vm.createContext(context);vm.runInContext(helpers+';this.resolve=itemStore;this.names=storeNames;',context);
assert.equal(context.resolve(context.items[0]),'Costco Wholesale');assert.equal(context.resolve(context.items[1]),'Costco Wholesale');
assert.deepEqual(Array.from(context.names()),['Costco Wholesale','Publix']);
context.aliases.push({from:'Publix',to:'Costco Wholesale'});assert.deepEqual(Array.from(context.names()),['Costco Wholesale']);
context.aliases=[{from:'Costco',to:'COSTCO'}];assert.equal(context.resolve(context.items[1]),'COSTCO');
console.log('PASS saved store choices, merged historical names and case-only rename');
const guestCode=fs.readFileSync('grocery/guest.js','utf8'),parser=guestCode.slice(guestCode.indexOf('function parseListId('),guestCode.indexOf("change.addEventListener"));
const parsing={URL,TOKEN:/^[a-f0-9]{64}$/};vm.createContext(parsing);vm.runInContext(parser+';this.parse=parseListId;',parsing);
const listId='a'.repeat(64),origin='https://example.invalid';
assert.equal(parsing.parse(listId,origin),listId);assert.equal(parsing.parse(' '+listId.toUpperCase()+' ',origin),listId);
assert.equal(parsing.parse(origin+'/grocery/#'+listId,origin),listId);assert.equal(parsing.parse('https://other.invalid/grocery/#'+listId,origin),'');assert.equal(parsing.parse('invalid-id',origin),'');
assert(guest.includes('id="groceryChangeList"')&&guest.includes('Connect to list')&&js.includes('data-grocery-copy-id'));
console.log('PASS direct private List ID entry and legacy link compatibility');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP local browser grocery test: no working Chrome');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-grocery-'));
try{
 fs.copyFileSync('grocery.js',path.join(dir,'grocery.js'));fs.copyFileSync('grocery.css',path.join(dir,'grocery.css'));
 for(const mode of ['owner','guest']){
 const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="grocery.css"></head><body class="grocery-guest"><main id="groceryApp" data-mode="${mode}"></main><pre id="result">PENDING</pre><script src="grocery.js"></script><script>
 const token='a'.repeat(64),data=[{id:'milk',name:'Milk',quantity:'2 bottles',store:'Costco',urgent:true,status:'pending'},{id:'old',name:'Archived apples',quantity:'1',store:'Costco',urgent:false,status:'archived',archiveId:'oldbatch',archivedAt:1767225600000}],aliases=[],stores=[],listeners=[],writes=[],directory=[],shareRecords=new Map();
 const p='groceryShares/'+token;
 function snapshot(ref){if(ref.endsWith('/access'))return{exists:()=>true,data:()=>({shareId:token}),metadata:{fromCache:false}};if(ref===p||shareRecords.has(ref))return{exists:()=>true,data:()=>({enabled:true}),metadata:{fromCache:false}};return{docs:(ref.endsWith('/groceryLists')?directory:!ref.startsWith(p+'/')?[]:ref.endsWith('/storeAliases')?aliases:ref.endsWith('/stores')?stores:data).map(i=>({id:i.id,data:()=>i})),metadata:{fromCache:false}}}
 function emit(){for(const l of listeners)l.cb(snapshot(l.ref))}
 const DELETED=Symbol('delete');
 function apply(ref,value){const item=data.find(i=>ref.endsWith('/'+i.id));Object.assign(item,value);for(const k of Object.keys(item))if(item[k]===DELETED)delete item[k]}
 function save(ref,value){if(ref.startsWith('groceryShares/')&&ref.split('/').length===2){shareRecords.set(ref,value);return}const list=ref.includes('/groceryLists/')?directory:ref.includes('/storeAliases/')?aliases:stores,id=ref.split('/').pop(),existing=list.find(i=>i.id===id);if(existing)Object.assign(existing,value);else list.push({id,...value})}
 const sdk={doc:(_, ...args)=>args.join('/'),collection:(_, ...args)=>args.join('/'),onSnapshot:(ref,opt,cb,error)=>{const l={ref,cb,error};listeners.push(l);queueMicrotask(()=>cb(snapshot(ref)));return()=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1)}},serverTimestamp:()=>1767225600000,deleteField:()=>DELETED,updateDoc:async(ref,value)=>{writes.push({ref,value});apply(ref,value);emit()},addDoc:async(ref,value)=>{writes.push({ref,value});data.push({id:'new',...value});emit()},deleteDoc:async ref=>{const list=ref.includes('/storeAliases/')?aliases:ref.includes('/stores/')?stores:data;list.splice(list.findIndex(i=>ref.endsWith('/'+i.id)),1);emit()},setDoc:async(ref,value)=>{save(ref,value);emit()},writeBatch:()=>{const ops=[];return{update:(ref,value)=>ops.push({ref,value}),set:(ref,value)=>ops.push({ref,value,set:true}),delete:ref=>ops.push({ref,del:true}),commit:async()=>{for(const o of ops){if(o.set)save(o.ref,o.value);else if(o.del){const list=o.ref.includes('/storeAliases/')?aliases:stores;const index=list.findIndex(i=>o.ref.endsWith('/'+i.id));if(index>=0)list.splice(index,1)}else{writes.push(o);apply(o.ref,o.value)}}emit()}}}};
 window.confirm=()=>true;
 const q=s=>document.querySelector(s);const errors=[];
 const check=(condition,msg)=>{if(!condition)errors.push(msg)};
 if('${mode}'==='guest'){location.hash=token;groceryList.connectGuest(sdk,{})}else groceryList.connect({uid:'test'},sdk,{});
 setTimeout(async()=>{try{
 check(!q('[data-grocery-content]').hidden,'list not visible');
 check(q('[data-count="pending"]').textContent==='1','pending count');
 check(q('[data-count="urgent"]').textContent==='1','urgent count');
 check(q('[data-grocery-items]').textContent.includes('Costco'),'store group');
 check(!q('[data-grocery-items]').textContent.includes('Archived apples'),'archive excluded from active list');
 check(q('[data-archive-lists]').textContent.includes('Archived apples'),'archived item retained');
 if('${mode}'==='guest'){
 check(!q('[data-item-action]'),'guest status button exposed');
 check(!q('[data-grocery-copy]'),'guest share controls exposed');check(!q('[data-list-manager]'),'guest must not see owner list directory');
 const f=q('[data-grocery-form]');
 stores.push({id:'store-aldi',name:'Aldi'});emit();check([...f.elements.store.options].some(o=>o.value==='Aldi'),'owner saved store appears live without reopening');
 const stale= listeners.find(l=>l.ref.endsWith('/stores'));stale.error({code:'permission-denied'});listeners.splice(listeners.indexOf(stale),1);
 stores.push({id:'store-target',name:'Target'});f.elements.name.value='Unsaved draft';
 check(!q('[data-grocery-retry]').hidden,'store sync error visible on guest');
 window.dispatchEvent(new Event('focus'));await new Promise(r=>setTimeout(r,1100));window.dispatchEvent(new Event('focus'));await new Promise(r=>setTimeout(r,80));
 check([...f.elements.store.options].some(o=>o.value==='Target'),'foreground refresh reconnects failed store listener');check(f.elements.name.value==='Unsaved draft','foreground refresh preserves draft');
 q('[data-guest-action="edit"]').click();f.elements.quantity.value='4 bottles';f.requestSubmit();
 await new Promise(r=>setTimeout(r,80));check(writes[0]?.value.quantity==='4 bottles','guest edit not submitted');
 f.elements.name.value='Bread';f.elements.quantity.value='3 loaves';f.elements.store.value='__new_store__';f.elements.store.dispatchEvent(new Event('change'));f.elements.newStore.value='Publix';f.elements.urgent.checked=true;f.requestSubmit();
 await new Promise(r=>setTimeout(r,80));
 check(writes[1]?.value.name==='Bread'&&writes[1]?.value.quantity==='3 loaves'&&writes[1]?.value.store==='Publix'&&writes[1]?.value.urgent===true,'guest form fields not submitted');
 check(q('[data-count="pending"]').textContent==='2','guest live update');
 check([...f.elements.store.options].some(o=>o.value==='Publix'),'new store in selector');
 q('[data-guest-action="delete"]').click();await new Promise(r=>setTimeout(r,80));check(q('[data-count="pending"]').textContent==='1','guest delete');
 }else{
 q('[data-item-action="done"]').click();await new Promise(r=>setTimeout(r,80));
 check(writes[0]?.value.status==='done','owner status update');
 check(q('[data-count="done"]').textContent==='1','done count');
 data.push({id:'eggs',name:'Eggs',quantity:'1 dozen',store:'Costko',urgent:false,status:'done'});emit();
 q('[data-store-select][value="Costko"]').click();q('[data-merge-form]').elements.to.value='Costco';q('[data-merge-form]').requestSubmit();await new Promise(r=>setTimeout(r,80));
 q('[data-filter="done"]').click();q('[data-grocery-store]').value='Costco';q('[data-grocery-store]').dispatchEvent(new Event('change'));
 check(document.querySelectorAll('[data-done-check]').length===2,'store merge unifies both entries');
 q('[data-select-all-done]').click();check(q('[data-archive-selected]').textContent.includes('(2)'),'select both done');
 q('[data-archive-selected]').click();await new Promise(r=>setTimeout(r,80));
 const moved=writes.filter(w=>w.value.status==='archived');check(moved.length===2&&moved[0].value.archiveId===moved[1].value.archiveId,'shared archive group');
 check(q('[data-count="done"]').textContent==='0','archived removed from done');
 check(document.querySelectorAll('[data-archive-id]').length===2,'two dated archive groups');
 const newGroup=document.querySelector('[data-archive-id="'+moved[0]?.value.archiveId+'"]');
 check(newGroup?.textContent.includes('Milk')&&newGroup?.textContent.includes('Eggs'),'both items under one dated heading');
 newGroup?.querySelector('[data-item-action="restore"]')?.click();await new Promise(r=>setTimeout(r,80));check(q('[data-count="done"]').textContent==='1','restore item to Done');
 q('[data-grocery-store]').value='';q('[data-grocery-store]').dispatchEvent(new Event('change'));q('[data-grocery-items] [data-item-action="pending"]').click();await new Promise(r=>setTimeout(r,80));check(q('[data-count="pending"]').textContent==='1','undo status');
 q('[data-filter="pending"]').click();q('[data-item-action="not_found"]').click();await new Promise(r=>setTimeout(r,80));q('[data-filter="not_found"]').click();check(q('[data-item-action="pending"]').textContent==='Move back to To buy','explicit not found return action');q('[data-item-action="pending"]').click();await new Promise(r=>setTimeout(r,80));check(q('[data-count="pending"]').textContent==='1','single missing item returned');
 q('[data-filter="pending"]').click();q('[data-item-action="not_found"]').click();await new Promise(r=>setTimeout(r,80));data.push({id:'missing',name:'Tea',quantity:'1',store:'Costco',urgent:false,status:'not_found'});emit();q('[data-filter="not_found"]').click();q('[data-return-not-found]').click();await new Promise(r=>setTimeout(r,80));check(q('[data-count="not_found"]').textContent==='0'&&q('[data-count="pending"]').textContent==='2','bulk return not found to shopping list');
 const add=q('[data-store-add]');add.elements.name.value='Publix';add.requestSubmit();await new Promise(r=>setTimeout(r,80));check([...q('[data-grocery-form]').elements.store.options].some(o=>o.value==='Publix'),'saved store before any item');
 q('[data-store-edit="Costco"]').click();q('[data-store-rename-input]').value='Costco Wholesale';q('[data-store-directory] .primary').click();await new Promise(r=>setTimeout(r,80));check(q('[data-archive-lists]').textContent.includes('Costco Wholesale'),'renamed archived store');
 add.elements.name.value='Aldi';add.requestSubmit();await new Promise(r=>setTimeout(r,80));q('[data-store-select][value="Aldi"]').click();q('[data-store-select][value="Publix"]').click();q('[data-merge-form]').elements.to.value='Costco Wholesale';q('[data-merge-form]').requestSubmit();await new Promise(r=>setTimeout(r,80));check(![...q('[data-grocery-form]').elements.store.options].some(o=>['Aldi','Publix'].includes(o.value)),'multi-store merge removes duplicate choices');
 const rename=q('[data-list-rename]');rename.elements.name.value='Family';rename.requestSubmit();await new Promise(r=>setTimeout(r,80));check(q('[data-list-choice]').selectedOptions[0]?.textContent==='Family','original list renamed without ID change');
 const create=q('[data-list-create]');create.elements.name.value='Neighbor';create.requestSubmit();await new Promise(r=>setTimeout(r,80));const secondId=q('[data-list-choice]').value;check(secondId!==token&&secondId.length===64,'new independent private list ID');check(q('[data-count="pending"]').textContent==='0'&&!q('[data-archive-lists]').textContent.includes('Milk'),'new list starts empty');check(![...q('[data-grocery-form]').elements.store.options].some(o=>o.value==='Costco Wholesale'),'new list stores isolated');q('[data-list-choice]').value=token;q('[data-list-choice]').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,80));check(q('[data-count="pending"]').textContent==='2'&&q('[data-archive-lists]').textContent.includes('Archived apples'),'original list preserved after switching');
 }
 check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'horizontal overflow');
 document.getElementById('result').textContent=errors.length?JSON.stringify(errors):'PASS';
 }catch(e){document.getElementById('result').textContent='ERROR '+e.message}},100);
 </script></body></html>`;
 fs.writeFileSync(path.join(dir,mode+'.html'),fixture);
 for(const width of [390,1280]){
 const result=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--window-size='+width+',900','--virtual-time-budget=6000','--dump-dom','--user-data-dir='+path.join(dir,'profile-'+mode+'-'+width),'file://'+path.join(dir,mode+'.html')],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
 assert.equal(result.status,0,result.stderr?.slice(-1200));assert.match(result.stdout,/<pre id="result">PASS<\/pre>/,result.stdout.match(/<pre id="result">[^<]+/)?.[0]||result.stdout.slice(-1000));console.log('PASS grocery '+mode+' '+width+'px UI and mocked sync');
 }
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}

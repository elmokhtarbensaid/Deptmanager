const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const html=fs.readFileSync('index.html','utf8'),script=html.match(/<script id="account-profile-v342">([\s\S]*?)<\/script>/)[1],css=html.match(/<style id="account-profile-v342-css">([\s\S]*?)<\/style>/)[1];
const header=html.match(/<header class="topbar">[\s\S]*?<\/header>/)[0],dialog=html.match(/<template id="accountDefaultAvatar">[\s\S]*?<\/dialog>/)[0];
const ids=['accountProfileDialog','headerEditProfile','accountProfileName','accountProfileFile','accountProfileError','accountProfileSave','accountAvatarChoices','headerAccountTitle','headerAccountAvatar','accountMenuAvatar','accountDefaultAvatar','accountProfilePreview','accountProfilePhotoRemove','accountProfileCancel','accountProfileClose','accountProfileForm','status','syncAccountInline','headerAccountToggle','settingsSignOutBtn'];
for(const id of ids)assert.equal(html.split('id="'+id+'"').length,2,id);
function node(){return {children:[],dataset:{},attrs:{},listeners:{},hidden:false,value:'',textContent:'',addEventListener(k,f){this.listeners[k]=f},append(...items){this.children.push(...items)},replaceChildren(){this.children=[];this.textContent=''},setAttribute(k,v){this.attrs[k]=v},querySelectorAll(){return this.children},querySelector(){return this.children[0]},focus(){},showModal(){this.open=true},close(){this.open=false},content:{cloneNode(){return node()}}}}
const nodes=Object.fromEntries(ids.map(id=>[id,node()]));
const root={dataset:{appAccess:'open'}},watchers=new Map(),records={cards:[{name:'Example card',balance:123}],bills:[{name:'Example bill'}]};
let calls=0,saveWorks=true;const win={PFM_TEST_MODE:true,addEventListener(){}};
const ctx={window:win,document:{documentElement:root,getElementById:id=>nodes[id],createElement:node},MutationObserver:class{constructor(f){this.f=f}observe(el){watchers.set(el,this.f)}},user:{uid:'owner'},localUid:'owner',data:structuredClone(records),databaseReady:true,databaseBlocked:false,cloudConflict:false,loadingCloud:false,TextEncoder,autoSaveDatabase(){calls++;return saveWorks}};
vm.createContext(ctx);vm.runInContext(script,ctx);
const api=win.accountProfileTest,plain=v=>JSON.parse(JSON.stringify(v)),click=id=>nodes[id].listeners.click(),submit=()=>nodes.accountProfileForm.listeners.submit({preventDefault(){}});
assert.equal(nodes.accountAvatarChoices.children.length,7);
assert.equal(api.validPhoto('data:image/svg+xml;base64,AAAA'),false);
assert.equal(api.validPhoto('data:image/jpeg;base64,'+'A'.repeat(50001)),false);
assert.equal(api.validPhoto('data:image/jpeg;base64,/9j/'),true);
assert.equal(api.readProfile({accountProfile:{uid:'other',name:'Private',avatar:'fox'}},'owner').name,'');
assert.equal(api.readProfile({accountProfile:{uid:'owner',name:'Owner',avatar:'photo',photo:'https://example.com/photo'}},'owner').avatar,'initials');
assert.equal(api.cleanName('  El    Mokhtar  '),'El Mokhtar');
assert.equal(api.initialText('El Mokhtar'),'EM');
click('headerEditProfile');assert(nodes.accountProfileDialog.open);
nodes.accountProfileName.value='  El Mokhtar  ';nodes.accountAvatarChoices.children.find(b=>b.dataset.avatar==='fox').listeners.click();submit();
assert.equal(calls,1);assert.deepEqual(plain(ctx.data.accountProfile),{uid:'owner',name:'El Mokhtar',avatar:'fox'});assert.equal(nodes.headerAccountTitle.textContent,'El Mokhtar');assert.equal(nodes.headerAccountAvatar.textContent,'🦊');
assert.deepEqual(plain({...ctx.data,accountProfile:undefined}),records);
assert(!nodes.accountProfileDialog.open);
click('headerEditProfile');nodes.accountProfileName.value='Unsaved';saveWorks=false;submit();assert.equal(ctx.data.accountProfile.name,'El Mokhtar');assert(nodes.accountProfileDialog.open);assert.match(nodes.accountProfileError.textContent,/could not be saved/);
root.dataset.appAccess='lock';watchers.get(root)();assert(!nodes.accountProfileDialog.open);assert.equal(nodes.accountProfileName.value,'');assert.equal(nodes.headerAccountTitle.textContent,'My account');
root.dataset.appAccess='open';ctx.user={uid:'other'};watchers.get(root)();assert(nodes.headerEditProfile.hidden);assert.equal(nodes.headerAccountTitle.textContent,'My account');
ctx.user={uid:'owner'};watchers.get(root)();assert.equal(nodes.headerAccountTitle.textContent,'El Mokhtar');assert(!nodes.headerEditProfile.hidden);
ctx.cloudConflict=true;api.refresh();assert(nodes.headerEditProfile.disabled);
console.log('PASS account profile save, safe photo format, account isolation, local save rollback, privacy lock, and unchanged financial records');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP profile browser geometry: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-profile-'));
try{
 const styles=['style1.css','style2.css','themes.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n')+'\n'+[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
 fs.writeFileSync(path.join(dir,'app.css'),styles);
 const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const themes=['azure','ivory','obsidian','navy','slate','graphite'],widths=[320,390,1280];
 const frames=themes.flatMap(theme=>widths.map(width=>{
 const doc='<!doctype html><html data-debt-theme="'+theme+'" data-app-access="open"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"></head><body>'+header+dialog+'<main></main><script>window.PFM_TEST_MODE=true;let user={uid:"owner"},localUid="owner",databaseReady=true,databaseBlocked=false,cloudConflict=false,loadingCloud=false,data={cards:[]};function autoSaveDatabase(){return true;}<\/script><script>'+script+'<\/script></body></html>';
 return '<iframe width="'+width+'" height="'+(width===320?500:760)+'" data-theme="'+theme+'" srcdoc="'+esc(doc)+'"></iframe>';
 })).join('');
 fs.writeFileSync(path.join(dir,'test.html'),`<!doctype html><html><body><pre id="result">PENDING</pre>${frames}<script>window.addEventListener('load',async()=>{let errors=[],summary=[];for(const frame of document.querySelectorAll('iframe')){const d=frame.contentDocument,w=frame.contentWindow,g=id=>d.getElementById(id),s=e=>w.getComputedStyle(e),r=e=>e.getBoundingClientRect(),dialog=g('accountProfileDialog'),label=frame.dataset.theme+' '+w.innerWidth;const check=(v,m)=>{if(!v)errors.push(label+': '+m)};check(s(dialog).display==='none','initially hidden');g('headerEditProfile').click();check(dialog.open,'open');check(r(dialog).width<=w.innerWidth-20&&r(dialog).left>=0&&dialog.scrollWidth<=dialog.clientWidth+2,'dialog width');check(g('accountAvatarChoices').children.length===7,'seven avatars');for(const b of dialog.querySelectorAll('button:not([hidden])'))check(r(b).right<=r(dialog).right+1&&r(b).left>=r(dialog).left-1,'button overflow '+b.id);g('accountProfileName').value='Example Owner';g('accountAvatarChoices').querySelector('[data-avatar=fox]').click();g('accountProfileForm').requestSubmit();check(!dialog.open,'saved and closed');check(g('headerAccountTitle').textContent==='Example Owner','display name');check(g('headerAccountAvatar').textContent==='🦊','avatar');g('headerEditProfile').click();d.documentElement.dataset.appAccess='lock';await new Promise(resolve=>w.setTimeout(resolve,0));check(!dialog.open&&g('headerAccountTitle').textContent==='My account','locked and cleared');summary.push(label)}document.getElementById('result').textContent=JSON.stringify({errors,summary})});</script></body></html>`);
 const result=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--dump-dom','--virtual-time-budget=6000','--user-data-dir='+path.join(dir,'profile'),'file://'+path.join(dir,'test.html')],{encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024});
 assert.equal(result.status,0,result.stderr?.slice(-1200));const raw=result.stdout.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];assert(raw&&raw!=='PENDING','Browser profile audit did not complete');
 const audit=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&amp;/g,'&'));assert.equal(audit.summary.length,18);assert.deepEqual(audit.errors,[],JSON.stringify(audit.errors,null,2));console.log('PASS Chrome account profile at 18 theme / viewport combinations');
}finally{fs.rmSync(dir,{recursive:true,force:true})}

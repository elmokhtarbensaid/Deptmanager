const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const html=fs.readFileSync('index.html','utf8'),header=html.match(/<header class="topbar">[\s\S]*?<\/header>/)[0],script=html.match(/<script id="header-account-behavior-v337">([\s\S]*?)<\/script>/)[1],css=html.match(/<style id="header-account-v337">([\s\S]*?)<\/style>/)[1];
for(const id of ['headerAccountToggle','headerAccountMenu','status','syncAccountInline','syncNowBtn','accountBtn','settingsSignOutBtn'])assert.equal(html.split('id="'+id+'"').length,2,id);
assert.match(header,/id="headerAccountMenu"[^>]*hidden/);
assert(css.includes('#headerAccountMenu[hidden]'));
assert(css.includes('overflow-wrap:anywhere'));
const root={dataset:{appAccess:'open'}},get=id=>nodes[id],make=()=>({listeners:{},attrs:{},dataset:{},hidden:false,addEventListener(k,f){this.listeners[k]=f},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},focus(){this.focused=true},click(){this.listeners.click?.()},contains(t){return t===this}});
const nodes=Object.fromEntries(['accountMenuHost','headerAccountToggle','headerAccountMenu','status','accountOfflineNotice','accountBtn','settingsSignOutBtn','railToggle'].map(id=>[id,make()]));
const doc=make(),win=make(),watchers=new Map(),nav=nodes.railToggle,toggle=nodes.headerAccountToggle,menu=nodes.headerAccountMenu,status=nodes.status,navigator={onLine:true};
doc.documentElement=root;doc.getElementById=get;status.textContent='Cloud sync: loaded.';
vm.runInNewContext(script,{document:doc,window:win,navigator,MutationObserver:class{constructor(f){this.f=f}observe(el){watchers.set(el,this.f)}}});
assert(menu.hidden);assert.equal(status.dataset.syncState,'ready');
toggle.click();assert(!menu.hidden);assert.equal(toggle.attrs['aria-expanded'],'true');
doc.listeners.keydown({key:'Escape',preventDefault(){}});assert(menu.hidden);assert(toggle.focused);
toggle.click();doc.listeners.pointerdown({target:{}});assert(menu.hidden);
toggle.click();nodes.settingsSignOutBtn.click();assert(menu.hidden);
toggle.click();root.dataset.appAccess='lock';watchers.get(root)();assert(menu.hidden);toggle.click();assert(menu.hidden);
root.dataset.appAccess='open';toggle.click();assert(!menu.hidden);status.textContent='Cloud sync FAILED: network';watchers.get(status)();assert.equal(status.dataset.syncState,'error');
navigator.onLine=false;win.listeners.offline();assert.equal(status.dataset.syncState,'warning');assert(!nodes.accountOfflineNotice.hidden);
navigator.onLine=true;win.listeners.online();assert(nodes.accountOfflineNotice.hidden);
console.log('PASS account dropdown dismissal, lock protection, sign out, and actual sync status');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP browser account menu geometry: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-account-menu-'));
try{
 const styles=['style1.css','style2.css','themes.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n')+'\n'+[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
 fs.writeFileSync(path.join(dir,'app.css'),'@layer accountMenu;@layer dateControls,legibility;\n'+styles);
 const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const themes=['azure','ivory','obsidian','navy','slate','graphite'],widths=[320,390,768,1280];
 const frames=themes.flatMap(theme=>widths.map(width=>{
  const doc='<!doctype html><html data-debt-theme="'+theme+'" data-app-access="open"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"></head><body>'+header+'<main></main><script>'+script+'<\/script></body></html>';
  return '<iframe width="'+width+'" height="'+(width===320?480:700)+'" data-theme="'+theme+'" srcdoc="'+esc(doc)+'"></iframe>';
 })).join('');
 fs.writeFileSync(path.join(dir,'test.html'),`<!doctype html><html><body><pre id="result">PENDING</pre>${frames}<script>window.addEventListener('load',()=>{const errors=[],summary=[];for(const frame of document.querySelectorAll('iframe')){const d=frame.contentDocument,w=frame.contentWindow,g=id=>d.getElementById(id),s=e=>w.getComputedStyle(e),r=e=>e.getBoundingClientRect(),menu=g('headerAccountMenu'),toggle=g('headerAccountToggle'),rail=g('railToggle'),head=d.querySelector('header'),title=d.querySelector('h1');if(s(menu).display!=='none')errors.push('menu initially visible');g('syncAccountInline').textContent='very.long.account.email.address.for.testing@example.com';g('syncNowBtn').hidden=false;g('settingsSignOutBtn').hidden=false;g('accountBtn').hidden=true;toggle.click();const a=r(toggle),b=r(menu),h=r(head),t=r(title),l=r(rail);if(a.height<44||a.width<44||a.right>h.right+1||a.left<t.right-1||l.right>t.left+1||t.bottom>h.bottom+1||b.left<0||b.right>w.innerWidth+1||b.bottom>w.innerHeight+1||s(menu).display==='none'||menu.scrollWidth>menu.clientWidth+2||r(g('syncNowBtn')).height<44||r(g('settingsSignOutBtn')).height<44||s(g('accountBtn')).display!=='none')errors.push({theme:frame.dataset.theme,width:w.innerWidth,a:a.toJSON(),b:b.toJSON(),title:t.toJSON(),header:h.toJSON(),rail:l.toJSON(),scroll:menu.scrollWidth,client:menu.clientWidth,display:s(menu).display});toggle.click();if(s(menu).display!=='none')errors.push('close failed');summary.push(frame.dataset.theme+' '+w.innerWidth)}document.getElementById('result').textContent=JSON.stringify({errors,summary})});</script></body></html>`);
 const result=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--dump-dom','--virtual-time-budget=5000','--user-data-dir='+path.join(dir,'profile'),'file://'+path.join(dir,'test.html')],{encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024});
 assert.equal(result.status,0,result.stderr?.slice(-1200));
 const raw=result.stdout.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];assert(raw&&raw!=='PENDING','Browser account audit did not complete');
 const audit=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&amp;/g,'&'));assert.equal(audit.summary.length,24);assert.deepEqual(audit.errors,[],JSON.stringify(audit.errors,null,2));
 console.log('PASS Chrome account menu at 24 theme / viewport combinations');
}finally{fs.rmSync(dir,{recursive:true,force:true})}

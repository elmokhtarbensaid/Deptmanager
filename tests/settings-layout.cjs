const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const html=fs.readFileSync('index.html','utf8');
const markup='<section id="settings"'+html.split('<section id="settings"')[1].split('</section></main>')[0]+'</section>';
const css=html.match(/<style id="settings-layout-v241">([\s\S]*?)<\/style>/)[1];
assert.match(css,/max-width:860px!important/);
assert.match(css,/@container \(min-width:670px\)/);
assert.match(css,/align-items:start!important/);
assert.match(css,/\.settings-card \[hidden\]/);
for(const id of ['appLockSettings','appLockDelay','appLockStatus','appBiometricSetup','appLockSettingsBtn','appLockNowBtn','settingsInstalledBuild','releaseStatus','settingsCheckUpdates','settingsApplyUpdate','publishRides','debtTheme','importJsonBtn','downloadBtn','jsonFileInput'])assert.equal(markup.split('id="'+id+'"').length,2,id);
assert.match(markup,/id="settingsApplyUpdate"[^>]*hidden/);
assert.match(markup,/id="appLockNowBtn"[^>]*hidden/);
console.log('PASS compact settings structure, existing control IDs, and responsive sizing');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP settings browser geometry: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-settings-layout-'));
try {
 const styles=['style1.css','style2.css','themes.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n')+'\n'+[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
 fs.writeFileSync(path.join(dir,'app.css'),styles);
 const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const themes=['azure','ivory','obsidian','navy','slate','graphite'],widths=[320,390,768,1440];
 const frames=themes.flatMap(theme=>widths.map(width=>{
 const doc='<!doctype html><html data-debt-theme="'+theme+'" data-app-access="open"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"></head><body><main>'+markup.replace('class="tab-panel"','class="tab-panel active"')+'</main></body></html>';
 return '<iframe width="'+width+'" height="1000" data-theme="'+theme+'" srcdoc="'+esc(doc)+'"></iframe>';
 })).join('');
 fs.writeFileSync(path.join(dir,'test.html'),`<!doctype html><html><body><pre id="result">PENDING</pre>${frames}<script>window.addEventListener('load',()=>{const errors=[],summary=[];for(const frame of document.querySelectorAll('iframe')){const d=frame.contentDocument,w=frame.contentWindow,g=id=>d.getElementById(id),s=e=>w.getComputedStyle(e),r=e=>e.getBoundingClientRect(),p=d.querySelector('.settings-panel'),cards=[...d.querySelectorAll('.settings-card')];const label=frame.dataset.theme+' '+w.innerWidth;function verify(condition,detail){if(!condition)errors.push(label+': '+detail)}verify(r(p).width>0&&r(p).width<=861,'panel width '+r(p).width);verify(s(g('settingsApplyUpdate')).display==='none','update hidden');verify(s(g('appLockNowBtn')).display==='none','lock hidden');verify(s(g('appBiometricWrap')).display==='none','bio wrap hidden');verify(s(g('settingsToolbar')).display==='none','toolbar hidden');for(const id of ['appLockDelayWrap','appBiometricWrap','appLockNowBtn','settingsApplyUpdate'])g(id).hidden=false;g('appLockStatus').textContent='Enabled · locks after 5 min away or on reopening';g('releaseStatus').textContent='Update available — Build 342. Save open forms before updating.';g('debtTheme').textContent='Theme · Azure Pulse';for(const c of cards){verify(c.scrollWidth<=c.clientWidth+2,'card overflow '+c.className);verify(r(c).left>=0&&r(c).right<=w.innerWidth+1,'card outside viewport');for(const btn of c.querySelectorAll('button:not([hidden])')){verify(r(btn).right<=r(c).right+1&&r(btn).left>=r(c).left-1,'button overflow '+btn.id);if(w.innerWidth<=600)verify(r(btn).height>=44,'touch target '+btn.id)}}if(w.innerWidth>=1000){verify(Math.abs(r(cards[0]).top-r(cards[1]).top)<2,'desktop columns');verify(r(g('settingsCheckUpdates')).width<r(cards[1]).width*.8,'button too wide')}if(w.innerWidth<=600)verify(r(cards[1]).top>=r(cards[0]).bottom,'mobile stack');summary.push(label)}document.getElementById('result').textContent=JSON.stringify({errors,summary})});</script></body></html>`);
 const result=spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--dump-dom','--virtual-time-budget=5000','--user-data-dir='+path.join(dir,'profile'),'file://'+path.join(dir,'test.html')],{encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024});
 assert.equal(result.status,0,result.stderr?.slice(-1200));
 const raw=result.stdout.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];assert(raw&&raw!=='PENDING','Browser settings audit did not complete');
 const audit=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&amp;/g,'&'));assert.equal(audit.summary.length,24);assert.deepEqual(audit.errors,[],JSON.stringify(audit.errors,null,2));console.log('PASS Chrome settings layout at 24 theme / viewport combinations');
}finally{fs.rmSync(dir,{recursive:true,force:true})}

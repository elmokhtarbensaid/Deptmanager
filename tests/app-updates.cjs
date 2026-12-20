// Verify the Settings label and update checker use the currently running app's build,
// not a hard-coded or remotely fetched version. No real network or storage is used.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),manifest=JSON.parse(fs.readFileSync('version.json','utf8')),sw=fs.readFileSync('service-worker.js','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const updater=scripts.find(s=>s.includes('const installedBuild='));
const settings=scripts.find(s=>s.includes("row('App Updates'"));
assert(updater&&settings);
const build=Number(updater.match(/const installedBuild=(\d+);/)[1]);
assert.equal(build,manifest.build);
assert.equal(manifest.displayVersion,'Build '+build);
assert(sw.includes('credit-card-manager-v'+build+'"'));
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={setProperty(){}};this.listeners={};this.textContent=''}
 append(...children){for(const c of children){if(!c)continue;if(c.parentElement)c.parentElement.children=c.parentElement.children.filter(e=>e!==c);this.children.push(c);c.parentElement=this}}
 appendChild(c){this.append(c)}
 after(){}
 insertBefore(el){this.append(el)}
 querySelectorAll(){return this.children.filter(c=>c.tag==='button')}
 addEventListener(name,fn){this.listeners[name]=fn}
 setAttribute(){}
}
const toolbar=new Element('div'),root=new Element('div'),strip=new Element('div'),account=new Element('button'),sync=new Element('button');
root.append(toolbar,strip);
root.querySelector=()=>strip;
const doc={querySelector:s=>s==='#settings .panel'?root:toolbar,createElement:t=>new Element(t),getElementById:id=>id==='accountBtn'?account:id==='syncNowBtn'?sync:toolbar.children.find(el=>el.id===id)};
let remoteBuild=build,offline=false;
const ctx=vm.createContext({document:doc,window:{addEventListener(){}},navigator:{},fetch:async()=>{if(offline)throw Error('offline');return {ok:true,json:async()=>({build:remoteBuild})}},console});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 vm.runInContext(updater,ctx);vm.runInContext(settings,ctx);await tick();
 const row=root.children.find(el=>el.children[0]?.children[0]?.textContent==='App Updates');
 const description=row.children[0].children[1],actions=row.children[1],status=actions.children.find(el=>el.id==='releaseStatus'),check=actions.children.find(el=>el.textContent==='Check for updates'),apply=actions.children.find(el=>el.textContent==='Update Now');
 assert.equal(description.textContent,'Installed version: Build '+build);
 assert.equal(status.textContent,'You are up to date (Build '+build+').');assert(apply.hidden);
 remoteBuild=build+1;await check.listeners.click();
 assert.equal(description.textContent,'Installed version: Build '+build);
 assert.match(status.textContent,new RegExp('Update available — Build '+remoteBuild));assert(!apply.hidden);
 offline=true;await check.listeners.click();
 assert.equal(description.textContent,'Installed version: Build '+build);
 assert.match(status.textContent,/Unable to verify latest release/);
 console.log('PASS installed version, release manifest, service worker and update status agree; newer and offline checks preserve installed label');
})().catch(e=>{console.error(e);process.exitCode=1});

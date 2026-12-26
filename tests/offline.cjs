// Run after node prepare-hosting.mjs. Install online, then launch from disk with all fetches rejected.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const origin='https://app.test',stores=new Map();
let online=true,attempts=0;
function worker(path){
 const scope=new URL('.',origin+path).href,events={};
 const absolute=r=>new URL(r.url||r,scope).href;
 async function fetch(req){
  attempts++;
  if(!online)throw Error('No network');
  const path=new URL(absolute(req)).pathname;
  return new Response(fs.readFileSync('public'+path+(path.endsWith('/')?'index.html':'')));
 }
 const caches={
  keys:async()=>[...stores.keys()],delete:key=>stores.delete(key),
  async open(key){
   if(!stores.has(key))stores.set(key,new Map());
   const store=stores.get(key);
   return {
    put:async(req,response)=>store.set(absolute(req),response),
    async add(req){await this.put(req,await fetch(req))},
    async addAll(requests){await Promise.all(requests.map(req=>this.add(req)))},
    async match(req,opt){const url=new URL(absolute(req));if(opt?.ignoreSearch)url.search='';return store.get(url.href)?.clone()}
   }
  }
 };
 const self={location:new URL(origin+path),registration:{scope},navigator:{get onLine(){return online}},
  clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(name,fn)=>events[name]=fn};
 vm.runInNewContext(fs.readFileSync('public'+path,'utf8'),{self,fetch,caches,Response,URL,AbortController,setTimeout,clearTimeout,Request:class{constructor(path){this.url=absolute(path)}}});
 return (type,path,mode='navigate')=>{
  let result;
  const capture=p=>result=p;
  events[type]({request:{mode,method:'GET',url:origin+path},waitUntil:capture,respondWith:capture});
  return result;
 };
}
(async()=>{
 const finance=worker('/service-worker.js'),rides=worker('/rides/offline.js');
 for(const run of [rides,finance]){await run('install');await run('activate')}
 online=false;attempts=0;
 for(const path of ['/rides/','/rides/index.html','/rides/?release=old&refresh=123']){
  const text=await (await rides('fetch',path)).text();
  assert.match(text,/<title>Private Luxury Ride/);
  assert.match(text,/Ready for offline use/);
  assert(!text.includes('creditCardManagerDatabaseV2'));
 }
 for(const path of ['/','/index.html','/?updated=123']){
  const text=await (await finance('fetch',path)).text();
  assert.match(text,/Personal Finance Manager/);
  const menu=text.split('<nav id="mainNav"')[1].split('</nav>')[0];
  const tabs=[...menu.matchAll(/data-tab="([^"]+)">([\s\S]*?)<\/button>/g)];
  assert.equal(tabs.length,10);
  for(const [,id,body] of tabs){
   assert.match(body,/<svg [^>]*stroke="currentColor"[^>]*>.*<path .*<\/svg>/,id);
   assert.doesNotMatch(body,/https?:|href=/,id);
  }
  assert.doesNotMatch(text,/cdn\.jsdelivr\.net\/npm\/lucide-static/);
  for(const [,asset] of text.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)){
   const response=await finance('fetch','/'+asset,'cors');
   assert(response&&response.ok&&!!(await response.text()),asset);
  }
 }
 assert.equal(attempts,0);
 assert.equal(finance('fetch','/rides/'),undefined);
 assert.equal(finance('fetch','/__/auth/handler'),undefined);
 assert.equal(rides('fetch','/rides/version.json?check=123'),undefined);
 assert.equal(finance('fetch','/version.json'),undefined);
 const code=fs.readFileSync('app3.js','utf8');
 const unavailable=code.slice(code.indexOf('  function unavailable(){'),code.indexOf('  async function savePolicy'));
 for(const [uid,localUid,pin,unlocked,expected] of [['a','a',true,false,'lock'],['a','a',false,true,'open'],['a','a',false,false,'pending'],[null,null,false,true,'login'],['a','b',false,true,'login']]){
  let result;
  vm.runInNewContext(unavailable+';unavailable()', {localUid,sessionKey:'session',read:()=>uid,record:()=>pin,syncEnabled:()=>false,window:{},cachedUnlockedPolicy:()=>unlocked,stopPolicy(){},lock:()=>result='lock',open:()=>result='open',requireLogin:()=>result='login',setState:s=>result=s,$:()=>({})});
  assert.equal(result,expected);
 }
 const handlers={};let local=0;
 vm.runInNewContext(code.slice(code.indexOf('let cloudStarting=')),{window:{addEventListener:(name,f)=>handlers[name]=f},navigator:{onLine:false},auth:null,appPrivacy:{unavailable(){local++}},setStatus(){}});
 assert.equal(local,1);assert(handlers.online);
 console.log('PASS offline launches, versioned URLs, local assets, account boundaries, and PIN fallback');
})().catch(e=>{console.error(e);process.exitCode=1});

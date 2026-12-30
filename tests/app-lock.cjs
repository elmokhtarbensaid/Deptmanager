// Device-local lock state machine, with the browser DOM and Firebase auth mocked.
// The PIN derivation uses real WebCrypto; no live account or financial records are used.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync('app3.js','utf8'),html=fs.readFileSync('index.html','utf8');
const block=source.slice(source.indexOf('const appPrivacy=(()=>{'),source.indexOf('\nloadLocalOrStarter();'));
class Element{
 constructor(){this.value='';this.open=false;this.disabled=false;this.hidden=false;this.textContent='';this.style={};this.listeners={};this.inert=false}
 showModal(){this.open=true}close(){this.open=false;this.listeners.close?.({})}focus(){}
 addEventListener(name,fn){this.listeners[name]=fn}
}
const storage=new Map(),nodes=new Map(),get=selector=>{if(!nodes.has(selector))nodes.set(selector,new Element);return nodes.get(selector)};
const document={documentElement:{dataset:{}},visibilityState:'visible',listeners:{},querySelectorAll:s=>[get(s)],addEventListener(name,fn){this.listeners[name]=fn}};
const window={PFM_TEST_MODE:false,listeners:{},addEventListener(name,fn){this.listeners[name]=fn}};
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
let now=Date.now(),timerId=0;const timers=new Map();class TestDate extends Date{static now(){return now}}
const ctx={localUid:'test-account',console,crypto:webcrypto,TextEncoder,Uint8Array,document,window,localStorage,location:{hostname:'example.test',origin:'https://example.test'},Date:TestDate,setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId},clearTimeout:id=>timers.delete(id),$:get,confirm:()=>true,auth:{},fb:{signOut:async()=>api.authChanged(null)}};
const api=vm.runInNewContext(block+'\nappPrivacy',{...ctx}),uid='test-account',account={uid};
const key='financeAppUnlockV1:'+uid,financialKey='creditCardManagerDatabaseV2',preventDefault=()=>{};
const state=s=>assert.equal(document.documentElement.dataset.appAccess,s);
const submit=async code=>{get('#appUnlockCode').value=code;await get('#appUnlockForm').onsubmit({preventDefault})};
const setup=async (a,b)=>{get('#appLockSettingsBtn').onclick();get('#appUnlockNew').value=a;get('#appUnlockConfirm').value=b;await get('#appUnlockSettingsForm').onsubmit({preventDefault})};
(async()=>{
 storage.set(financialKey,'SENTINEL: financial data must not change');
 state('pending');assert(get('main').inert);
 api.authChanged(account);state('open');assert(!get('main').inert);
 await setup('012345','012346');assert.match(get('#appUnlockSettingsError').textContent,/do not match/);assert(!storage.has(key));
 await setup('012345','012345');assert.match(get('#appLockStatus').textContent,/Enabled/);
 const record=JSON.parse(storage.get(key));assert.equal(record.hash.length,64);assert.equal(record.salt.length,32);assert(!Object.hasOwn(record,'code'));assert(!Object.hasOwn(record,'pin'));assert(!JSON.stringify(record).includes('"012345"'));
 get('#appLockNowBtn').onclick();state('lock');assert(get('main').inert);assert(get('#appUnlockDialog').open);
 let prevented=false;get('#appUnlockDialog').listeners.cancel({preventDefault(){prevented=true}});assert(prevented);
 await submit('999999');state('lock');assert.match(get('#appUnlockError').textContent,/Incorrect/);assert.equal(JSON.parse(storage.get(key)).failures,1);
 await submit('012345');state('open');assert.equal(JSON.parse(storage.get(key)).failures,0);assert(!get('main').inert);
 // In-app settings and background lock.
 document.visibilityState='hidden';document.listeners.visibilitychange();state('open');
 window.listeners.pagehide();now+=45000;document.visibilityState='visible';window.listeners.pageshow({persisted:true});state('open');
 document.visibilityState='hidden';document.listeners.visibilitychange();now+=300000;document.visibilityState='visible';document.listeners.visibilitychange();state('lock');
 await submit('012345');state('open');
 get('#appLockDelay').value='1';get('#appLockDelay').listeners.change();assert.equal(JSON.parse(storage.get(key)).delayMinutes,1);
 document.visibilityState='hidden';document.listeners.visibilitychange();now+=60000;document.visibilityState='visible';document.listeners.visibilitychange();state('lock');
 // Repeated bad guesses get a cooldown, even after state changes.
 for(let i=0;i<5;i++)await submit('999999');
 state('lock');assert(JSON.parse(storage.get(key)).retryAt>Date.now());await submit('012345');state('lock');assert.match(get('#appUnlockError').textContent,/Too many/);
 // Forget code: sign out, show the normal login, and skip PIN after actual sign-in.
 await get('#appUnlockSignIn').onclick();state('login');assert(get('#authDialog').open);assert(get('main').inert);
 prevented=false;get('#authDialog').listeners.cancel({preventDefault(){prevented=true}});assert(prevented);
 api.beginSignIn();api.authChanged(account);state('open');assert(!get('#appUnlockDialog').open);assert(!get('#authDialog').open);
 // Fresh process with an existing session and existing code.
 const restored=vm.runInNewContext(block+'\nappPrivacy',{...ctx});state('pending');restored.authChanged(account);state('lock');
 await restored.authChanged(null);state('login');restored.beginSignIn();restored.authChanged(account);state('open');
 // Fresh login may reset forgotten PIN; then the new code works.
 await setup('739159','739159');get('#appLockNowBtn').onclick();state('lock');await submit('012345');state('lock');await submit('739159');state('open');
 // Offline with a prior signed-in session keeps the privacy screen.
 const disconnected=vm.runInNewContext(block+'\nappPrivacy',{...ctx});disconnected.unavailable();state('lock');assert(get('#appUnlockSignIn').disabled);await submit('739159');state('open');
 // Once online and unlocked again, turning off lock removes only the code verifier.
 disconnected.authChanged(account);state('lock');await submit('739159');state('open');get('#appLockSettingsBtn').onclick();await get('#appUnlockRemove').onclick();assert(!storage.has(key));state('open');assert.equal(storage.get(financialKey),'SENTINEL: financial data must not change');
 assert.match(html,/const resume=appPrivacy\.prepareUpdateResume\(\);history\.replaceState\(history\.state,[^;]+updateResume[^;]+\);location\.reload\(\)/);
 assert.match(html,/<html data-app-access="pending">/);assert.match(html,/id="appUnlockDialog"/);assert.match(html,/filter:blur\(18px\)/);assert.match(html,/id="appLockSettingsBtn"/);
 assert.match(source,/user=next;cloudReady=false;cloudConflict=false;appPrivacy.authChanged\(next\)/);
 // Two independent browser caches with a shared owner-scoped Firestore policy.
 const docs=new Map(),listeners=new Map();let network=true;
 const snap=(path,metadata={fromCache:false,hasPendingWrites:false})=>({exists:()=>docs.has(path),data:()=>docs.get(path),metadata});
 const emit=path=>{for(const f of listeners.get(path)||[])f(snap(path));};
 const cloud={
  doc:(_db,...parts)=>parts.join('/'),serverTimestamp:()=>({server:true}),
  getDocFromServer:async path=>{if(!network)throw Error('offline');return snap(path)},
  onSnapshot:(path,options,f)=>{assert(options.includeMetadataChanges);if(!listeners.has(path))listeners.set(path,new Set);listeners.get(path).add(f);return()=>listeners.get(path).delete(f)},
  runTransaction:async(_db,fn)=>{if(!network)throw Error('offline');let change;const result=await fn({get:async p=>snap(p),set:(p,value)=>{change=[p,value]}});if(change){docs.set(...change);emit(change[0])}return result},
  signOut:async()=>{}
 };
 function device(initial=new Map(),session=new Map(),url="https://example.test/",visibility="visible"){
  const elements=new Map(),get=s=>{if(!elements.has(s))elements.set(s,new Element);return elements.get(s)};
  const document={documentElement:{dataset:{}},visibilityState:visibility,querySelectorAll:s=>[get(s)],listeners:{},addEventListener(n,f){this.listeners[n]=f}};
  const window={listeners:{},addEventListener(n,f){this.listeners[n]=f}};
  const localStorage={getItem:k=>initial.get(k)??null,setItem:(k,v)=>initial.set(k,v),removeItem:k=>initial.delete(k)};
  const api=vm.runInNewContext(block+'\nappPrivacy',{...ctx,document,window,localStorage,URL,location:{hostname:"example.test",origin:"https://example.test",href:url},history:{state:null,replaceState(){}},sessionStorage:{getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},$:get,fb:cloud,db:{},auth:{currentUser:account}});
  return {api,get,initial,session,document,window,state:()=>document.documentElement.dataset.appAccess,setup:async code=>{get('#appLockSettingsBtn').onclick();get('#appUnlockNew').value=code;get('#appUnlockConfirm').value=code;await get('#appUnlockSettingsForm').onsubmit({preventDefault})},unlock:async code=>{get('#appUnlockCode').value=code;await get('#appUnlockForm').onsubmit({preventDefault})}};
 }
 const path='users/'+uid+'/privacy/lock';
 const pc=device(new Map([[key,JSON.stringify({...record,delayMinutes:3})],[financialKey,'PC DATA']]));
 await pc.api.authChanged(account);assert.equal(pc.state(),'lock');assert.equal(docs.get(path).hash,record.hash);assert.equal(docs.get(path).revision,1);
 await pc.unlock('012345');assert.equal(pc.state(),'open');
 const phone=device(new Map([[key,JSON.stringify({...record,salt:'a'.repeat(32),hash:'b'.repeat(64),delayMinutes:9,biometric:{id:'local',key:'local'}})],[financialKey,'PHONE DATA']]));
 await phone.api.authChanged(account);assert.equal(phone.state(),'lock');await phone.unlock('012345');assert.equal(phone.state(),'open');
 assert.equal(JSON.parse(phone.initial.get(key)).delayMinutes,9);assert.equal(JSON.parse(phone.initial.get(key)).biometric.id,'local');
 const resumeUrl=token=>'https://example.test/?updated=1&updateResume='+token;
 const token=pc.api.prepareUpdateResume();assert(token);
 const updated=device(pc.initial,new Map(),resumeUrl(token));await updated.api.authChanged(account);assert.equal(updated.state(),'open');assert.equal(pc.session.size,0);assert(!pc.initial.has('financeAppUnlockV1:update-resume:v2'));
 const replay=device(pc.initial,new Map(),resumeUrl(token));await replay.api.authChanged(account);assert.equal(replay.state(),'lock');
 const expiredToken=pc.api.prepareUpdateResume();assert(expiredToken);now+=3*60000;
 const expired=device(pc.initial,new Map(),resumeUrl(expiredToken));await expired.api.authChanged(account);assert.equal(expired.state(),'lock');
 const normalToken=pc.api.prepareUpdateResume();assert(normalToken);
 const normal=device(pc.initial,new Map());await normal.api.authChanged(account);assert.equal(normal.state(),'lock');
 // Build 310/311 session-only grant is accepted during the first upgraded load.
 const legacyToken='legacy-token',legacySession=new Map([['financeAppUnlockV1:update-resume',JSON.stringify({nonce:legacyToken,uid,revision:1,salt:record.salt,issuedAt:now})]]);
 const legacy=device(pc.initial,legacySession,resumeUrl(legacyToken));await legacy.api.authChanged(account);assert.equal(legacy.state(),'open');assert.equal(legacySession.size,0);
 // Reload can begin while hidden. Its away timer counts from issuance.
 const hiddenToken=pc.api.prepareUpdateResume();now+=60000;
 const hidden=device(pc.initial,new Map(),resumeUrl(hiddenToken),'hidden');await hidden.api.authChanged(account);assert.equal(hidden.state(),'open');
 now+=120000;hidden.document.visibilityState='visible';hidden.document.listeners.visibilitychange();assert.equal(hidden.state(),'lock');
 // Slow Firebase module startup: verified cached policy permits this one update only.
 const slowToken=pc.api.prepareUpdateResume();const slow=device(pc.initial,new Map(),resumeUrl(slowToken));slow.api.unavailable();assert.equal(slow.state(),'open');await slow.api.recheckPolicy();assert.equal(slow.state(),'open');
 // A source which lost focus receives genuine foreground input before expiry.
 pc.window.listeners.blur();now+=60000;pc.document.listeners.pointerdown({isTrusted:true});now+=120000;pc.window.listeners.focus();assert.equal(pc.state(),'open');
 // Actual time away still locks, even if the first event is a touch.
 pc.window.listeners.blur();now+=180000;pc.document.listeners.touchstart({isTrusted:true});assert.equal(pc.state(),'lock');await pc.unlock('012345');
 const staleToken=pc.api.prepareUpdateResume();assert(staleToken);const staleCache=new Map(pc.initial);
 await pc.setup('987654');assert.equal(pc.state(),'open');assert.equal(phone.state(),'lock');assert.equal(docs.get(path).revision,2);assert.equal(slow.state(),'lock');
 const stale=device(staleCache,pc.session,resumeUrl(staleToken));await stale.api.authChanged(account);assert.equal(stale.state(),'lock');
 console.log('PASS: one-use persistent update grant, legacy compatibility, lost session, hidden reload, slow Firebase, active interaction and expired/changed policy protection');
 await phone.unlock('012345');assert.equal(phone.state(),'lock');await phone.unlock('987654');assert.equal(phone.state(),'open');
 assert(!JSON.stringify(docs.get(path)).includes('987654'));assert.deepEqual(Object.keys(docs.get(path)).sort(),['enabled','hash','revision','salt','updatedAt']);
 const tablet=device();await tablet.api.authChanged(account);assert.equal(tablet.state(),'lock');await tablet.unlock('987654');assert.equal(tablet.state(),'open');
 network=false;const offlineDevice=device(phone.initial);await offlineDevice.api.authChanged(account);assert.equal(offlineDevice.state(),'lock');await offlineDevice.unlock('987654');assert.equal(offlineDevice.state(),'open');
 const unknown=device();await unknown.api.authChanged(account);assert.equal(unknown.state(),'pending');network=true;
 pc.get('#appLockSettingsBtn').onclick();await pc.get('#appUnlockRemove').onclick();assert.equal(docs.get(path).enabled,false);assert.equal(docs.get(path).revision,3);assert(!phone.initial.has(key));assert(!tablet.initial.has(key));
 const old=device(new Map([[key,JSON.stringify(record)]]));await old.api.authChanged(account);assert.equal(old.state(),'open');assert(!old.initial.has(key));assert.equal(docs.get(path).revision,3);
 assert.equal(pc.initial.get(financialKey),'PC DATA');assert.equal(phone.initial.get(financialKey),'PHONE DATA');
 console.log('PASS: account migration, cross-device code change and removal, offline cache, device-specific settings, and unchanged financial records');
 console.log('PASS: app lock setup, validation, salted code, state transitions, cooldown, recovery, restored sessions, offline, disable and unchanged financial storage');
})().catch(e=>{console.error(e);process.exitCode=1});

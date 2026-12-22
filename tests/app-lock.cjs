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
const window={listeners:{},addEventListener(name,fn){this.listeners[name]=fn}};
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
let now=Date.now(),timerId=0;const timers=new Map();class TestDate extends Date{static now(){return now}}
const ctx={console,crypto:webcrypto,TextEncoder,Uint8Array,document,window,localStorage,location:{hostname:'example.test',origin:'https://example.test'},Date:TestDate,setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId},clearTimeout:id=>timers.delete(id),$:get,confirm:()=>true,auth:{},fb:{signOut:async()=>api.authChanged(null)}};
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
 disconnected.authChanged(account);state('lock');await submit('739159');state('open');get('#appLockSettingsBtn').onclick();get('#appUnlockRemove').onclick();assert(!storage.has(key));state('open');assert.equal(storage.get(financialKey),'SENTINEL: financial data must not change');
 assert.match(html,/<html data-app-access="pending">/);assert.match(html,/id="appUnlockDialog"/);assert.match(html,/filter:blur\(18px\)/);assert.match(html,/id="appLockSettingsBtn"/);
 assert.match(source,/user=next;cloudReady=false;cloudConflict=false;appPrivacy.authChanged\(next\)/);
 console.log('PASS: app lock setup, validation, salted code, state transitions, cooldown, recovery, restored sessions, offline, disable and unchanged financial storage');
})().catch(e=>{console.error(e);process.exitCode=1});

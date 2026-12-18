const DEFAULT={version:1,cards:[],bills:[],expenses:[],goals:[],workDaysPerWeek:6,oneTimeExpenses:[],payoffAdjustments:{weekly:[],monthly:[]}};
const FIREBASE_CONFIG={
  "apiKey": "AIzaSyDpA3Mt0wPwSZiAcbAv4s-q4nXz0r89cBE",
  "authDomain": "personal-finance-manager-6fdaf.firebaseapp.com",
  "projectId": "personal-finance-manager-6fdaf",
  "storageBucket": "personal-finance-manager-6fdaf.firebasestorage.app",
  "messagingSenderId": "990437896599",
  "appId": "1:990437896599:web:fb13725b6fb9a95ce054d2"
};
const LOCAL_KEY="creditCardManagerDatabaseV2",META_KEY="creditCardManagerFirebaseSyncV1";
let user=null,auth=null,db=null,fb=null,channel=null,saveTimer=null,databaseReady=false;
let localRevision=0,savedRevision=0,cloudWrite=Promise.resolve(),loadingCloud=false,cloudReady=false,remoteRevision=0,localUid=null,writeInFlight=false,cloudConflict=false;
let fundsMigrationPending=false;
let isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function saveLocal(){try{localStorage.setItem(LOCAL_KEY,JSON.stringify(data));localStorage.setItem(META_KEY,JSON.stringify({uid:localUid,revision:remoteRevision,dirty:localRevision>savedRevision}));return true}catch(e){console.warn("Could not save local database:",e);return false}}
function toast(message){const el=document.createElement("div");el.textContent=message;el.style.cssText="position:fixed;right:20px;bottom:20px;background:#111;color:#fff;padding:12px 16px;border-radius:10px;z-index:9999;box-shadow:0 4px 18px rgba(0,0,0,.25);font:14px system-ui,sans-serif";document.body.appendChild(el);setTimeout(()=>el.remove(),2200)}
function normalize(){const migrated=Number.isFinite(data.fundsBalance?.offset)&&!Number.isFinite(data.fundsBalance?.manualAmount);data={version:1,fundsBalance:data.fundsBalance??null,incomes:Array.isArray(data.incomes)?data.incomes:[],legacyExpenseArchive:Array.isArray(data.legacyExpenseArchive)?data.legacyExpenseArchive:[],payoffSettings:data.payoffSettings&&typeof data.payoffSettings==='object'?data.payoffSettings:null,bills:Array.isArray(data.bills)?data.bills.filter(b=>b&&typeof b.name==='string'&&Number.isFinite(Number(b.amount))&&Number(b.amount)>=0&&/^\d{4}-\d{2}-\d{2}$/.test(b.start)&&['daily','weekly','monthly','yearly','once'].includes(b.frequency)).map(b=>({...b,id:b.id||uid('bill'),category:b.category==='business'?'business':'personal',includePlanner:b.includePlanner!==false,amount:Number(b.amount),paid:b.paid&&typeof b.paid==='object'?b.paid:{}})):[],cards:Array.isArray(data.cards)?data.cards.map(c=>({...c,startingBalance:Number(c.startingBalance||0),creditLimit:Number(c.creditLimit||0),apr:Number(c.apr||0),minimumPayment:Number(c.minimumPayment||0),dueDay:c.dueDay?Number(c.dueDay):null,closingDay:c.closingDay?Number(c.closingDay):null,transactions:Array.isArray(c.transactions)?c.transactions.map(t=>({...t,amount:Number(t.amount||0)})):[]})):[],expenses:Array.isArray(data.expenses)?data.expenses.map(x=>({...x,amount:Number(x.amount||0),frequency:['daily','weekly','monthly'].includes(x.frequency)?x.frequency:'monthly'})):[],goals:Array.isArray(data.goals)?data.goals.map(x=>({...x,target:Number(x.target||0),current:Number(x.current||0),deadline:x.deadline||''})):[],workDaysPerWeek:Math.max(1,Math.min(7,Math.floor(Number(data.workDaysPerWeek)||6))),workWeek:Array.isArray(data.workWeek)?[...new Set(data.workWeek.filter(d=>Number.isInteger(d)&&d>=0&&d<=6))]:null,workDateOverrides:Object.fromEntries(Object.entries(data.workDateOverrides&&typeof data.workDateOverrides==='object'?data.workDateOverrides:{}).filter(([day,value])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&typeof value==='boolean')),oneTimeExpenses:Array.isArray(data.oneTimeExpenses)?data.oneTimeExpenses.map(x=>({...x,amount:Number(x.amount)||0,date:x.date||''})):[],minimumAmountOverrides:Object.fromEntries(Object.entries(data.minimumAmountOverrides||{}).filter(([key,value])=>/\|\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(Number(value))&&Number(value)>=0).map(([key,value])=>[key,Math.round(Number(value)*100)/100])),minimumCycleOverrides:Object.fromEntries(Object.entries(data.minimumCycleOverrides||{}).filter(([key,value])=>/\|\d{4}-\d{2}-\d{2}$/.test(key)&&value===true)),payoffCardAdjustments:Object.fromEntries(Object.entries(data.payoffCardAdjustments||{}).filter(([key,values])=>/^(weekly|monthly):[1-9]\d*$/.test(key)&&values&&typeof values==='object'&&!Array.isArray(values)).map(([key,values])=>[key,Object.fromEntries(Object.entries(values).filter(([id,amount])=>id&&Number.isFinite(Number(amount))&&Number(amount)>=0).map(([id,amount])=>[id,Math.round(Number(amount)*100)/100]))])),payoffAdjustments:Object.fromEntries(['weekly','monthly'].map(f=>[f,(Array.isArray(data.payoffAdjustments?.[f])?data.payoffAdjustments[f]:[]).filter(a=>Number.isInteger(Number(a.period))&&Number(a.period)>0&&Number.isFinite(Number(a.amount))&&Number(a.amount)>0).map(a=>({period:Number(a.period),amount:Number(a.amount),scope:a.scope==='once'?'once':'future'}))]))};data.fundsBalance=manualFundsRecord(data);return migrated}
function changed(){render();autoSaveDatabase()}
function autoSaveDatabase(){
  if(!data.payoffSettings)data.payoffSettings={frequency:$('#payoffFrequency').value,payment:$('#customPayment').value,startDate:$('#firstPaymentDate').value};
  localRevision++;const ok=saveLocal();notifyDebt(ok?'Changes saved on this device.':'Local save failed.',ok?'success':'error');
  clearTimeout(saveTimer);if(user&&cloudReady&&!cloudConflict)saveTimer=setTimeout(()=>saveCloud(),400);
  else setStatus("Saved on this device. Cloud sync is not ready.",false);
}
function cloudRef(uid){return fb.doc(db,"users",uid,"finance","state")}
function validSnapshot(value){if(!value||!Number.isInteger(value.revision)||value.revision<1||typeof value.payload!=="string")throw new Error("Invalid cloud database");const next=JSON.parse(value.payload);if(!next||!Array.isArray(next.cards))throw new Error("Invalid cloud records");return next;}
function applyRemote(snap){
  const value=snap.data(),next=validSnapshot(value);
  data=next;fundsMigrationPending=normalize();applyFinanceSettings();localUid=user.uid;remoteRevision=value.revision;localRevision=fundsMigrationPending?1:0;savedRevision=0;cloudConflict=false;saveLocal();queueFundsMigration();
  render();if(typeof renderPlanner==="function")renderPlanner();setStatus("Cloud sync: loaded.",true);
}
function queueFundsMigration(){
 if(!fundsMigrationPending||!cloudReady||!user||cloudConflict)return;
 fundsMigrationPending=false;const uid=user.uid,revision=remoteRevision;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(user?.uid===uid&&remoteRevision===revision)saveCloud()},400);
}
async function saveCloud(){
  clearTimeout(saveTimer);
  if(!user||!fb||!cloudReady||cloudConflict|| (localUid&&localUid!==user.uid)){setStatus("Cloud not ready or a conflict exists. Export a backup before resolving.",false);return false}
  const uid=user.uid,revision=localRevision,payload=JSON.stringify(data);
  if(new TextEncoder().encode(payload).length>900000){setStatus("Cloud data exceeds the safe size limit. Export a backup.",false);return false}
  const operation=async()=>{
    if(!user||user.uid!==uid||!cloudReady||cloudConflict)return false;
    const expected=remoteRevision;writeInFlight=true;setStatus("Cloud sync: saving…",false);
    try{
      const next=await fb.runTransaction(db,async tx=>{
        const ref=cloudRef(uid);const current=await tx.get(ref);
        const actual=current.exists()?current.data().revision:0;
        if(actual!==expected)throw new Error("CLOUD_CONFLICT");
        tx.set(ref,{payload,revision:expected+1,updatedAt:fb.serverTimestamp()});return expected+1;
      });
      if(!user||user.uid!==uid)return false;
      remoteRevision=next;localUid=uid;savedRevision=Math.max(savedRevision,revision);saveLocal();
      setStatus(localRevision===revision?"Cloud sync: saved successfully.":"Cloud sync: newer changes pending.",localRevision===revision);return true;
    }catch(error){
      if(error.message==="CLOUD_CONFLICT"){cloudConflict=true;setStatus("Cloud changed on another device. Export your local backup, then use Sync Now to reload the cloud.",false)}
      else setStatus("Cloud sync FAILED: "+(error.message||String(error)),false);
      return false;
    }finally{writeInFlight=false}
  };
  cloudWrite=cloudWrite.then(operation,operation);
  const ok=await cloudWrite;
  if(ok&&localRevision>revision&&user?.uid===uid){clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveCloud(),400)}
  return ok;
}
async function loadCloud({discardLocal=false}={}){
  if(!user||!fb)return;
  const uid=user.uid;cloudReady=false;fundsMigrationPending=false;loadingCloud=true;setStatus("Cloud sync: loading…",false);
  if(channel){channel();channel=null}
  try{
    const snap=await fb.getDocFromServer(cloudRef(uid));
    if(!user||user.uid!==uid)return;
    const dirty=localRevision>savedRevision;
    if(!discardLocal&&localUid&&localUid!==uid&&dirty){
      cloudConflict=true;setStatus("Local data belongs to another account. Export it before reloading cloud.",false);return;
    }
    if(snap.exists()){
      const value=snap.data();validSnapshot(value);
      if(discardLocal||!dirty){applyRemote(snap)}
      else if(localUid===uid&&remoteRevision===value.revision){setStatus("Local changes pending. Use Sync Now to upload.",false)}
      else{cloudConflict=true;setStatus("Local and cloud data differ. Export your backup before reloading cloud.",false)}
    }else{
      if(discardLocal||(localUid&&localUid!==uid)){data=structuredClone(DEFAULT);normalize();localRevision=savedRevision=0;render();if(typeof renderPlanner==="function")renderPlanner();}
      localUid=uid;remoteRevision=0;cloudConflict=false;saveLocal();setStatus("No cloud data yet. Import your JSON backup or use Sync Now.",false);
    }
    cloudReady=true;subscribe();queueFundsMigration();
  }catch(error){setStatus("Cloud sync FAILED: "+(error.message||String(error)),false)}
  finally{loadingCloud=false}
}
function subscribe(){
  if(channel)channel();
  const uid=user.uid;
  channel=fb.onSnapshot(cloudRef(uid),{includeMetadataChanges:true},snap=>{
    if(!user||user.uid!==uid||loadingCloud||writeInFlight||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
    if(!snap.exists()){if(remoteRevision!==0){cloudConflict=true;setStatus("Cloud data was removed. Export your local backup before syncing.",false)}return}
    try{
      const value=snap.data();validSnapshot(value);
      if(value.revision===remoteRevision)return;
      if(localRevision>savedRevision){cloudConflict=true;setStatus("Cloud changed on another device. Export local data before reloading cloud.",false);return}
      applyRemote(snap);
    }catch(e){setStatus("Could not read cloud records: "+e.message,false)}
  },error=>setStatus("Cloud listener failed: "+error.message,false));
}
async function signIn(){try{await fb.signInWithEmailAndPassword(auth,$("#authEmail").value.trim(),$("#authPassword").value);$("#authMessage").textContent="Signed in."}catch(e){$("#authMessage").textContent=e.message}}
async function signUp(){try{await fb.createUserWithEmailAndPassword(auth,$("#authEmail").value.trim(),$("#authPassword").value);$("#authMessage").textContent="Account created."}catch(e){$("#authMessage").textContent=e.message}}
async function syncNow(){
  if(cloudConflict){
    if(!confirm("Local and cloud data differ. Download a backup of local data, then reload the cloud version?"))return;
    download();cloudConflict=false;await loadCloud({discardLocal:true});return;
  }
  if(!cloudReady){await loadCloud();if(!cloudReady||cloudConflict)return}
  await saveCloud();
}
function openFile(){const input=$("#jsonFileInput");input.click()}
async function importJson(file){try{const imported=JSON.parse(await file.text());if(!imported||typeof imported!=="object"||!Array.isArray(imported.cards))throw new Error("JSON must contain a cards array");data=imported;normalize();databaseReady=true;changed();toast(user?"Imported and syncing to cloud":"Imported locally")}catch(e){alert("Could not import JSON: "+e.message)}}
async function saveFile(){saveLocal();if(user){await saveCloud()}else{download();setStatus("Saved locally and exported as JSON. Sign in to sync.",true)}}
function download(){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="credit-card-manager.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function loadLocalOrStarter(){
  try{
    const saved=localStorage.getItem(LOCAL_KEY),meta=JSON.parse(localStorage.getItem(META_KEY)||"{}");
    if(saved){data=JSON.parse(saved);const migrated=normalize();applyFinanceSettings();localUid=meta.uid||null;remoteRevision=Number(meta.revision)||0;localRevision=(meta.dirty||!meta.uid)?1:0;savedRevision=0;databaseReady=true;if(migrated)saveLocal();render();if(typeof renderPlanner==="function")renderPlanner();setStatus("Local database loaded. Sign in to sync.",true);return}
  }catch(e){console.warn(e)}
  data=structuredClone(DEFAULT);normalize();databaseReady=true;render();if(typeof renderPlanner==="function")renderPlanner();setStatus("Ready. Sign in or import your backup.",true);
}

// Remember interface preferences on this device, separate from financial cloud data.
let payoffRenderTimer;
function queuePayoffRender(){clearTimeout(payoffRenderTimer);payoffRenderTimer=setTimeout(()=>{if(!document.querySelector('#payoff.active'))return;try{calculatePayoff()}catch(e){console.error('Payoff calculation failed',e);document.querySelector('#amortizationTable').textContent='Unable to calculate payoff. Check payment settings and try again.'}},50);}
const UI_PREFS_KEY="creditCardManagerUiPreferencesV1";
function readUiPrefs(){try{const p=JSON.parse(localStorage.getItem(UI_PREFS_KEY)||"{}");return p&&typeof p==="object"?p:{}}catch(e){return {}}}
function applyFinanceSettings(){const s=data.payoffSettings;if(!s)return;if(['weekly','monthly'].includes(s.frequency))$('#payoffFrequency').value=s.frequency;if(s.payment!==undefined&&Number.isFinite(Number(s.payment)))$('#customPayment').value=s.payment;if(typeof s.startDate==='string')$('#firstPaymentDate').value=s.startDate;saveUiPrefs()}
function saveFinanceSettings(){if(!databaseReady)return;data.payoffSettings={frequency:$('#payoffFrequency').value,payment:$('#customPayment').value,startDate:$('#firstPaymentDate').value};changed()}
function saveUiPrefs(){try{localStorage.setItem(UI_PREFS_KEY,JSON.stringify({
  tab:document.querySelector(".tab.active")?.dataset.tab||"dashboard",
  frequency:$("#payoffFrequency").value,
  payment:$("#customPayment").value,
  startDate:$("#firstPaymentDate").value
}))}catch(e){console.warn("Could not save UI preferences:",e)}}
function activateSavedTab(name){
  const button=Array.from(document.querySelectorAll(".tab")).find(b=>b.dataset.tab===name);
  const panel=button&&document.getElementById(name);
  if(!button||!panel)return;
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach(x=>x.classList.remove("active"));
  button.classList.add("active");panel.classList.add("active");
  if(name==="transactions"){txMonthOpen.clear();renderTransactions();} if(name==="payoff")queuePayoffRender();if(name==='planner')window.renderPlanner?.();
}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{activateSavedTab(b.dataset.tab);saveUiPrefs()});
(function restoreUiPrefs(){
  const p=readUiPrefs();
  if(["weekly","monthly"].includes(p.frequency))$("#payoffFrequency").value=p.frequency;
  if(typeof p.payment==="string"&&p.payment!==""&&Number.isFinite(Number(p.payment))&&Number(p.payment)>=0)$("#customPayment").value=p.payment;
  if(typeof p.startDate==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p.startDate))$("#firstPaymentDate").value=p.startDate;
  if(typeof p.tab==="string")activateSavedTab(p.tab);
  ["change","input"].forEach(event=>["payoffFrequency","customPayment","firstPaymentDate"].forEach(id=>document.getElementById(id)?.addEventListener(event,saveUiPrefs)));
  if(document.querySelector('#payoff.active'))queuePayoffRender();
})();
$("#openBtn").onclick=openFile;
$("#saveBtn").onclick=saveFile;
$("#downloadBtn").onclick=download;
$("#importJsonBtn").onclick=()=>$("#jsonFileInput").click();
$("#jsonFileInput").onchange=async e=>{const file=e.target.files?.[0];if(file)await importJson(file);e.target.value=""};
$("#accountBtn").onclick=()=>{$("#authMessage").textContent=user?user.email:"";$("#signOutBtn").style.display=user?"block":"none";$("#authDialog").showModal()};
$("#closeAuthBtn").onclick=()=>$("#authDialog").close();
$("#authForm").onsubmit=async e=>{e.preventDefault();if(fb)await signIn();else $("#authMessage").textContent="Cloud connection is not ready."};
$("#signUpBtn").onclick=async()=>{if(fb)await signUp();else $("#authMessage").textContent="Cloud connection is not ready."};
$("#signOutBtn").onclick=async()=>{if(!auth||!fb)return;await fb.signOut(auth);$("#authDialog").close()};
$("#syncNowBtn").onclick=async()=>{await syncNow()};
$("#addCardBtn").onclick=addCard;$("#addCardDash").onclick=addCard;$("#addTxBtn").onclick=addTx;$("#closeModal").onclick=closeModal;$("#txCardFilter").onchange=renderTransactions;$("#txTypeFilter").onchange=renderTransactions;$("#payoffFrequency").onchange=calculatePayoff;$("#customPayment").onchange=queuePayoffRender;$("#customPayment").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();e.target.blur();queuePayoffRender();}});$("#calculateBtn").onclick=calculatePayoff;
$("#jsonFileInput").accept=".json,application/json";

loadLocalOrStarter();
['payoffFrequency','customPayment','firstPaymentDate'].forEach(id=>document.getElementById(id).addEventListener('change',saveFinanceSettings));
(async function startCloudClient(){
  try{
    const root="https://www.gstatic.com/firebasejs/13.5.1/";
    const [app,authApi,firestore]=await Promise.all([import(root+"firebase-app.js"),import(root+"firebase-auth.js"),import(root+"firebase-firestore.js")]);
    fb={...authApi,...firestore};const instance=app.initializeApp(FIREBASE_CONFIG);auth=fb.getAuth(instance);db=fb.getFirestore(instance);
    fb.onAuthStateChanged(auth,async next=>{
      clearTimeout(saveTimer);if(channel){channel();channel=null}
      user=next;cloudReady=false;cloudConflict=false;$("#syncNowBtn").style.display=user?"inline-flex":"none";
      if(user){$("#accountBtn").textContent="Account";$("#accountStatus").textContent="Cloud sync: "+user.email;await loadCloud()}
      else{$("#accountBtn").textContent="Sign In / Sync";$("#accountStatus").textContent="Cloud sync: not signed in";setStatus("Cloud sync: not signed in",false)}
    });
  }catch(error){console.error(error);setStatus("Firebase unavailable — local records remain available.",false)}
})();
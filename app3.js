const DEFAULT={version:1,cards:[],bills:[],expenses:[],goals:[],workDaysPerWeek:6,oneTimeExpenses:[],payoffAdjustments:{weekly:[],monthly:[]}};
const FIREBASE_CONFIG={
  "apiKey": "AIzaSyDpA3Mt0wPwSZiAcbAv4s-q4nXz0r89cBE",
  "authDomain": "personal-finance-manager-6fdaf.firebaseapp.com",
  "projectId": "personal-finance-manager-6fdaf",
  "storageBucket": "personal-finance-manager-6fdaf.firebasestorage.app",
  "messagingSenderId": "990437896599",
  "appId": "1:990437896599:web:fb13725b6fb9a95ce054d2"
};
const LOCAL_KEY=window.PFM_TEST_MODE?"pfm-integrity-test-170":"creditCardManagerDatabaseV2",META_KEY=window.PFM_TEST_MODE?LOCAL_KEY+"-meta":"creditCardManagerFirebaseSyncV1";
let databaseBlocked=false,blockedRaw=null;
let user=null,auth=null,db=null,fb=null,channel=null,saveTimer=null,databaseReady=false;
let localRevision=0,savedRevision=0,cloudWrite=Promise.resolve(),loadingCloud=false,cloudReady=false,remoteRevision=0,localUid=null,writeInFlight=false,cloudConflict=false;
let fundsMigrationPending=false;
let isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function saveLocal(){if(databaseBlocked)return false;try{
 const payload=JSON.stringify(data),priorMeta=localStorage.getItem(META_KEY);
 localStorage.setItem(META_KEY,JSON.stringify({uid:localUid,revision:remoteRevision,dirty:localRevision>savedRevision}));
 try{localStorage.setItem(LOCAL_KEY,payload)}catch(error){try{if(priorMeta===null)localStorage.removeItem(META_KEY);else localStorage.setItem(META_KEY,priorMeta)}catch{}throw error}
 return true
 }catch(e){console.warn("Could not save local database:",e);return false}}
function validateFinancialData(state){
 if(!state||typeof state!=='object'||!Array.isArray(state.cards))throw Error('Database must contain a cards array.');
 if(state.daretGroups!=null)window.daret?.validate(state.daretGroups);
 if(state.daretSavings!=null)window.daret?.validateSavings(state.daretSavings);
 if(state.phoneLines!=null||(Array.isArray(state.bills)&&state.bills.some(b=>b?.phoneMonths)))window.phoneLines?.validate(state);
 for(const k of ['bills','cards','expenses','goals','incomes','oneTimeExpenses'])if(state[k]!=null&&!Array.isArray(state[k]))throw Error('Invalid '+k+' collection. Original records are protected.');
 for(const b of state.bills||[])if(!b||typeof b.name!=='string'||!Number.isFinite(Number(b.amount))||Number(b.amount)<0||!billDateValid(b.start)||!['daily','weekly','monthly','yearly','once'].includes(b.frequency))throw Error('Invalid bill record: '+(b?.name||'unnamed')+'. Original records are protected.');
 for(const b of state.bills||[])if(b.amountType==='installment'||b.installment){
  const p=b.installment;if(!p||b.amountType!=='installment'||b.frequency==='once'||!billDateValid(p.asOf)||!Number.isFinite(p.balance)||p.balance<0||!Number.isFinite(p.paidAtAnchor)||p.paidAtAnchor<0||!['none','included','apr'].includes(p.interestType)||!Number.isFinite(p.apr)||p.apr<0||p.apr>100)throw Error('Invalid payment plan: '+b.name+'. Original records are protected.');
 }
 const validReceiptIdentity=r=>r.identityMode==null||(['driver','company'].includes(r.identityMode)&&typeof r.driver==='string'&&!!r.driver.trim()&&r.driver.length<=100&&(r.identityMode==='driver'||typeof r.business==='string'&&!!r.business.trim()&&r.business.length<=100));
 const fareValue=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 if(state.rideRates!=null&&(!validReceiptIdentity(state.rideRates)||!['base','mile','minute','minimum'].every(k=>fareValue(state.rideRates[k]))||typeof state.rideRates.business!=='string'||state.rideRates.cardFeeRate!=null&&(!fareValue(state.rideRates.cardFeeRate)||state.rideRates.cardFeeRate>10)))throw Error('Invalid private ride rates.');
 const validAdjustment=n=>typeof n==='number'&&Number.isFinite(n)&&n>=-100&&Number.isSafeInteger(Math.round(n*100));
 const methods=state.rideRates?.paymentMethods;
 if(methods!=null&&(!Array.isArray(methods)||methods.some(m=>!m||typeof m.id!=='string'||!(/^(cash|credit|pm-[a-z0-9-]+)$/i.test(m.id))||typeof m.name!=='string'||!m.name.trim()||m.name.length>60||!['none','cash','credit','percent','fixed'].includes(m.kind)||!fareValue(m.fee)||m.fee>({none:0,cash:0,credit:10,percent:100,fixed:100000})[m.kind])||new Set(methods.map(m=>m.id)).size!==methods.length))throw Error('Invalid payment methods.');
 const validPricing=r=>{
  if(!r||!['base','mile','minute','minimum'].every(k=>fareValue(r[k])))return false;
  if(r.hourlyRate!=null&&(!fareValue(r.hourlyRate)||r.hourlyRate<=0||r.hourlyRate>100000)||r.defaultDiscount!=null&&(!fareValue(r.defaultDiscount)||r.defaultDiscount>100)||r.defaultAdjustment!=null&&!validAdjustment(r.defaultAdjustment))return false;
  const t=r.travelTime;
  if(t!=null&&(!t||typeof t.enabled!=='boolean'||!fareValue(t.includedMinutesPerMile)||t.includedMinutesPerMile>1000||!fareValue(t.ratePerMinute)||t.ratePerMinute>1000))return false;
  const b=r.mileageBrackets;
  if(b==null)return true;
  if(typeof b!=='object'||Array.isArray(b)||!fareValue(b.secondRate)||!fareValue(b.thirdRate))return false;
  const {firstLimit:a,secondLimit:c,secondRate:y,thirdRate:z}=b;
  if(a===null)return c===null;
  if(!fareValue(a)||a>=10000||y>r.mile)return false;
  return c===null||fareValue(c)&&c>a&&c<=10000&&z<=y;
 };
 if(state.rideRates!=null&&!validPricing(state.rideRates))throw Error('Invalid private ride mileage brackets. Original records are protected.');
 if(state.privateRides!=null&&!Array.isArray(state.privateRides))throw Error('Invalid private rides collection.');
 for(const r of state.privateRides||[]){
  if(!r||!validReceiptIdentity(r)||!['id','pickup','dropoff','customer','business','email','phone'].every(k=>typeof r[k]==='string')||!r.id||!r.pickup.trim()||(r.dropoffAtEnd===true?r.dropoff.length>200||(!r.tripTiming?.endedAt&&r.dropoff!==''):!r.dropoff.trim())||!billDateValid(r.date)||r.paidOn!=null&&!billDateValid(r.paidOn)||!fareValue(r.miles)||!fareValue(r.minutes)||!r.quote||!['base','distance','duration','extra','minimumAdjustment','total'].every(k=>fareValue(r.quote[k]))||r.quote.total===0&&!(r.quote.method==='cash'&&r.quote.cashRoundingRule==='nearest'&&r.quote.cashRounding<0))throw Error('Invalid private ride record. Original records are protected.');
  if(r.pricingRates!=null&&!validPricing(r.pricingRates))throw Error('Invalid saved ride pricing rates. Original records are protected.');
  if(r.cardPayment!=null){
   const c=r.cardPayment;
   if(!r.paidOn||r.quote.method!=='credit'||typeof c!=='object'||Array.isArray(c)||!['idCheck,last4,name','entryMethod,idCheck,last4,name'].includes(Object.keys(c).sort().join(','))||c.entryMethod!=null&&!['tap','chip'].includes(c.entryMethod)||typeof c.name!=='string'||c.name.length>100||/\d{6,}/.test(c.name.replace(/[ -]/g,''))||typeof c.last4!=='string'||c.last4&&!/^\d{4}$/.test(c.last4)||!['not_checked','matched','mismatch','unavailable'].includes(c.idCheck))throw Error('Invalid ride card payment details. Original records are protected.');
  }
  const validTimestamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t));
  if(r.completedAt!=null&&!validTimestamp(r.completedAt))throw Error('Invalid ride completion timestamp. Original records are protected.');
  if(r.authorizations!=null){
   if(!Array.isArray(r.authorizations)||r.authorizations.length>5)throw Error('Invalid ride authorizations. Original records are protected.');
   for(const a of r.authorizations){
    if(!a||Object.keys(a).sort().join(',')!=='amount,method,methodLabel,signature,signedAt,signer,text'||typeof a.signer!=='string'||!a.signer.trim()||a.signer.length>100||/\d{6,}/.test(a.signer.replace(/[ -]/g,''))||!validTimestamp(a.signedAt)||!fareValue(a.amount)||a.amount<=0||!['cash','credit','custom'].includes(a.method)||typeof a.methodLabel!=='string'||!a.methodLabel.trim()||a.methodLabel.length>60||a.text!=='I confirm that I requested this transportation service, agree to the fare and payment method shown, and authorize the stated payment.'||typeof a.signature!=='string'||a.signature.length>3584)throw Error('Invalid ride authorization. Original records are protected.');
    let count=0,first=null,distinct=false;
    for(const stroke of a.signature.split('.')){
     if(!/^(?:[0-9a-f]{6})+$/.test(stroke))throw Error('Invalid ride signature. Original records are protected.');
     for(let i=0;i<stroke.length;i+=6){const point=stroke.slice(i,i+6);if(parseInt(point.slice(0,3),16)>1000||parseInt(point.slice(3),16)>1000||++count>512)throw Error('Invalid ride signature. Original records are protected.');if(first===null)first=point;else if(point!==first)distinct=true}
    }
    if(!distinct)throw Error('Invalid ride signature. Original records are protected.');
   }
  }
  const fare=r.quote,cents=n=>Math.round(n*100);
  if(r.extraCharges!=null){
   const items=r.extraCharges;
   if(!Array.isArray(items)||!r.tripTiming?.startedAt||items.some(x=>typeof x?.description!=='string'||!x.description.trim()||x.description.length>100||!fareValue(x.amount)||x.amount<=0||cents(x.amount)/100!==x.amount)||items.reduce((n,x)=>n+cents(x.amount),0)!==cents(fare.extra)||fare.extra>100000)throw Error('Invalid itemized ride charges.');
  }
  if(fare.methodLabel!=null&&(typeof fare.methodLabel!=='string'||fare.methodLabel.length>60))throw Error('Invalid payment method name.');
  if(r.tripTiming!=null&&r.dropoffAtEnd===true&&(fare.fareType==='rideshare'||fare.fareType==='mileage'&&!r.pricingRates?.travelTime?.enabled)){
   const t=r.tripTiming;
   if(!validTimestamp(t.startedAt)||t.endedAt!=null&&(!validTimestamp(t.endedAt)||Date.parse(t.endedAt)<Date.parse(t.startedAt))||fare.travelTimeAdjustment!=null)throw Error('Invalid trip timing.');
  }else if(r.tripTiming!=null&&fare.fareType==='hourly'){
   const t=r.tripTiming;
   if(!validTimestamp(t.startedAt)||fare.travelTimeAdjustment!=null)throw Error('Invalid hourly trip start.');
   if(t.endedAt!=null){
    const minutes=Math.round((Date.parse(t.endedAt)-Date.parse(t.startedAt))/600)/100;
    if(!validTimestamp(t.endedAt)||minutes<=0||minutes>100000||minutes!==r.minutes)throw Error('Invalid hourly duration.');
   }
  }else if(r.tripTiming!=null){
   const t=r.tripTiming,rate=r.pricingRates?.travelTime;
   if(!t||fare.fareType!=='mileage'||rate?.enabled!==true||!validTimestamp(t.startedAt)||t.endedAt!=null&&!validTimestamp(t.endedAt))throw Error('Invalid ride trip timestamps.');
   if(t.endedAt!=null){
    const elapsed=(Date.parse(t.endedAt)-Date.parse(t.startedAt))/60000;
    const expected=Math.round(Math.max(0,elapsed-r.miles*rate.includedMinutesPerMile)*rate.ratePerMinute*100+1e-8);
    if(elapsed<0||elapsed>100000||!fareValue(fare.travelTimeAdjustment)||cents(fare.travelTimeAdjustment)!==expected)throw Error('Invalid ride travel time adjustment.');
   }else if(fare.travelTimeAdjustment!=null)throw Error('Invalid unfinished ride travel time adjustment.');
  }else if(fare.travelTimeAdjustment!=null)throw Error('Invalid ride travel time adjustment.');
  if(fare.adjustmentRule!=null&&!['distance-surge-final-discount','mileage-hourly-surge-final-discount'].includes(fare.adjustmentRule))throw Error('Invalid ride adjustment rule.');
  if(fare.fareType!=null){
   if(!['mileage','hourly','rideshare'].includes(fare.fareType))throw Error('Invalid ride fare calculation type.');
   if(fare.fareType==='mileage'&&(fare.duration!==0||r.miles<=0))throw Error('Invalid mileage fare.');
   if(fare.fareType==='hourly'&&(!fareValue(fare.hourlyRate)||fare.hourlyRate<=0||fare.hourlyRate>100000||r.minutes<=0||fare.base!==0||fare.distance!==0||fare.minimumAdjustment!==0||cents(fare.duration)!==Math.round(cents(r.minutes)*cents(fare.hourlyRate)/6000)))throw Error('Invalid hourly fare.');
   if(fare.fareType==='rideshare'&&(!fareValue(fare.appFare)||fare.appFare<=0||fare.base!==fare.appFare||fare.distance!==0||fare.duration!==0||fare.minimumAdjustment!==0))throw Error('Invalid rideshare fare.');
   const gross=['base','distance','duration','minimumAdjustment'].reduce((sum,k)=>sum+cents(fare[k]),0);
   if(fare.adjustmentPercent!=null||fare.adjustmentAmount!=null){
    const p=fare.adjustmentPercent,a=fare.adjustmentAmount;
    const basis=fare.adjustmentRule!=null?(p<0?gross+cents(fare.extra)+cents(fare.travelTimeAdjustment??0):cents(fare.fareType==='mileage'?fare.distance:fare.fareType==='hourly'?fare.duration:fare.base)):gross;
    if(fare.adjustmentRule==='mileage-hourly-surge-final-discount'&&fare.fareType==='rideshare'&&p>0||fare.discountPercent!=null||fare.discountAmount!=null||!validAdjustment(p)||typeof a!=='number'||!Number.isFinite(a)||cents(a)!==Math.sign(p)*Math.round(basis*Math.abs(cents(p))/10000))throw Error('Invalid ride surge/discount.');
   }else if(fare.adjustmentRule!=null||!fareValue(fare.discountPercent)||fare.discountPercent>100||!fareValue(fare.discountAmount)||cents(fare.discountAmount)!==Math.round(gross*cents(fare.discountPercent)/10000))throw Error('Invalid ride discount.');
  }else if(fare.adjustmentRule!=null||fare.discountAmount!=null||fare.discountPercent!=null||fare.adjustmentAmount!=null||fare.adjustmentPercent!=null)throw Error('Invalid legacy ride discount.');

  validateRideCharge(r.quote);
 }
 function validateRideCharge(q){
  const cents=n=>Math.round(n*100);
  if(!q||!['base','distance','duration','extra','minimumAdjustment','total'].every(k=>fareValue(q[k])))throw Error('Invalid payment amount.');
  const subtotal=['base','distance','duration','extra','minimumAdjustment'].reduce((s,k)=>s+Math.round(q[k]*100),0)+Math.round((q.adjustmentAmount??-(q.discountAmount||0))*100)+Math.round((q.travelTimeAdjustment??0)*100);
  if(!Number.isSafeInteger(subtotal)||subtotal<0)throw Error('Invalid ride subtotal.');
  let adjustment=0;
  if(q.method!=null){
   if(!['cash','credit','custom'].includes(q.method)||typeof q.customMethod!=='string'||q.method==='custom'&&(!q.customMethod.trim()||q.customMethod.length>60)||!fareValue(q.processingRate)||q.processingRate>10||!fareValue(q.processingFee)||!Number.isFinite(q.cashRounding)||q.cashRoundingRule!=null&&(q.method!=='cash'||q.cashRoundingRule!=='nearest'))throw Error('Invalid ride payment method. Original records are protected.');
   const fee=q.method==='credit'?Math.round(subtotal*Math.round(q.processingRate*100)/10000):0;
   // Unmarked legacy receipts used ceiling rounding.
   const remainder=subtotal%100;
   const rounding=q.method!=='cash'?0:q.cashRoundingRule==='nearest'&&remainder<50?-remainder:(100-remainder)%100;
   if(Math.round(q.processingFee*100)!==fee||q.cashRounding!==rounding/100||q.method!=='credit'&&q.processingRate!==0)throw Error('Invalid ride payment adjustment. Original records are protected.');
   const type=q.customFeeType??'fixed',value=q.customFeeValue??0,customFee=q.customFee??0;
   if(!['fixed','percent'].includes(type)||!fareValue(value)||value>(type==='percent'?100:100000)||!fareValue(customFee)||q.method!=='custom'&&value!==0)throw Error('Invalid custom payment fee. Original records are protected.');
   const cash=cents(q.splitCash??0);
   if(q.splitCash!=null&&(q.method!=='custom'||type!=='percent'||!fareValue(q.splitCash)||cash/100!==q.splitCash||cash<=0||cash>=subtotal))throw Error('Invalid split payment.');
   const custom=q.method==='custom'?(type==='percent'?Math.round((subtotal-cash)*Math.round(value*100)/10000):Math.round(value*100)):0;
   if(Math.round(customFee*100)!==custom)throw Error('Invalid custom payment fee. Original records are protected.');
   adjustment=fee+rounding+custom;
  }
  if(Math.round(q.total*100)!==subtotal+adjustment)throw Error('Invalid ride total. Original records are protected.');
  return subtotal;
 }
 const arrangements=new Map();
 for(const r of state.privateRides||[]){
  if(r.settledAt!=null&&(typeof r.settledAt!=='string'||!Number.isFinite(Date.parse(r.settledAt))||new Date(r.settledAt).toISOString()!==r.settledAt||!r.dropoff.trim()||r.dropoffAtEnd&&!r.tripTiming?.endedAt))throw Error('Invalid payment timestamp or incomplete ride.');
  if(r.arrangementId!=null){
   if(typeof r.arrangementId!=='string'||!/^M-[A-Z0-9]+-[A-Z0-9]{1,8}$/.test(r.arrangementId)||!r.customer.trim()||r.paidOn||r.cardPayment||r.quote.method!=null||r.quote.methodLabel!=='Pay later')throw Error('Invalid multi-trip ride.');
   if(!arrangements.has(r.arrangementId))arrangements.set(r.arrangementId,[]);
   arrangements.get(r.arrangementId).push(r);
  }else if(r.settlement!=null||r.settledAt!=null){
   const saved=r.settlement;
   if(!r.settledAt||saved?.at!==r.settledAt||!Array.isArray(saved.parts)||saved.parts.length!==1||!r.quote.method||Object.keys({...saved.parts[0],...r.quote}).some(k=>saved.parts[0][k]!==r.quote[k]))throw Error('Invalid single trip receipt.');
   if(saved.originalQuote&&validateRideCharge(saved.originalQuote)!==validateRideCharge(r.quote))throw Error('Invalid original fare.');
  }
 }
 for(const trips of arrangements.values()){
  const first=trips[0],receipts=trips.filter(t=>t.settlement!=null);
  if(trips.some(t=>t.settledAt!==first.settledAt||t.customer!==first.customer||t.email!==first.email||t.phone!==first.phone))throw Error('Inconsistent arrangement.');
  if(!first.settledAt&&!receipts.length)continue;
  const saved=receipts[0]?.settlement;
  if(!first.settledAt||trips.length<2||receipts.length!==1||saved.at!==first.settledAt||!Array.isArray(saved.parts)||!saved.parts.length)throw Error('Invalid combined receipt.');
  const paid=saved.parts.reduce((sum,q)=>{
   if(!q?.method||q.splitCash||saved.parts.length>1&&q.method==='cash')throw Error('Invalid payment split.');
   return sum+validateRideCharge(q);
  },0);
  if(paid!==trips.reduce((sum,t)=>sum+Math.round(t.quote.total*100),0))throw Error('Incomplete arrangement payment.');
 }
 if(state.maximumDailyIncome!=null&&(!Number.isFinite(state.maximumDailyIncome)||state.maximumDailyIncome<0))throw Error('Invalid maximum daily income. Original records are protected.');
 for(const c of state.cards){if(!c||typeof c!=='object'||c.transactions!=null&&!Array.isArray(c.transactions))throw Error('Invalid card transactions.');for(const t of c.transactions||[])if(!t||!billDateValid(t.date)||t.amount==null||!Number.isFinite(Number(t.amount))||Number(t.amount)<0)throw Error('Invalid credit card transaction; original record protected.')}
 for(const b of state.bills||[])for(const [key,paid] of Object.entries(b.paid||{}))if(paid&&!billDateValid(key)&&!billExtraKeyValid(b,key))throw Error('Invalid paid occurrence date on '+b.name+'; original record protected.');
 return state;
}
function toast(message){const el=document.createElement("div");el.textContent=message;el.style.cssText="position:fixed;right:20px;bottom:20px;background:#111;color:#fff;padding:12px 16px;border-radius:10px;z-index:9999;box-shadow:0 4px 18px rgba(0,0,0,.25);font:14px system-ui,sans-serif";document.body.appendChild(el);setTimeout(()=>el.remove(),2200)}
function normalize(){validateFinancialData(data);const original=data;const migrated=Number.isFinite(data.fundsBalance?.offset)&&!Number.isFinite(data.fundsBalance?.manualAmount);data={...data,version:data.version??1,fundsBalance:data.fundsBalance??null,incomes:Array.isArray(data.incomes)?data.incomes:[],legacyExpenseArchive:Array.isArray(data.legacyExpenseArchive)?data.legacyExpenseArchive:[],payoffSettings:data.payoffSettings&&typeof data.payoffSettings==='object'?data.payoffSettings:null,bills:Array.isArray(data.bills)?data.bills.filter(b=>b&&typeof b.name==='string'&&Number.isFinite(Number(b.amount))&&Number(b.amount)>=0&&/^\d{4}-\d{2}-\d{2}$/.test(b.start)&&['daily','weekly','monthly','yearly','once'].includes(b.frequency)).map(b=>({...b,id:b.id||uid('bill'),category:b.category==='business'?'business':'personal',amount:Number(b.amount),paid:b.paid&&typeof b.paid==='object'?b.paid:{}})):[],cards:Array.isArray(data.cards)?data.cards.map(c=>({...c,startingBalance:Number(c.startingBalance||0),creditLimit:Number(c.creditLimit||0),apr:Number(c.apr||0),minimumPayment:Number(c.minimumPayment||0),dueDay:c.dueDay?Number(c.dueDay):null,closingDay:c.closingDay?Number(c.closingDay):null,transactions:Array.isArray(c.transactions)?c.transactions.map(t=>({...t,amount:Number(t.amount||0)})):[]})):[],expenses:Array.isArray(data.expenses)?data.expenses.map(x=>({...x,amount:Number(x.amount||0),frequency:['daily','weekly','monthly'].includes(x.frequency)?x.frequency:'monthly'})):[],goals:Array.isArray(data.goals)?data.goals.map(x=>({...x,target:Number(x.target||0),current:Number(x.current||0),deadline:x.deadline||''})):[],workDaysPerWeek:Math.max(1,Math.min(7,Math.floor(Number(data.workDaysPerWeek)||6))),workWeek:Array.isArray(data.workWeek)?[...new Set(data.workWeek.filter(d=>Number.isInteger(d)&&d>=0&&d<=6))]:null,workDateOverrides:Object.fromEntries(Object.entries(data.workDateOverrides&&typeof data.workDateOverrides==='object'?data.workDateOverrides:{}).filter(([day,value])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&typeof value==='boolean')),oneTimeExpenses:Array.isArray(data.oneTimeExpenses)?data.oneTimeExpenses.map(x=>({...x,amount:Number(x.amount)||0,date:x.date||''})):[],minimumAmountOverrides:Object.fromEntries(Object.entries(data.minimumAmountOverrides||{}).filter(([key,value])=>/\|\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(Number(value))&&Number(value)>=0).map(([key,value])=>[key,Math.round(Number(value)*100)/100])),minimumCycleOverrides:Object.fromEntries(Object.entries(data.minimumCycleOverrides||{}).filter(([key,value])=>/\|\d{4}-\d{2}-\d{2}$/.test(key)&&value===true)),payoffCardAdjustments:Object.fromEntries(Object.entries(data.payoffCardAdjustments||{}).filter(([key,values])=>/^(weekly|monthly):[1-9]\d*$/.test(key)&&values&&typeof values==='object'&&!Array.isArray(values)).map(([key,values])=>[key,Object.fromEntries(Object.entries(values).filter(([id,amount])=>id&&Number.isFinite(Number(amount))&&Number(amount)>=0).map(([id,amount])=>[id,Math.round(Number(amount)*100)/100]))])),payoffAdjustments:Object.fromEntries(['weekly','monthly'].map(f=>[f,(Array.isArray(data.payoffAdjustments?.[f])?data.payoffAdjustments[f]:[]).filter(a=>Number.isInteger(Number(a.period))&&Number(a.period)>0&&Number.isFinite(Number(a.amount))&&Number(a.amount)>=0).map(a=>({period:Number(a.period),amount:Number(a.amount),scope:a.scope==='once'?'once':'future'}))]))};data.fundsBalance=manualFundsRecord(data);
 for(const k of ['bills','cards','expenses','goals','incomes','oneTimeExpenses'])if((original[k]||[]).length!==data[k].length){data=original;throw Error('Normalization would remove '+k+'; no changes saved.')}
 for(const k of ['minimumAmountOverrides','minimumCycleOverrides','payoffCardAdjustments','workDateOverrides'])if(Object.keys(original[k]||{}).length!==Object.keys(data[k]||{}).length){data=original;throw Error('Normalization would remove '+k+'; no changes saved.')}
 for(const [k,v] of Object.entries(original.payoffCardAdjustments||{}))if(Object.keys(v||{}).length!==Object.keys(data.payoffCardAdjustments[k]||{}).length){data=original;throw Error('Normalization would remove card payment overrides; no changes saved.')}
 for(const k of ['weekly','monthly'])if((original.payoffAdjustments?.[k]||[]).length!==data.payoffAdjustments[k].length){data=original;throw Error('Normalization would remove payment adjustments; no changes saved.')}
 const phoneMigrated=window.phoneLines?.migratePayments(data)??data;const phoneChanged=phoneMigrated!==data;data=phoneMigrated;
 return migrated||phoneChanged}
function changed(){render();return autoSaveDatabase()}
function autoSaveDatabase(){
  if(databaseBlocked){setStatus('Data protection: saving is blocked. Export JSON and resolve the invalid records.',false);return false;}
  if(!data.payoffSettings)data.payoffSettings={frequency:$('#payoffFrequency').value,payment:$('#customPayment').value,startDate:$('#firstPaymentDate').value};
  try{validateFinancialData(data)}catch(e){setStatus(e.message,false);notifyDebt(e.message,'error');return false}
  localRevision++;const ok=saveLocal();if(!ok)localRevision--;notifyDebt(ok?'Changes saved on this device.':'Local save failed.',ok?'success':'error');
  clearTimeout(saveTimer);if(ok&&user&&cloudReady&&!cloudConflict)saveTimer=setTimeout(()=>saveCloud(),400);
  else setStatus(ok?"Saved on this device. Cloud sync is not ready.":"Local save failed. Changes were not synchronized.",false);
  return ok;
}
function cloudRef(uid){return fb.doc(db,"users",uid,"finance","state")}
function validSnapshot(value){if(!value||!Number.isInteger(value.revision)||value.revision<1||typeof value.payload!=="string")throw new Error("Invalid cloud database");const next=JSON.parse(value.payload);if(!next||!Array.isArray(next.cards))throw new Error("Invalid cloud records");return next;}
function applyRemote(snap){
  const value=snap.data(),next=validSnapshot(value),previous=data;
  try{data=next;fundsMigrationPending=normalize();}catch(e){data=previous;cloudConflict=true;throw e;}
  databaseBlocked=false;blockedRaw=null;applyFinanceSettings();localUid=user.uid;remoteRevision=value.revision;localRevision=fundsMigrationPending?1:0;savedRevision=0;cloudConflict=false;saveLocal();queueFundsMigration();
  render();if(typeof renderPlanner==="function")renderPlanner();setStatus("Cloud sync: loaded.",true);
}
function queueFundsMigration(){
 if(!fundsMigrationPending||!cloudReady||!user||cloudConflict)return;
 fundsMigrationPending=false;const uid=user.uid,revision=remoteRevision;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(user?.uid===uid&&remoteRevision===revision)saveCloud()},400);
}
async function saveCloud(){
  clearTimeout(saveTimer);
  if(databaseBlocked||!user||!fb||!cloudReady||cloudConflict|| (localUid&&localUid!==user.uid)){setStatus("Cloud not ready or a conflict exists. Export JSON before resolving.",false);return false}
  const uid=user.uid;let revision=localRevision;
  const operation=async()=>{
    if(databaseBlocked||!user||user.uid!==uid||!cloudReady||cloudConflict)return false;
    revision=localRevision;try{validateFinancialData(data)}catch(e){setStatus(e.message,false);return false}const payload=JSON.stringify(data);
    if(new TextEncoder().encode(payload).length>900000){setStatus('Cloud data exceeds the safe size limit. Export JSON.',false);return false}
    const expected=remoteRevision;if(expected>0&&revision<=savedRevision)return true;writeInFlight=true;setStatus("Cloud sync: saving…",false);
    try{
      const next=await fb.runTransaction(db,async tx=>{
        const ref=cloudRef(uid);const current=await tx.get(ref);
        const actual=current.exists()?current.data().revision:0;
        if(actual!==expected)throw new Error("CLOUD_CONFLICT");
        if(current.exists())validSnapshot(current.data());
        tx.set(ref,{payload,revision:expected+1,updatedAt:fb.serverTimestamp()});return expected+1;
      });
      if(!user||user.uid!==uid)return false;
      remoteRevision=next;localUid=uid;savedRevision=Math.max(savedRevision,revision);saveLocal();
      setStatus(localRevision===revision?"Cloud sync: saved successfully.":"Cloud sync: newer changes pending.",localRevision===revision);return true;
    }catch(error){
      if(error.message==="CLOUD_CONFLICT"){cloudConflict=true;setStatus("Cloud changed on another device. Export your local JSON, then use Sync Now to reload the cloud.",false)}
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
  if(databaseBlocked||!user||!fb)return;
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
      else{cloudConflict=true;setStatus("Local and cloud data differ. Export your JSON before reloading cloud.",false)}
    }else{
      if(discardLocal||(localUid&&localUid!==uid)){data=structuredClone(DEFAULT);normalize();localRevision=savedRevision=0;render();if(typeof renderPlanner==="function")renderPlanner();}
      localUid=uid;remoteRevision=0;cloudConflict=false;saveLocal();setStatus("No cloud data yet. Import your JSON file or use Sync Now.",false);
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
    if(!snap.exists()){if(remoteRevision!==0){cloudConflict=true;setStatus("Cloud data was removed. Export your local JSON before syncing.",false)}return}
    try{
      const value=snap.data();validSnapshot(value);
      if(value.revision<=remoteRevision)return;
      if(localRevision>savedRevision||document.querySelector('dialog[open],.modal:not(.hidden)')){cloudConflict=true;setStatus("Cloud changed on another device. Export local data before reloading cloud.",false);return}
      applyRemote(snap);
    }catch(e){setStatus("Could not read cloud records: "+e.message,false)}
  },error=>setStatus("Cloud listener failed: "+error.message,false));
}
async function signIn(){appPrivacy.beginSignIn();try{await fb.signInWithEmailAndPassword(auth,$("#authEmail").value.trim(),$("#authPassword").value);$("#authMessage").textContent="Signed in."}catch(e){appPrivacy.failedSignIn();$("#authMessage").textContent=e.message}}
async function signUp(){appPrivacy.beginSignIn();try{await fb.createUserWithEmailAndPassword(auth,$("#authEmail").value.trim(),$("#authPassword").value);$("#authMessage").textContent="Account created."}catch(e){appPrivacy.failedSignIn();$("#authMessage").textContent=e.message}}
async function syncNow(){
  const button=$("#syncNowBtn");
  if(button.disabled)return;
  const feedback=(message,kind)=>notifyDebt("Cloud sync: "+message,kind);
  const failure=()=>{const status=$("#status")?.textContent?.trim()||"";feedback(status.replace(/^Cloud sync(?::| FAILED:)?\s*/i,"")||"Unable to sync. Try again.","error")};
  button.disabled=true;button.setAttribute("aria-busy","true");
  feedback("Checking…","info");
  try{
    if(!user||!fb){feedback("Sign in to sync.","error");return}
    if(cloudConflict){
      if(!confirm("Local and cloud data differ. Reload the cloud version? This replaces your local records. Cancel and export JSON first if you need a copy.")){feedback("Canceled. Local records kept.","info");return}
      cloudConflict=false;await loadCloud({discardLocal:true});
      if(cloudReady&&!cloudConflict)feedback("Cloud records reloaded.","success");else failure();
      return;
    }
    if(!cloudReady){await loadCloud();if(!cloudReady||cloudConflict){failure();return}}
    const hadChanges=remoteRevision===0||localRevision>savedRevision;
    if(!await saveCloud()){failure();return}
    if(localRevision>savedRevision){feedback("Newer changes pending.","info");return}
    feedback(hadChanges?"Synced successfully.":"No local changes to sync.","success");
  }catch(error){feedback("Unable to sync. "+(error.message||String(error)),"error")}
  finally{button.disabled=false;button.removeAttribute("aria-busy")}
}
function openFile(){const input=$("#jsonFileInput");input.click()}
async function importJson(file){const previous=data,previousBlocked=databaseBlocked,previousRaw=blockedRaw,previousRevision=localRevision;try{
 const imported=JSON.parse(await file.text());validateFinancialData(imported);
 if(!confirm('Replace this device’s financial records with the selected JSON? This replaces the current records. Cancel and export JSON first if you need a copy.'))return;
 data=imported;normalize();databaseBlocked=false;blockedRaw=null;databaseReady=true;clearTimeout(saveTimer);localRevision++;if(!saveLocal())throw Error('Local save failed. Original records preserved.');render();setStatus('Imported locally. Use Sync Now to upload after reviewing.',true);
 }catch(e){data=previous;databaseBlocked=previousBlocked;blockedRaw=previousRaw;localRevision=previousRevision;alert('Could not import JSON: '+e.message)}}
async function saveFile(){saveLocal();if(user){await saveCloud()}else{download();setStatus("Saved locally and exported as JSON. Sign in to sync.",true)}}
function download(){const blob=new Blob([blockedRaw||JSON.stringify(window.daretShare?{...data,daretGroups:window.daretShare.merge(data.daretGroups||[])}:data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="credit-card-manager.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function loadLocalOrStarter(){
  try{
    const saved=localStorage.getItem(LOCAL_KEY),meta=JSON.parse(localStorage.getItem(META_KEY)||"{}");
    if(saved){data=JSON.parse(saved);const migrated=normalize();applyFinanceSettings();localUid=meta.uid||null;remoteRevision=Number(meta.revision)||0;localRevision=(meta.dirty||!meta.uid)?1:0;savedRevision=0;databaseReady=true;if(migrated&&!saveLocal())throw Error('Could not preserve pre-migration backup.');render();if(typeof renderPlanner==="function")renderPlanner();setStatus("Local database loaded. Sign in to sync.",true);return}
  }catch(e){console.warn(e);databaseBlocked=true;blockedRaw=localStorage.getItem(LOCAL_KEY);alert('Saved data could not be loaded safely. No writes are allowed. Export JSON before proceeding. '+e.message)}
  data=structuredClone(DEFAULT);normalize();databaseReady=true;render();if(typeof renderPlanner==="function")renderPlanner();setStatus(databaseBlocked?'Data protection: saved records were preserved. Export JSON; saving blocked.':'Ready. Sign in or import your JSON file.',!databaseBlocked);
}

// Remember interface preferences on this device, separate from financial cloud data.
let payoffRenderTimer;
function queuePayoffRender(){clearTimeout(payoffRenderTimer);payoffRenderTimer=setTimeout(()=>{if(!document.querySelector('#payoff.active'))return;try{calculatePayoff()}catch(e){console.error('Payoff calculation failed',e);document.querySelector('#amortizationTable').textContent='Unable to calculate payoff. Check payment settings and try again.'}},50);}
const UI_PREFS_KEY=window.PFM_TEST_MODE?'pfm-test-ui-170':'creditCardManagerUiPreferencesV1';
function readUiPrefs(){try{const p=JSON.parse(localStorage.getItem(UI_PREFS_KEY)||"{}");return p&&typeof p==="object"?p:{}}catch(e){return {}}}
function applyFinanceSettings(){const s=data.payoffSettings;if(!s)return;if(['weekly','monthly'].includes(s.frequency))$('#payoffFrequency').value=s.frequency;if(s.payment!==undefined&&Number.isFinite(Number(s.payment)))$('#customPayment').value=s.payment;if(typeof s.startDate==='string')$('#firstPaymentDate').value=s.startDate;saveUiPrefs()}
function saveFinanceSettings(){if(!databaseReady)return;data.payoffSettings={frequency:$('#payoffFrequency').value,payment:$('#customPayment').value,startDate:$('#firstPaymentDate').value};changed()}
function saveUiPrefs(){try{localStorage.setItem(UI_PREFS_KEY,JSON.stringify({
  tab:document.querySelector(".tab.active")?.dataset.tab||"dashboard",
  frequency:$("#payoffFrequency").value,
  payment:$("#customPayment").value,
  startDate:$("#firstPaymentDate").value
}))}catch(e){console.warn("Could not save UI preferences:",e)}}
function closeTabSections(panel){panel.querySelectorAll('details[open]').forEach(d=>{d.open=false})}
function resetTabScroll(){window.scrollTo({top:0,left:0,behavior:'instant'})}
function activateSavedTab(name){
  const button=Array.from(document.querySelectorAll(".tab")).find(b=>b.dataset.tab===name);
  const panel=button&&document.getElementById(name);
  if(!button||!panel)return;
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach(x=>x.classList.remove("active"));
  button.classList.add("active");panel.classList.add("active");
  if(name==="transactions"){txMonthOpen.clear();renderTransactions();}
  if(name==="payoff"){manualChangesOpen=false;queuePayoffRender();}
  if(name==='planner')window.renderPlanner?.();
  if(name==='phone')window.renderPhoneLines?.();
  if(name==='daret')window.renderDaret?.();
  closeTabSections(panel);resetTabScroll();
  // Tax and other renderers may run in a microtask after activation.
  requestAnimationFrame(()=>{if(panel.classList.contains('active')){closeTabSections(panel);resetTabScroll()}});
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
$("#closeAuthBtn").onclick=()=>{if(!appPrivacy.loginRequired())$("#authDialog").close()};
$("#authForm").onsubmit=async e=>{e.preventDefault();if(fb)await signIn();else $("#authMessage").textContent="Cloud connection is not ready."};
$("#signUpBtn").onclick=async()=>{if(fb)await signUp();else $("#authMessage").textContent="Cloud connection is not ready."};
$("#signOutBtn").onclick=async()=>{if(!auth||!fb)return;await fb.signOut(auth)};
$("#syncNowBtn").onclick=async()=>{await syncNow()};
$("#addCardBtn").onclick=addCard;$("#addCardDash").onclick=addCard;$("#addTxBtn").onclick=addTx;$("#closeModal").onclick=closeModal;$("#txCardFilter").onclick=openTransactionCards;$("#txMonthFilter").onclick=openTransactionMonths;$("#txTypeFilter").onchange=renderTransactions;$("#payoffFrequency").onchange=calculatePayoff;$("#customPayment").onchange=queuePayoffRender;$("#customPayment").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();e.target.blur();queuePayoffRender();}});$("#calculateBtn").onclick=calculatePayoff;
$("#jsonFileInput").accept=".json,application/json";

// Account-wide privacy PIN; device-local verifier cache, passkeys, and cooldown.
const appPrivacy=(()=>{
  const keyPrefix=window.PFM_TEST_MODE?'pfm-test-unlock-170:':'financeAppUnlockV1:',sessionKey=window.PFM_TEST_MODE?'pfm-test-session-170':'financeAppLastSignedInV1';
  const policyKey=keyPrefix+'cloud-policy:';
  let policyRevision=0,policyListener=null,policyGeneration=0,policyReady=false,writingPolicy=null;
  const syncEnabled=()=>!window.PFM_TEST_MODE&&typeof db!=='undefined'&&!!db&&!!fb;
  const lockRef=uid=>fb.doc(db,'users',uid,'privacy','lock');
  const lockDialog=$('#appUnlockDialog'),setupDialog=$('#appUnlockSettingsDialog'),loginDialog=$('#authDialog');
  const lockInput=$('#appUnlockCode'),lockError=$('#appUnlockError'),lockSubmit=$('#appUnlockSubmit');
  const setupError=$('#appUnlockSettingsError'),settingsBtn=$('#appLockSettingsBtn'),lockNowBtn=$('#appLockNowBtn');
  const delayField=$('#appLockDelay'),delayWrap=$('#appLockDelayWrap'),delayStatus=$('#appLockDelayStatus');
  const bioWrap=$('#appBiometricWrap'),bioSetup=$('#appBiometricSetup'),bioStatus=$('#appBiometricStatus'),bioUnlock=$('#appUnlockBiometric');
  let bioAvailable=false,bioEnrolling=false,bioController=null;
  const protectedRoots=['header.topbar','#mainNav','main','#modal','#navBackdrop'];
  let awaySince=null,awayTimer=null;
  let state='pending',activeUid=null,authSeen=false,offline=false,epoch=0,busy=false,signInAttempt=false;
  const read=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
  const write=(key,value)=>{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)};
  const record=(uid=activeUid)=>{if(!uid)return null;const raw=read(keyPrefix+uid);if(raw===null)return null;try{const r=JSON.parse(raw);return r&&/^[0-9a-f]{32}$/.test(r.salt)&&/^[0-9a-f]{64}$/.test(r.hash)&&r.version===1?r:{invalid:true}}catch{return {invalid:true}}};
  function delayMinutes(){const n=record()?.delayMinutes;return Number.isInteger(n)&&n>=0&&n<=120?n:5}
  const validCode=code=>/^\d{4,8}$/.test(code);
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const unhex=s=>new Uint8Array(s.match(/../g).map(b=>parseInt(b,16)));
  async function digest(code,salt){
    const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveBits']);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:600000},k,256)));
  }
  function equal(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
  function show(dialog){if(!dialog.open)dialog.showModal()}
  // The update-only grant carries no PIN or verifier and is consumed once.
  // Standalone WebKit can recreate the browsing context on reload, losing sessionStorage.
  const updateResumeKey=keyPrefix+'update-resume',durableResumeKey=updateResumeKey+':v2';
  let updateResume=null;
  try{
    const url=new URL(location.href),nonce=url.searchParams.get('updateResume');
    if(nonce&&url.searchParams.has('updated')){
      const raw=read(durableResumeKey);
      if(raw){
        const candidate=JSON.parse(raw);
        if(candidate.nonce===nonce){write(durableResumeKey,null);updateResume=candidate}
      }
      // Accept the original one-use session grant during the upgrade from Build 310/311.
      try{
        const legacy=sessionStorage.getItem(updateResumeKey);
        sessionStorage.removeItem(updateResumeKey);
        if(!updateResume&&legacy){const candidate=JSON.parse(legacy);if(candidate.nonce===nonce)updateResume=candidate}
      }catch{}
    }else{
      try{sessionStorage.removeItem(updateResumeKey)}catch{}
    }
    if(url.searchParams.has('updated')||nonce){
      url.searchParams.delete('updated');url.searchParams.delete('updateResume');
      history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    }
  }catch{}
  function prepareUpdateResume(){
    if(awaySince!==null)checkAway();
    const r=record();
    if(state!=='open'||!activeUid||!r||r.invalid||offline||document.visibilityState!=='visible'||delayMinutes()===0||r.retryAt>Date.now())return null;
    try{
      const nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
      write(durableResumeKey,JSON.stringify({nonce,uid:activeUid,revision:policyRevision,salt:r.salt,issuedAt:Date.now()}));
      return nonce;
    }catch{return null}
  }
  function consumeUpdateResume(changed,revision=policyRevision){
    const ticket=updateResume;updateResume=null;
    const r=record(),elapsed=Date.now()-ticket?.issuedAt;
    return !!ticket&&!changed&&!!r&&!r.invalid&&ticket.uid===activeUid&&ticket.revision===revision&&ticket.salt===r.salt&&
      Number.isFinite(elapsed)&&elapsed>=0&&elapsed<Math.min(delayMinutes()*60000,120000)&&!(r.retryAt>Date.now())?ticket:null;
  }
  function openWithResume(ticket){
    open();
    // Initial visibility can still be hidden while WebKit finishes the reload.
    // Include the reload time in the away period, never restart the timer.
    if(ticket&&document.visibilityState==='hidden'&&eligible()){
      awaySince=ticket.issuedAt;checkAway();
    }
  }
  function resumeCachedUpdate(){
    if(!updateResume||!activeUid)return false;
    let cached;try{cached=JSON.parse(read(policyKey+activeUid))}catch{}
    if(!cached?.enabled){updateResume=null;return false}
    const ticket=consumeUpdateResume(false,cached.revision);
    if(!ticket)return false;
    openWithResume(ticket);return true;
  }
  function close(dialog){if(dialog.open)dialog.close()}
  function setState(next){
    if(bioController){bioController.abort();bioController=null}bioEnrolling=false;
    clearAway();state=next;epoch++;busy=false;lockSubmit.disabled=false;document.documentElement.dataset.appAccess=next;
    for(const selector of protectedRoots)document.querySelectorAll(selector).forEach(el=>{el.inert=next!=='open'});
    $('#closeAuthBtn').hidden=next==='login';
    $('#closeAuthBtn').style.display=next==='login'?'none':'';
    if(next!=='lock'){close(lockDialog);lockInput.value='';lockError.textContent=''}
    if(next!=='login')close(loginDialog);
    if(next!=='open')close(setupDialog);
    refreshSettings();
  }
  function refreshSettings(){
    const enabled=!!record();
    settingsBtn.disabled=!activeUid||offline||(syncEnabled()&&!policyReady);
    settingsBtn.textContent=enabled?'Manage code':'Set code';
    lockNowBtn.hidden=!enabled;
    const biometric=record()?.biometric;
    bioWrap.hidden=!enabled;bioSetup.disabled=state!=='open'||(!bioAvailable&&!biometric)||bioEnrolling;
    bioSetup.textContent=biometric?'Disable biometric unlock':'Enable biometric unlock';
    bioUnlock.hidden=!biometric||!bioAvailable;bioUnlock.disabled=busy;
    delayWrap.hidden=!enabled;delayField.disabled=!enabled||state!=='open';delayField.value=String(delayMinutes());
    $('#appLockStatus').textContent=enabled?'Enabled · '+(delayMinutes()===0?'locks immediately when away':'locks after '+delayMinutes()+' min away')+' or on reopening':'Not enabled for this account';
  }
  function requireLogin(message=''){
    activeUid=null;setState('login');$('#signOutBtn').style.display='none';
    $('#authPassword').value='';$('#authMessage').textContent=message;
    show(loginDialog);
  }
  function lock(){
    if(!activeUid||!record())return;
    updateResume=null;try{write(durableResumeKey,null)}catch{}
    setState('lock');lockInput.value='';lockError.textContent='';
    $('#appUnlockSignIn').disabled=offline;
    $('#appUnlockOffline').hidden=!offline;
    show(lockDialog);lockInput.focus();
  }
  function open(){setState('open');if(document.visibilityState==='hidden')beginAway()}
  function stopPolicy(){
    policyGeneration++;if(policyListener){policyListener();policyListener=null}
    policyRevision=0;policyReady=false;writingPolicy=null;
  }
  function policyValue(snap){
    if(!snap.exists())return null;
    const p=snap.data();
    if(!p||!Number.isSafeInteger(p.revision)||p.revision<1||typeof p.enabled!=='boolean'||typeof p.salt!=='string'||typeof p.hash!=='string'||(p.enabled? !/^[0-9a-f]{32}$/.test(p.salt)||!/^[0-9a-f]{64}$/.test(p.hash):p.salt!==''||p.hash!==''))throw Error('Invalid account lock');
    return {revision:p.revision,enabled:p.enabled,salt:p.salt,hash:p.hash};
  }
  function samePolicy(a,b){return !!a&&!!b&&a.enabled===b.enabled&&a.salt===b.salt&&a.hash===b.hash}
  function cachePolicy(p){
    const old=record(),enabled=p?.enabled===true,changed=enabled?old?.salt!==p.salt||old?.hash!==p.hash:!!old;
    if(enabled&&changed)write(keyPrefix+activeUid,JSON.stringify({version:1,salt:p.salt,hash:p.hash,failures:0,retryAt:0,delayMinutes:delayMinutes(),...(old?.biometric?{biometric:old.biometric}:{})}));
    else if(p&&!enabled&&old)write(keyPrefix+activeUid,null);
    // A missing server record is not a removal: a legacy PIN may still need migration.
    write(policyKey+activeUid,JSON.stringify({revision:p?.revision||0,enabled:p?.enabled===true}));
    policyRevision=p?.revision||0;return p?changed:false;
  }
  function cachedUnlockedPolicy(){try{return JSON.parse(read(policyKey+activeUid))?.enabled===false}catch{return false}}
  function offlinePolicy(message){
    offline=true;policyReady=false;
    if(state==='pending'){
      if(localUid&&localUid!==activeUid){$('#appPrivacyCurtain').textContent='Reconnect to load this account’s records.';return}
      if(resumeCachedUpdate())return;
      if(record())lock();
      else if(activeUid&&cachedUnlockedPolicy())open();
      else $('#appPrivacyCurtain').textContent=message;
    }else {refreshSettings();if(state==='lock')$('#appUnlockSignIn').disabled=true;}
  }
  function receivePolicy(p){
    if(!p||p.revision<=policyRevision)return;
    const ours=samePolicy(p,writingPolicy);cachePolicy(p);
    // A newer policy revision invalidates an existing session even if another tab
    // has already updated the same local verifier cache.
    if(!ours){
      if(p.enabled)lock();
      else if(state==='lock'||state==='pending')open();
      else close(setupDialog);
    }
    refreshSettings();
  }
  async function startPolicy(uid,generation,explicit,wasOpen){
    const fallback=setTimeout(()=>{
      if(activeUid===uid&&generation===policyGeneration&&state==='pending')offlinePolicy('Reconnect to check your account lock.');
    },4500);
    try{
      let p=policyValue(await fb.getDocFromServer(lockRef(uid)));
      if(activeUid!==uid||generation!==policyGeneration)return;
      const old=record();
      if(!p&&old&&!old.invalid){
        // Only the first upgraded device may promote a legacy local PIN.
        p=await fb.runTransaction(db,async tx=>{
          const ref=lockRef(uid),current=policyValue(await tx.get(ref));
          if(current)return current;
          const next={enabled:true,salt:old.salt,hash:old.hash,revision:1};
          tx.set(ref,{...next,updatedAt:fb.serverTimestamp()});return next;
        });
      }
      if(activeUid!==uid||generation!==policyGeneration)return;
      const changed=cachePolicy(p);offline=false;policyReady=true;
      const resumed=consumeUpdateResume(changed);
      if(resumed)openWithResume(resumed);
      else if((explicit||(wasOpen||state==='open')&&!changed)||!record()){if(state!=='open')open();}
      else lock();
      policyListener=fb.onSnapshot(lockRef(uid),{includeMetadataChanges:true},snap=>{
        if(generation!==policyGeneration||activeUid!==uid||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
        try{const value=policyValue(snap);if(!value&&policyRevision>0)throw Error('Account lock unexpectedly missing');receivePolicy(value)}
        catch{offlinePolicy('Unable to verify account lock. Reconnect and reload.')}
      },()=>{if(generation===policyGeneration&&activeUid===uid)offlinePolicy('Unable to sync account lock. Reconnect and reload.')});
    }catch{if(activeUid===uid&&generation===policyGeneration)offlinePolicy('Unable to check account lock. Reconnect and reload.')}
    finally{clearTimeout(fallback)}
  }
  function authChanged(next){
    const previous=activeUid,first=!authSeen,explicit=signInAttempt,wasOpen=state==='open'&&previous===next?.uid;
    authSeen=true;offline=false;signInAttempt=false;stopPolicy();
    if(!next){
      updateResume=null;
      try{write(durableResumeKey,null);write(sessionKey,null)}catch{}
      requireLogin();return;
    }
    activeUid=next.uid;
    try{write(sessionKey,activeUid)}catch{}
    if(syncEnabled()){
      setState('pending');$('#appPrivacyCurtain').textContent='Checking account lock…';
      return startPolicy(activeUid,policyGeneration,explicit,wasOpen);
    }
    // Isolated local tests use the original local-only behavior.
    const resumed=consumeUpdateResume(false);
    if(first&&!explicit&&record()&&!resumed)lock();
    else if(first||explicit||previous!==activeUid||state==='login'||state==='pending')openWithResume(resumed);
    else refreshSettings();
  }
  function recheckPolicy(){
    if(!offline||!activeUid||!syncEnabled()||auth?.currentUser?.uid!==activeUid)return;
    stopPolicy();return startPolicy(activeUid,policyGeneration,false,false);
  }
  function unavailable(){
    stopPolicy();
    activeUid=read(sessionKey);offline=true;
    if(localUid&&localUid!==activeUid)return requireLogin('Reconnect to sign in to the account for these records.');
    if(resumeCachedUpdate())return;
    if(activeUid&&record())lock();
    else if(activeUid&&(!syncEnabled()&&window.PFM_TEST_MODE||cachedUnlockedPolicy()))open();
    else if(activeUid){setState('pending');$('#appPrivacyCurtain').textContent='Reconnect to check your account lock.'}
    else requireLogin('Connection unavailable. Reconnect and reload to sign in.');
  }
  async function savePolicy(next,uid){
    if(!syncEnabled()){
      if(next.enabled)write(keyPrefix+uid,JSON.stringify({version:1,salt:next.salt,hash:next.hash,failures:0,retryAt:0,delayMinutes:delayMinutes(),...(record()?.biometric?{biometric:record().biometric}:{})}));
      else write(keyPrefix+uid,null);
      return;
    }
    if(!policyReady||offline||writingPolicy)throw Error('Reconnect before changing account lock');
    const generation=policyGeneration,expected=policyRevision;writingPolicy=next;
    try{
      const committed=await fb.runTransaction(db,async tx=>{
        const ref=lockRef(uid),current=policyValue(await tx.get(ref));
        if((current?.revision||0)!==expected)throw Error('Account lock changed on another device');
        const p={...next,revision:expected+1};tx.set(ref,{...p,updatedAt:fb.serverTimestamp()});return p;
      });
      if(activeUid!==uid||generation!==policyGeneration)return;
      receivePolicy(committed);
      if(policyRevision!==committed.revision)throw Error('Account lock changed on another device');
    }finally{if(generation===policyGeneration)writingPolicy=null}
  }
  window.addEventListener('online',()=>{if(syncEnabled()&&offline&&activeUid&&auth?.currentUser?.uid===activeUid)authChanged(auth.currentUser)});
  function delayMessage(r){
    const left=Math.ceil((Number(r?.retryAt||0)-Date.now())/1000);
    return left>0?'Too many attempts. Try again in '+left+' seconds.':'';
  }
  $('#appUnlockForm').onsubmit=async e=>{
    e.preventDefault();if(state!=='lock'||busy)return;
    const uid=activeUid,r=record(uid),code=lockInput.value,attemptEpoch=epoch;
    if(!r||r.invalid){lockError.textContent='Unlock code unavailable. Sign in again to reset it.';return}
    const wait=delayMessage(r);if(wait){lockError.textContent=wait;return}
    if(!validCode(code)){lockError.textContent='Enter your 4–8 digit code.';return}
    busy=true;lockSubmit.disabled=true;bioUnlock.disabled=true;lockError.textContent='';
    try{
      const actual=await digest(code,r.salt);
      if(state!=='lock'||activeUid!==uid||epoch!==attemptEpoch)return;
      if(equal(actual,r.hash)){
        write(keyPrefix+uid,JSON.stringify({...r,failures:0,retryAt:0}));open();
      }else{
        const failures=(Number(r.failures)||0)+1,retryAt=failures>=5?Date.now()+Math.min(300000,30000*2**Math.min(failures-5,4)):0;
        write(keyPrefix+uid,JSON.stringify({...r,failures,retryAt}));lockInput.value='';
        lockError.textContent=retryAt?delayMessage({retryAt}):'Incorrect code. Try again.';lockInput.focus();
      }
    }catch{lockError.textContent='Unable to verify code. Try again or sign in.'}
    finally{if(epoch===attemptEpoch){busy=false;lockSubmit.disabled=false;bioUnlock.disabled=false}}
  };
  $('#appUnlockSignIn').onclick=async()=>{
    if(state!=='lock'||offline||!fb||!auth)return;
    $('#appUnlockSignIn').disabled=true;
    try{await fb.signOut(auth)}catch{lockError.textContent='Unable to sign out. Try again.';$('#appUnlockSignIn').disabled=false}
  };
  settingsBtn.onclick=()=>{
    if(state!=='open'||!activeUid||offline)return;
    $('#appUnlockSettingsTitle').textContent=record()?'Manage unlock code':'Set unlock code';
    $('#appUnlockRemove').hidden=!record();
    $('#appUnlockNew').value='';$('#appUnlockConfirm').value='';setupError.textContent='';
    show(setupDialog);$('#appUnlockNew').focus();
  };
  $('#appUnlockSettingsForm').onsubmit=async e=>{
    e.preventDefault();if(state!=='open'||!activeUid||offline)return;
    const uid=activeUid,startEpoch=epoch,code=$('#appUnlockNew').value,confirmation=$('#appUnlockConfirm').value;
    if(!validCode(code)){setupError.textContent='Choose a 4–8 digit code.';return}
    if(code!==confirmation){setupError.textContent='The codes do not match.';return}
    const submit=$('#appUnlockSave');submit.disabled=true;setupError.textContent='';
    try{
      const salt=hex(crypto.getRandomValues(new Uint8Array(16))),hash=await digest(code,salt);
      if(state!=='open'||activeUid!==uid||epoch!==startEpoch||!setupDialog.open)return;
      await savePolicy({enabled:true,salt,hash},uid);
      if(state!=='open'||activeUid!==uid||epoch!==startEpoch)return;
      $('#appUnlockNew').value='';$('#appUnlockConfirm').value='';close(setupDialog);refreshSettings();
    }catch{setupError.textContent='Could not sync your code. Reconnect and try again.'}finally{submit.disabled=false}
  };
  $('#appUnlockRemove').onclick=async()=>{
    if(state!=='open'||!activeUid||offline)return;
    if(!confirm('Turn off the unlock code on all devices?'))return;
    const uid=activeUid,start=epoch,button=$('#appUnlockRemove');button.disabled=true;
    try{await savePolicy({enabled:false,salt:'',hash:''},uid);if(activeUid===uid&&epoch===start){close(setupDialog);refreshSettings()}}
    catch{setupError.textContent='Unable to sync removal. Reconnect and try again.'}finally{button.disabled=false}
  };
  $('#appUnlockCancel').onclick=()=>close(setupDialog);
  setupDialog.addEventListener('close',()=>{$('#appUnlockNew').value='';$('#appUnlockConfirm').value=''});
  delayField.addEventListener('change',()=>{
    const r=record(),n=Number(delayField.value);
    if(state!=='open'||!r||r.invalid)return;
    if(delayField.value.trim()===''||!Number.isInteger(n)||n<0||n>120){delayStatus.textContent='Enter 0–120 whole minutes.';delayField.value=String(delayMinutes());return}
    try{write(keyPrefix+activeUid,JSON.stringify({...r,delayMinutes:n}));refreshSettings();delayStatus.textContent='Saved on this device.';if(awaySince!==null)checkAway()}catch{delayStatus.textContent='Unable to save. Try again.';delayField.value=String(delayMinutes())}
  });

  // Local WebAuthn verification: fresh challenge, origin/RP binding, UV and signed assertion.
  const rpId=location.hostname,encoder=new TextEncoder();
  const bytes=v=>new Uint8Array(v);
  const random=()=>crypto.getRandomValues(new Uint8Array(32));
  const b64=v=>btoa(String.fromCharCode(...bytes(v))).split('+').join('-').split('/').join('_').replace(/=+$/,'');
  const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  async function sha(v){return bytes(await crypto.subtle.digest('SHA-256',v))}
  function same(a,b){return equal(hex(bytes(a)),hex(bytes(b)))}
  function checkClient(response,challenge,type){
    const data=JSON.parse(new TextDecoder().decode(response.clientDataJSON));
    if(data.type!==type||data.origin!==location.origin||data.crossOrigin===true||!same(from64(data.challenge),challenge))throw Error('Invalid authentication context');
  }
  async function checkAuthData(data){
    const a=bytes(data);
    if(a.length<37||!same(a.slice(0,32),await sha(encoder.encode(rpId)))||(a[32]&5)!==5)throw Error('Device verification required');
    return a;
  }
  function derToRaw(sig){
    const a=bytes(sig);let i=0;
    if(a[i++]!==0x30||a[i++]!==a.length-2)throw Error('Invalid signature');
    const out=new Uint8Array(64);
    for(let j=0;j<2;j++){
      if(a[i++]!==2)throw Error('Invalid signature');
      const n=a[i++];if(!n||n>33||i+n>a.length)throw Error('Invalid signature');
      let v=a.slice(i,i+n);i+=n;
      if(v.length===33){if(v[0]!==0)throw Error('Invalid signature');v=v.slice(1)}
      out.set(v,j*32+32-v.length);
    }
    if(i!==a.length)throw Error('Invalid signature');return out;
  }
  async function verifyAssertion(credential,challenge,saved){
    if(!credential||credential.type!=='public-key'||!same(credential.rawId,from64(saved.id)))throw Error('Wrong credential');
    const r=credential.response;checkClient(r,challenge,'webauthn.get');
    const a=await checkAuthData(r.authenticatorData),hash=await sha(r.clientDataJSON),signed=new Uint8Array(a.length+hash.length);
    signed.set(a);signed.set(hash,a.length);
    const key=await crypto.subtle.importKey('spki',from64(saved.key),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,derToRaw(r.signature),signed))throw Error('Invalid signature');
  }
  async function detectBiometric(){
    try{bioAvailable=!!(window.isSecureContext&&window.PublicKeyCredential&&navigator.credentials&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())}catch{bioAvailable=false}
    refreshSettings();if(!bioAvailable)bioStatus.textContent='Device verification is unavailable here.';
  }
  bioSetup.onclick=async()=>{
    const r=record(),uid=activeUid,start=epoch;
    if(state!=='open'||!r||r.invalid||bioEnrolling)return;
    if(r.biometric){
      if(!confirm('Disable biometric unlock on this app? Your unlock code will still work.'))return;
      try{const next={...r};delete next.biometric;write(keyPrefix+uid,JSON.stringify(next));refreshSettings();bioStatus.textContent='Biometric unlock disabled.'}catch{bioStatus.textContent='Unable to save.'}return;
    }
    if(!bioAvailable)return;
    bioEnrolling=true;bioSetup.disabled=true;bioStatus.textContent='Follow your device prompt.';
    const controller=new AbortController();bioController=controller;
    try{
      const challenge=random(),userId=random();
      const credential=await navigator.credentials.create({signal:controller.signal,publicKey:{challenge,rp:{id:rpId,name:'Personal Finance Manager'},user:{id:userId,name:'Personal Finance Manager',displayName:'Personal Finance Manager unlock'},pubKeyCredParams:[{type:'public-key',alg:-7}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'},attestation:'none',timeout:60000}});
      if(state!=='open'||activeUid!==uid||epoch!==start)return;
      if(!credential||credential.type!=='public-key'||credential.authenticatorAttachment==='cross-platform')throw Error('Platform credential required');
      const response=credential.response;checkClient(response,challenge,'webauthn.create');
      if(typeof response.getPublicKey!=='function'||typeof response.getAuthenticatorData!=='function'||response.getPublicKeyAlgorithm()!==-7)throw Error('Unsupported browser');
      await checkAuthData(response.getAuthenticatorData());
      const key=response.getPublicKey();if(!key)throw Error('Missing public key');
      await crypto.subtle.importKey('spki',key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
      if(state!=='open'||activeUid!==uid||epoch!==start)return;
      const current=record();if(!current||current.invalid)return;
      write(keyPrefix+uid,JSON.stringify({...current,biometric:{id:b64(credential.rawId),key:b64(key)}}));
      bioStatus.textContent='Biometric unlock enabled.';
    }catch(e){if(epoch===start)bioStatus.textContent='Setup not completed. Your code still works.'}
    finally{if(epoch===start){bioController=null;bioEnrolling=false;refreshSettings();if(document.hidden)beginAway();else returnFromAway()}}
  };
  bioUnlock.onclick=async()=>{
    const r=record(),uid=activeUid,start=epoch;
    if(state!=='lock'||busy||!r?.biometric||!bioAvailable)return;
    busy=true;lockSubmit.disabled=true;bioUnlock.disabled=true;lockError.textContent='';
    const controller=new AbortController();bioController=controller;
    try{
      const challenge=random(),credential=await navigator.credentials.get({signal:controller.signal,publicKey:{challenge,rpId,allowCredentials:[{type:'public-key',id:from64(r.biometric.id),transports:['internal']}],userVerification:'required',timeout:60000}});
      await verifyAssertion(credential,challenge,r.biometric);
      if(state!=='lock'||activeUid!==uid||epoch!==start)return;
      const current=record();if(!current||current.invalid||current.biometric?.id!==r.biometric.id||current.biometric?.key!==r.biometric.key)return;
      write(keyPrefix+uid,JSON.stringify({...current,failures:0,retryAt:0}));open();
    }catch(e){if(epoch===start)lockError.textContent='Device verification not completed. Try again or enter your unlock code.'}
    finally{if(epoch===start){bioController=null;busy=false;lockSubmit.disabled=false;bioUnlock.disabled=false}}
  };

  lockNowBtn.onclick=lock;
  lockDialog.addEventListener('cancel',e=>e.preventDefault());
  loginDialog.addEventListener('cancel',e=>{if(state==='login')e.preventDefault()});
  // Background grace period uses elapsed wall time, even if the browser suspends timers.
  function clearAway(){if(awayTimer!==null)clearTimeout(awayTimer);awayTimer=null;awaySince=null}
  function eligible(){return state==='open'&&!!activeUid&&!!record()}
  function checkAway(){
    if(!eligible()||awaySince===null){clearAway();return}
    const elapsed=Date.now()-awaySince;
    const limit=delayMinutes()*60000;
    if(elapsed>=limit||elapsed<0){clearAway();lock();return}
    if(awayTimer!==null)clearTimeout(awayTimer);
    awayTimer=setTimeout(checkAway,limit-elapsed);
  }
  function beginAway(){if(!eligible())return;if(awaySince===null)awaySince=Date.now();checkAway()}
  function returnFromAway(){if(awaySince!==null)checkAway();clearAway()}
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')beginAway();else returnFromAway()});
  window.addEventListener('blur',()=>{if(!bioEnrolling)beginAway()});
  window.addEventListener('focus',()=>{if(document.visibilityState!=='hidden')returnFromAway()});
  // Some standalone browsers omit the focus event after UI prompts. Real foreground
  // interaction is also proof of return, but first enforce the elapsed away timer.
  for(const event of ['pointerdown','touchstart','keydown'])document.addEventListener(event,e=>{
    if(e.isTrusted&&document.visibilityState==='visible'&&awaySince!==null)returnFromAway();
  },true);
  // iPadOS may emit pagehide during app switching. Do not treat it as proof of closing.
  // A genuinely new document still requires the code through authChanged/unavailable.
  window.addEventListener('pagehide',beginAway);
  window.addEventListener('pageshow',()=>{if(document.visibilityState!=='hidden')returnFromAway()});
  setState('pending');detectBiometric();
  return {authChanged,unavailable,recheckPolicy,prepareUpdateResume,beginSignIn(){signInAttempt=true},failedSignIn(){signInAttempt=false},loginRequired:()=>state==='login'};
})();

if(window.PFM_TEST_MODE&&!localStorage.getItem(LOCAL_KEY))localStorage.setItem(LOCAL_KEY,JSON.stringify(window.PFM_TEST_DATA||DEFAULT));
loadLocalOrStarter();
['payoffFrequency','customPayment','firstPaymentDate'].forEach(id=>document.getElementById(id).addEventListener('change',saveFinanceSettings));
let cloudStarting=false;
async function startCloudClient(){
  if(window.PFM_TEST_MODE){appPrivacy.authChanged({uid:'isolated-test-only'});document.getElementById('accountBtn').disabled=true;document.getElementById('appLockSettingsBtn').disabled=true;setStatus('TEST COPY — local records only; no Firebase connection.',true);return;}
  if(cloudStarting||auth)return;
  let localShown=false;
  function showLocal(){
    if(localShown)return;
    localShown=true;
    appPrivacy.unavailable();
    setStatus('Offline · Changes stay on this device. Use Sync Now after reconnecting.',false);
  }
  if(navigator.onLine===false){showLocal();return}
  cloudStarting=true;
  // A captive portal can leave module loading or auth pending indefinitely.
  const fallback=setTimeout(showLocal,4500);
  try{
    const root="https://www.gstatic.com/firebasejs/13.5.1/";
    const [app,authApi,firestore]=await Promise.all([import(root+"firebase-app.js"),import(root+"firebase-auth.js"),import(root+"firebase-firestore.js")]);
    fb={...authApi,...firestore};const instance=app.initializeApp(FIREBASE_CONFIG);auth=fb.getAuth(instance);db=fb.getFirestore(instance);
    fb.onAuthStateChanged(auth,async next=>{
      clearTimeout(fallback);
      clearTimeout(saveTimer);if(channel){channel();channel=null}
      user=next;cloudReady=false;cloudConflict=false;appPrivacy.authChanged(next);try{window.groceryList?.connect(next,fb,db)}catch(error){console.warn("Grocery connection failed",error)}try{window.daretShare?.connect(next,fb,db)}catch(error){console.warn("Daret connection failed",error)}$("#syncNowBtn").style.display=user?"inline-flex":"none";
      if(user){$("#accountBtn").textContent="Account";$("#accountStatus").textContent="Cloud sync: "+user.email;await loadCloud()}
      else{$("#accountBtn").textContent="Sign In / Create Account";$("#accountStatus").textContent="Cloud sync: not signed in";setStatus("Cloud sync: not signed in",false)}
    },()=>{clearTimeout(fallback);showLocal()});
  }catch(error){clearTimeout(fallback);console.error(error);showLocal()}
  finally{cloudStarting=false}
}
window.addEventListener('online',()=>{
  if(!auth)startCloudClient();
  else if(user){appPrivacy.recheckPolicy();if(!cloudReady&&!loadingCloud&&!cloudConflict)loadCloud();}
});
startCloudClient();
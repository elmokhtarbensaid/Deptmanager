// Only public ride data crosses this dedicated channel.
window.addEventListener('message',function boot(event){
 if(event.source!==parent||event.data!=='init'||!event.ports[0])return;
 window.removeEventListener('message',boot);
 const port=event.ports[0];
 port.onmessage=({data:msg})=>{if(msg.type==='load')run(msg,port)};
});
function run({state,previous,unsaved,theme},port){
 const data={privateRides:state?.privateRides||[],rideRates:state?.rideRates||null};
 const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const billISO=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const billDateValid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
 function presentReceipt(action,ride,pages,bytes){
  const recipient=action==='email'?ride.email:action==='sms'?ride.phone:'';
  port.postMessage({type:'receipt',action,id:ride.id,recipient,pages,bytes},[bytes.buffer]);
 }
 let timer;
 function notifyDebt(text){
  const status=document.getElementById('status');
  status.textContent=text;status.hidden=false;
  (document.querySelector('dialog[open]')||document.body).append(status);
  clearTimeout(timer);timer=setTimeout(()=>status.hidden=true,4500);
 }
 function ask(question){
  const modal=document.getElementById('confirmDelete');
  document.getElementById('question').textContent=question;
  modal.returnValue='no';modal.showModal();
  return new Promise(resolve=>modal.addEventListener('close',()=>resolve(modal.returnValue==='yes'),{once:true}));
 }
 const byId=id=>document.getElementById(id);
 const picker=byId('themePicker');
 const options=picker.querySelectorAll('[data-choice]');
 function applyTheme(name){
  document.documentElement.dataset.theme=name;
  for(const option of options)option.setAttribute('aria-pressed',String(option.dataset.choice===name));
  byId('openTheme').title='Theme · '+picker.querySelector('[aria-pressed=true]').textContent;
 }
 applyTheme(theme);
 byId('openTheme').onclick=()=>{picker.showModal();picker.querySelector('[aria-pressed=true]').focus()};
 byId('closeTheme').onclick=()=>picker.close();
 for(const option of options)option.onclick=()=>{
  applyTheme(option.dataset.choice);
  port.postMessage({type:'theme',value:option.dataset.choice});
  picker.close();
 };
 const result=text=>byId('dataResult').textContent=text;
 const scope=(message,warn=false)=>{
  byId('scope').textContent=message;
  byId('scope').classList.toggle('warning',warn);
 };
 const footer=byId('rideVersion'),update=document.createElement('button'),info=document.createElement('span');
 update.type='button';update.id='checkUpdate';update.textContent='Check for updates';
 info.setAttribute('role','status');footer.append(update,info);
 let newBuild=null,saving=0,saveError=unsaved;
 update.onclick=async()=>{
  if(!newBuild){
   update.disabled=true;info.textContent='Checking…';port.postMessage({type:'check'});return;
  }
  if(saving||saveError||stale){info.textContent='Check your save status and export unsaved rides before refreshing.';return}
  if(await ask('Load Build '+newBuild+' now? Saved rides and settings stay on this device. Unfinished form entries will be lost.')){
   port.postMessage({type:'update'});
  }
 };
 const conflict='Another tab changed your data. Export any unsaved rides here, then refresh.';
 const warning='Automatic saving unavailable. Export Data before leaving.';
 let stale=false;
 const ready=()=>scope(previous?'Previous tab data also found. Export it in Data & backup.':'Rides and settings save automatically in this browser.',!!previous);
 if(unsaved)scope(warning,true);else ready();
 port.onmessage=({data:msg})=>{
  if(msg.type==='version'){
   const changed=msg.build!==newBuild;
   newBuild=msg.build;update.disabled=false;
   update.textContent=newBuild?'Update now':'Check for updates';
   update.classList.toggle('primary',!!newBuild);
   if(newBuild||msg.manual||changed)info.textContent=newBuild?'Build '+newBuild+' available':msg.manual?'You’re up to date.':'';
  }
  if(msg.type==='checkFailed'){update.disabled=false;info.textContent='Unable to check. Try again when online.'}
  if(msg.type==='saved'||(msg.type==='failed'&&msg.action==='save')){
   saving=Math.max(0,saving-1);saveError=msg.type==='failed';
  }
  if(msg.type==='themeError')notifyDebt('Theme changed for this visit only.');
  if(msg.type==='conflict'){stale=true;scope(conflict,true);result(conflict)}
  if(msg.type==='failed'){
   const text=msg.action==='save'?warning:'Could not '+(msg.action==='restore'?'import':'delete')+' data. Check available browser storage.';
   scope(text,true);result(text);
  }
  if(msg.type==='saved'&&!stale)ready();
 };
 byId('manageData').onclick=()=>{
  byId('summary').textContent='Saved rides · '+data.privateRides.length;
  result(stale?conflict:'');byId('backup').showModal();
 };
 byId('closeData').onclick=()=>byId('backup').close();
 const format='private-luxury-ride';
 function backup(snapshot){
  result('');
  port.postMessage({type:'backup',snapshot:{privateRides:snapshot.privateRides||[],rideRates:snapshot.rideRates??null}});
 }
 byId('exportData').onclick=()=>backup(data);
 byId('previousData').hidden=!previous;
 byId('previousData').onclick=()=>backup(previous);
 byId('clear').onclick=async()=>{
  if(await ask('Delete all Private Luxury Ride records and settings in this browser? This cannot be undone.'))port.postMessage({type:'clear'});
 };
 byId('importData').onclick=()=>byId('backupInput').click();
 byId('backupInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   if(file.size>12*1024*1024)throw Error();
   const parsed=JSON.parse(await file.text());
   if(parsed?.format!==format||parsed.version!==1||!Array.isArray(parsed.privateRides)||!Object.hasOwn(parsed,'rideRates'))throw Error();
   const snapshot={privateRides:parsed.privateRides,rideRates:parsed.rideRates};
   validateBackup(snapshot);
   if(await ask('Replace '+data.privateRides.length+' saved rides and current settings with '+snapshot.privateRides.length+' rides and settings from this backup? Export first to keep a copy.')){
    port.postMessage({type:'restore',state:snapshot});
   }else result('Import canceled. Your data is unchanged.');
  }catch{result('Invalid Private Luxury Ride backup. Your data is unchanged.')}
 };
 function persist(){
  if(stale){scope(conflict,true);return false}
  saving++;scope('Saving on this device…');
  port.postMessage({type:'save',state:{privateRides:data.privateRides,rideRates:data.rideRates}});
  window.renderPrivateRides();return true;
 }
 function validateBackup(state){
  const ids=new Set();
  for(const r of state.privateRides){
   const deferred=r.quote?.methodLabel==='Pay later'&&r.quote.method==null&&
    ['splitCash','processingRate','processingFee','cashRounding','cashRoundingRule','customMethod','customFeeType','customFeeValue','customFee'].every(k=>r.quote[k]==null);
   if(!/^R-[A-Z0-9]+-[A-Z0-9]*$/.test(r.id)||ids.has(r.id)||!r.pricingRates||!['mileage','hourly','rideshare'].includes(r.quote?.fareType)||(!r.quote.method&&!deferred)||r.cardPayment||r.authorizations||r.paidOn||r.completedAt)throw Error();
   ids.add(r.id);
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
  const validTimestamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t));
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
 }
 /* CALCULATOR */
}

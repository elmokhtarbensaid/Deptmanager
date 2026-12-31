// Phone Lines: monthly responsibility snapshots belong to actual Bills occurrences.
// Account-level payments reduce member balances independently of bill months. Own payments are not cash receipts.
(()=>{
'use strict';
const SELF='self', fields=['service','device','insurance','taxes','adjustment'];
const cents=n=>Math.round(Number(n)*100), dollars=n=>n/100, total=rows=>rows.reduce((s,r)=>s+fields.reduce((v,k)=>v+cents(r[k]??0),0),0);
const today=()=>billISO(new Date()), monthNow=()=>today().slice(0,7);
const validMonth=m=>typeof m==='string'&&billDateValid(m+'-01');
const moneyValid=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1000000&&Math.round(n*100)/100===n;
const idValid=x=>typeof x==='string'&&/^[\w-]{1,100}$/.test(x);
const labelValid=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120;
const optionalText=(x,max)=>x==null||typeof x==='string'&&x.length<=max;
const lineDeviceName=l=>l?.deviceName??l?.device?.name??'';
const config=s=>s.phoneLines||{people:[],lines:[],settings:{carrier:'Verizon',selfName:'Me',dueDay:1}};
const settings=s=>({...{carrier:'Verizon',selfName:'Me',dueDay:1},...config(s).settings,billName:phoneAccountBillName(s)});
const people=s=>[{id:SELF,name:settings(s).selfName},...config(s).people];
const person=(s,id)=>people(s).find(p=>p.id===id);
const name=(s,id,fallback='')=>person(s,id)?.name||fallback||'Former member';
function ownerAt(line,date){return [...(line.assignments||[])].filter(a=>a.date<=date).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)?.personId||''}
function monthRows(s){return (s.bills||[]).flatMap(b=>Object.entries(b.phoneMonths||{}).map(([key,m])=>({b,key,m}))).sort((a,b)=>a.m.month.localeCompare(b.m.month))}
function linked(s,b,key){return !!(s?.bills?.find(x=>x.id===b.id)?.phoneMonths?.[key])}
function byMonth(s,m){return monthRows(s).find(x=>x.m.month===m)}
const accountPayments=s=>config(s).paymentRecords||[];
function members(s,asOf='9999-12-31'){
 const result=new Map();
 const get=(id, fallback)=>{if(!result.has(id))result.set(id,{id,name:name(s,id,fallback),charged:0,received:0,balance:0});return result.get(id)};
 for(const {m} of monthRows(s)){
  if(m.month+'-01'<=asOf)for(const r of m.charges)get(r.personId,r.ownerName).charged+=total([r]);
 }
 for(const {r} of payments(s))if(r.phonePersonId&&r.date<=asOf)get(r.phonePersonId,r.phoneOwnerName).received+=cents(r.amount);
 for(const l of config(s).lines) {const id=ownerAt(l,asOf);if(id)get(id);}
 for(const r of result.values())r.balance=r.charged-r.received;
 return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function payments(s){return [...accountPayments(s).map((r,index)=>({r,index,account:true,kind:r.phonePersonId===SELF?'own':'member'})),...monthRows(s).flatMap(({b,key,m})=>[
 ...(b.reimbursements?.[key]||[]).map((r,index)=>({b,key,m,r,index,kind:'member'})),
 ...(m.ownPayments||[]).map((r,index)=>({b,key,m,r,index,kind:'own'}))
])].sort((a,b)=>b.r.date.localeCompare(a.r.date))}
// Billing months select charges; actual transaction dates select payments independently.
function carrierEvents(s){
 return (s.bills||[]).filter(isPhoneAccountBill).flatMap(b=>Object.entries(b.paid||{}).filter(([key,paid])=>paid).map(([key])=>({date:billCashDate(b,key),amount:cents(billCashAmount(b,key))}))).filter(r=>billDateValid(r.date));
}
function recordedMonths(s,asOf=today()){
 return billMonths([...monthRows(s).map(x=>x.m.month),...payments(s).filter(x=>x.r.date<=asOf).map(x=>x.r.date.slice(0,7)),...carrierEvents(s).filter(r=>r.date<=asOf).map(r=>r.date.slice(0,7))]);
}
function periodSummary(s,months,asOf=today()){
 const chosen=new Set(billMonths(months)),rows=monthRows(s).filter(x=>chosen.has(x.m.month));
 const charges=rows.flatMap(({m})=>m.charges.map(r=>({...r,billMonth:m.month})));
 const own=total(charges.filter(r=>r.personId===SELF)),net=rows.reduce((sum,x)=>sum+cents(x.m.total),0);
 const inPeriod=d=>billDateValid(d)&&d<=asOf&&chosen.has(d.slice(0,7));
 const receipts=payments(s).filter(x=>inPeriod(x.r.date));
 const carrierPaid=carrierEvents(s).filter(r=>inPeriod(r.date)).reduce((sum,r)=>sum+r.amount,0);
 const paid=rows.filter(({b,key})=>b.paid?.[key]).length;
 const credits=rows.filter(({b,key,m})=>!b.paid?.[key]&&m.total<0&&billCarrierCashTarget(b,key)===0).length;
 return {rows,charges,net,own,others:net-own,carrierPaid,received:receipts.filter(x=>x.kind!=='own').reduce((sum,x)=>sum+cents(x.r.amount),0),ownPaid:receipts.filter(x=>x.kind==='own').reduce((sum,x)=>sum+cents(x.r.amount),0),paid,credits,unpaid:rows.length-paid-credits,missing:chosen.size-rows.length};
}
function matchingPayment(s,ref){return payments(s).find(x=>ref.account?x.account&&x.r.id===ref.r.id:!x.account&&x.b.id===ref.b.id&&x.key===ref.key&&x.index===ref.index&&x.kind===ref.kind);}
function removePayment(s,ref){
 const x=ref&&matchingPayment(s,ref);if(!x)throw Error('Payment no longer exists.');
 const arr=x.account?accountPayments(s):x.kind==='own'?x.m.ownPayments:x.b.reimbursements[x.key];
 arr.splice(x.index,1);
}
function validate(s){
 const cfg=s.phoneLines;
 if(cfg!=null){
  if(!cfg||!Array.isArray(cfg.people)||!Array.isArray(cfg.lines)||new Set(cfg.people.map(p=>p.id)).size!==cfg.people.length||new Set(cfg.lines.map(l=>l.id)).size!==cfg.lines.length)throw Error('Invalid Phone Lines records.');
  if(cfg.people.some(p=>!idValid(p.id)||p.id===SELF||!labelValid(p.name)))throw Error('Invalid phone member.');
  if(cfg.paymentRecords!=null&&(!Array.isArray(cfg.paymentRecords)||new Set(cfg.paymentRecords.map(r=>r?.id)).size!==cfg.paymentRecords.length||cfg.paymentRecords.some(r=>!r||!idValid(r.id)||!billDateValid(r.date)||!moneyValid(r.amount)||r.amount<=0||r.phonePersonId!=null&&!person(s,r.phonePersonId))))throw Error('Invalid phone account payment records.');
  const st=settings(s);if(!labelValid(st.carrier)||!labelValid(st.selfName)||cfg.settings?.billName!=null&&(!labelValid(cfg.settings.billName)||cfg.settings.billName.length>100)||!Number.isInteger(st.dueDay)||st.dueDay<1||st.dueDay>31)throw Error('Invalid phone billing settings.');
  for(const l of cfg.lines){
   if(!idValid(l.id)||!labelValid(l.label)||!Array.isArray(l.assignments)||!l.assignments.length||new Set(l.assignments.map(a=>a.date)).size!==l.assignments.length||l.assignments.some(a=>!billDateValid(a.date)||a.personId!==''&&!person(s,a.personId)))throw Error('Invalid phone line ownership.');
   if(!optionalText(l.userName,80)||!optionalText(l.deviceName,60)||!optionalText(l.note,120))throw Error('Invalid phone line details.');
   const d=l.device;if(d&&(!labelValid(d.name)||!validMonth(d.start)||!Number.isInteger(d.term)||d.term<1||d.term>120||!['price','installment','credit'].every(k=>moneyValid(d[k])&&d[k]>=0)||d.credit>d.installment||d.price<=0||d.installment<=0||d.paid!=null&&(!Number.isInteger(d.paid)||d.paid<0||d.paid>d.term||!validMonth(d.paidAsOf))))throw Error('Invalid phone device financing.');
  }
 }
 const months=new Set();
 for(const b of s.bills||[]){
  if(b.phoneMonths!=null&&(!b.phoneMonths||typeof b.phoneMonths!=='object'||Array.isArray(b.phoneMonths)))throw Error('Invalid phone bills.');
  for(const [key,m] of Object.entries(b.phoneMonths||{})){
   if(!cfg||b.category!=='personal'||b.installment||!billDateValid(key)||!validMonth(m.month)||months.has(m.month)||!Array.isArray(m.charges)||!m.charges.length||!moneyValid(m.total)||m.total<0&&!m.detail)throw Error('Invalid linked phone bill.');
   months.add(m.month);
   for(const r of m.charges)if(!idValid(r.lineId)||!config(s).lines.some(l=>l.id===r.lineId)||!person(s,r.personId)||!labelValid(r.ownerName)||!labelValid(r.lineName)||fields.some(k=>!moneyValid(r[k])||k!=='adjustment'&&r[k]<0))throw Error('Invalid phone line charges.');
   if(m.detail!=null){const computed=billDetailCharges(m.detail);if(computed.remaining||computed.current!==m.total||!sameCharges(m.charges,computed.charges))throw Error('Invalid phone bill allocation details.');}
   if(m.carrierAmounts!=null&&(m.total>=0||!m.detail||b.phoneCreated||!validPreservedCarrier(m.carrierAmounts,m.detail)))throw Error('Invalid recorded carrier amounts for a credit month.');
   const cash=carrierAllocation(m.total,m.charges,m.carrierAmounts);
   if(total(m.charges)!==cents(m.total)||cents(billAmount(b,key))!==cents(cash.own)||cents(billFullAmount(b,key))!==cents(cash.full))throw Error('Phone bill responsibilities must match its carrier bill.');
   if(b.paid?.[key]&&cents(billCashAmount(b,key))!==cents(billCarrierCashTarget(b,key,cash.full,m))&&!(m.total<0&&cash.full===0&&billCashAmount(b,key)===0))throw Error('Phone bill must match recorded carrier payment.');
   for(const p of b.reimbursements?.[key]||[])if(!billDateValid(p.date)||!moneyValid(p.amount)||p.amount<=0||p.phonePersonId!=null&&(!person(s,p.phonePersonId)||p.phonePersonId===SELF))throw Error('Invalid phone reimbursement.');
   if(m.ownPayments!=null&&(!Array.isArray(m.ownPayments)||m.ownPayments.some(p=>!p||p.phonePersonId!==SELF||!billDateValid(p.date)||!moneyValid(p.amount)||p.amount<=0)))throw Error('Invalid personal phone payment.');
  }
 }
}
function ensure(s){return s.phoneLines??={people:[],lines:[],settings:settings(s)}}
function saveBillingSettings(s,values){
 const billName=String(values.billName||'').trim(),carrier=String(values.carrier||'').trim(),selfName=String(values.selfName||'').trim(),dueDay=Number(values.dueDay);
 if(!billName||billName.length>100||!labelValid(carrier)||!labelValid(selfName)||!Number.isInteger(dueDay)||dueDay<1||dueDay>31)throw Error('Enter a valid bill name, carrier, your name and due day.');
 ensure(s).settings={...config(s).settings,billName,carrier,selfName,dueDay};
}
function saveLine(s,id,details){
 const {label,userName='',deviceName='',note='',personId,date}=details;
 if(!labelValid(label)||!optionalText(userName,80)||!optionalText(deviceName,60)||!optionalText(note,120)||!billDateValid(date)||personId!==''&&!person(s,personId))throw Error('Enter a valid phone number or line name, payment responsibility and date.');
 let target=ensure(s).lines.find(x=>x.id===id);
 if(id&&!target)throw Error('Phone line no longer exists.');
 if(!target){target={id:uid('line'),label,assignments:[]};ensure(s).lines.push(target);}
 Object.assign(target,{label,userName,deviceName,note});
 if(!target.assignments.length||ownerAt(target,date)!==personId){target.assignments=target.assignments.filter(a=>a.date!==date);target.assignments.push({date,personId});target.assignments.sort((a,b)=>a.date.localeCompare(b.date));}
 return target;
}
function allocateShared(x,baseRows){
 const ids=x.lines, fixed=x.customAmounts||{};
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!/^r(?:0|[1-9]\d*)$/.test(id)||!Object.hasOwn(baseRows,Number(id.slice(1)))))throw Error('Select valid lines for the account-wide adjustment.');
 if(!labelValid(x.title)||!moneyValid(x.amount)||!x.amount)throw Error('Enter an adjustment description and a nonzero amount.');
 if(!fixed||typeof fixed!=='object'||Array.isArray(fixed)||Object.keys(fixed).some(id=>!ids.includes(id)||!moneyValid(fixed[id])))throw Error('Enter valid custom amounts for selected lines.');
 const sorted=[...ids].sort((a,b)=>Number(a.slice(1))-Number(b.slice(1))),auto=sorted.filter(id=>!Object.hasOwn(fixed,id));
 const remaining=cents(x.amount)-sorted.filter(id=>Object.hasOwn(fixed,id)).reduce((sum,id)=>sum+cents(fixed[id]),0);
 if(!auto.length&&remaining)throw Error('Custom amounts must equal the total, or leave a field blank to split the remainder.');
 return sorted.map(id=>({id,amount:Object.hasOwn(fixed,id)?cents(fixed[id]):Math.sign(remaining)*(Math.floor(Math.abs(remaining)/auto.length)+(auto.indexOf(id)<Math.abs(remaining)%auto.length?1:0))}));
}
function billDetailCharges(detail){
 if(!detail||!labelValid(detail.description)||!moneyValid(detail.statementTotal)||!moneyValid(detail.previousBalance)||!Array.isArray(detail.baseRows)||!detail.baseRows.length||!Array.isArray(detail.shared))throw Error('Enter the statement total and valid bill details.');
 const current=cents(detail.statementTotal)-cents(detail.previousBalance);
 if(!moneyValid(dollars(current)))throw Error('Current charges are outside the supported range.');
 const rows=structuredClone(detail.baseRows);
 for(const r of rows)if(fields.some(k=>!moneyValid(r[k])||k!=='adjustment'&&r[k]<0))throw Error('Enter valid line amounts.');
 for(const x of detail.shared)for(const a of allocateShared(x,rows)){const r=rows[Number(a.id.slice(1))];r.adjustment=dollars(cents(r.adjustment)+a.amount);}
 if(rows.some(r=>!moneyValid(r.adjustment)))throw Error('An allocated line amount is too large.');
 return {charges:rows,current:dollars(current),allocated:dollars(total(rows)),remaining:dollars(current-total(rows))};
}
function sameCharges(a,b){return Array.isArray(a)&&a.length===b.length&&a.every((r,i)=>['lineId','personId','lineName','ownerName',...fields].every(k=>r[k]===b[i][k]));}
function billDetailDraft(m,description){
 return m?.detail?structuredClone(m.detail):{description,statementTotal:m?.total??0,previousBalance:0,baseRows:structuredClone(m?.charges||[]),shared:[]};
}
// Signed member charges are not a signed cash expense. A credit month creates no new payable.
// An explicitly linked existing statement payment is preserved rather than rewritten or duplicated.
function carrierAllocation(amount,charges,preserved){
 if(preserved)return preserved;
 const full=Math.max(0,amount),own=dollars(total(charges.filter(r=>r.personId===SELF)));
 return {own:Math.max(0,Math.min(full,own)),full};
}
function validPreservedCarrier(cash,detail){
 return !!cash&&moneyValid(cash.own)&&moneyValid(cash.full)&&cash.own>=0&&cash.full>=cash.own&&(cash.full===0||cash.full===Math.max(0,detail.statementTotal));
}
function recordMonth(s,month,choice,due,amount,charges,detail){
 if(!validMonth(month)||!billDateValid(due)||!moneyValid(amount)||amount<0&&!detail||!charges.length||total(charges)!==cents(amount))throw Error('The individual responsibilities must equal the net new charges.');
 if(detail){const d=billDetailCharges(detail);if(d.remaining||d.current!==amount||!sameCharges(charges,d.charges))throw Error('Bill details must reconcile to current charges.');}
 const old=byMonth(s,month);let b,key,preserved;
 if(old){
  ({b,key}=old);
  if(b.paid?.[key]&&!old.m.unlocked)throw Error('Unlock the paid bill before correcting responsibilities.');
  if(amount<0&&!b.phoneCreated&&old.m.carrierAmounts){preserved=old.m.carrierAmounts;if(!validPreservedCarrier(preserved,detail))throw Error('The statement total must match the linked carrier record.');}
 }else if(choice){
  const [bid,k]=choice.split('|');b=s.bills.find(x=>String(x.id)===bid);key=k;
  if(!b||b.category!=='personal'||b.installment||b.phoneMonths?.[key]||!billDateValid(key)||billOccurrenceIndex(b,key)<0&&!b.paid?.[key])throw Error('The selected bill occurrence is no longer available.');
  if(amount<0){preserved={own:billAmount(b,key),full:billFullAmount(b,key)};if(!validPreservedCarrier(preserved,detail))throw Error('For a credit month, the existing carrier bill must match the statement total or be zero. No new payable is created.');}
  due=billScheduledDate(b,key);
 }else{
  b={id:uid('phonebill'),name:phoneAccountBillName(s),category:'personal',frequency:'once',start:due,amount:0,amountType:'fixed',fullAmount:0,shared:true,paid:{},phoneCreated:true};key=due;
 }
 const {own,full}=carrierAllocation(amount,charges,preserved);
 const target=billCarrierCashTarget(b,key,full,{total:amount,detail});
 const legacyZero=old?.m.total<0&&amount<0&&full===0&&billFullAmount(b,key)===0&&billCashAmount(b,key)===0&&target===billCarrierCashTarget(b,key);
 if(b.paid?.[key]&&((cents(target)!==cents(billCashAmount(b,key))&&!legacyZero)||due!==billScheduledDate(b,key)))throw Error('A paid bill’s carrier amount and due date cannot be changed here. Correct the payment in Bills first.');
 if(!old&&!choice)s.bills.push(b);
 if(due!==billScheduledDate(b,key)){b.paymentDates??={};b.paymentDates[key]=due;}
 b.actual??={};b.fullActual??={};b.actual[key]=own;b.fullActual[key]=full;
 if(b.phoneCreated){b.amount=own;b.fullAmount=full;b.shared=full>own;}
 b.phoneMonths??={};b.phoneMonths[key]={month,total:amount,charges:structuredClone(charges),unlocked:false};
 if(detail)b.phoneMonths[key].detail=structuredClone(detail);
 if(preserved)b.phoneMonths[key].carrierAmounts=structuredClone(preserved);
 if(old?.m.ownPayments)b.phoneMonths[key].ownPayments=structuredClone(old.m.ownPayments);
 return {b,key,m:b.phoneMonths[key]};
}
function removeMonth(s,month){
 const x=byMonth(s,month);if(!x)return;
 const {b,key}=x;if(b.paid?.[key])throw Error('Undo the carrier payment before deleting a monthly bill.');
 if(b.reimbursements?.[key]?.length||x.m.ownPayments?.length)throw Error('This bill has recorded phone payments. Correct or remove them in Transactions before deleting.');
 delete b.phoneMonths[key];
 if(b.phoneCreated)s.bills.splice(s.bills.indexOf(b),1);
}
function savePayment(s,month,values,editing){
 const x=byMonth(s,month);if(!x)throw Error('Add a phone bill first.');
 if(!person(s,values.phonePersonId)||!billDateValid(values.date)||values.date>today()||!moneyValid(values.amount)||values.amount<=0)throw Error('Choose a person, a valid payment date and a positive amount.');
 if(editing)removePayment(s,editing);
 const record={date:values.date,amount:values.amount,phonePersonId:values.phonePersonId,phoneOwnerName:name(s,values.phonePersonId),phoneNote:String(values.phoneNote||'').slice(0,120)};
 if(values.phonePersonId===SELF){x.m.ownPayments??=[];x.m.ownPayments.push(record)}
 else{x.b.reimbursements??={};x.b.reimbursements[x.key]??=[];x.b.reimbursements[x.key].push(record)}
}
function saveAccountPayment(s,values,editing){
 if(!person(s,values.phonePersonId)||!billDateValid(values.date)||values.date>today()||!moneyValid(values.amount)||values.amount<=0)throw Error('Choose a person, a valid payment date and a positive amount.');
 const old=editing&&matchingPayment(s,editing);if(editing&&!old)throw Error('Payment no longer exists.');
 const record={...old?.r,id:old?.account?old.r.id:uid('phonepay'),date:values.date,amount:values.amount,phonePersonId:values.phonePersonId,phoneOwnerName:name(s,values.phonePersonId),phoneNote:String(values.phoneNote||'').slice(0,500)};
 if(old)removePayment(s,old);
 (ensure(s).paymentRecords??=[]).push(record);
}
function migratePayments(s){
 const legacy=payments(s).filter(x=>!x.account);if(!legacy.length)return s;
 const next=structuredClone(s),cfg=ensure(next),records=cfg.paymentRecords??=[];
 for(const {b,key,m} of monthRows(next)){
  for(const r of [...(b.reimbursements?.[key]||[]),...(m.ownPayments||[])])records.push({...r,id:uid('phonepay'),originalBillMonth:m.month,originalBillId:String(b.id),originalBillKey:key});
  if(b.reimbursements?.[key])delete b.reimbursements[key];
  if(m.ownPayments)delete m.ownPayments;
 }
 validate(next);
 const signature=state=>JSON.stringify(payments(state).map(({r,kind})=>[r.date,r.amount,r.phonePersonId??null,r.phoneOwnerName??null,r.phoneNote??null,kind]).map(x=>JSON.stringify(x)).sort());
 if(signature(s)!==signature(next)||JSON.stringify(members(s).sort((a,b)=>a.id.localeCompare(b.id)))!==JSON.stringify(members(next).sort((a,b)=>a.id.localeCompare(b.id)))||JSON.stringify(legacyFundsLedger(s))!==JSON.stringify(legacyFundsLedger(next)))throw Error('Phone payment migration would change history or balances.');
 return next;
}
function deviceProjection(d,month=monthNow()){
 const ord=m=>+m.slice(0,4)*12+ +m.slice(5,7)-1;
 const elapsed=Math.max(0,ord(month)-ord(d.start)+1),adjusted=d.paid==null?elapsed:Math.max(0,d.paid+ord(month)-ord(d.paidAsOf));
 const paid=Math.min(d.term,adjusted),remaining=Math.max(0,cents(d.price)-paid*cents(d.installment));
 const payoffOrdinal=d.paid==null?ord(d.start)+d.term-1:ord(d.paidAsOf)+Math.max(0,d.term-d.paid);
 const payoff=paid===d.term?d.start.slice(0,4)+'-'+d.start.slice(5):Math.floor(payoffOrdinal/12)+'-'+String(payoffOrdinal%12+1).padStart(2,'0');
 const scheduledEnd=ord(d.start)+d.term-1;
 return {paid,left:d.term-paid,balance:dollars(remaining),net:dollars(cents(d.installment)-cents(d.credit)),payoff:paid===d.term?Math.floor(scheduledEnd/12)+'-'+String(scheduledEnd%12+1).padStart(2,'0'):payoff};
}
function report(s,opts,from,to,months,now){
 const filter=opts.phonePerson||'',line=opts.phoneLine||'',selected=m=>months.includes(m),cutoff=to<now?to:now;
 const rows=monthRows(s).filter(x=>selected(x.m.month)).flatMap(({b,key,m})=>m.charges.filter(r=>(!filter||r.personId===filter)&&(!line||r.lineId===line)).map(r=>({month:m.month,person:r.ownerName,line:r.lineName,amount:total([r]),paid:!!b.paid?.[key],credit:!b.paid?.[key]&&m.total<0&&billFullAmount(b,key)===0&&billCarrierCashTarget(b,key)===0})));
 const pids=line?new Set(monthRows(s).filter(x=>selected(x.m.month)).flatMap(x=>x.m.charges.filter(r=>r.lineId===line).map(r=>r.personId))):null;
 const selectedPayments=payments(s).filter(x=>x.r.date>=from&&x.r.date<=cutoff&&selected(x.r.date.slice(0,7))&&(!filter||x.r.phonePersonId===filter)&&(!pids||pids.has(x.r.phonePersonId)));
 const reportRow=x=>({date:x.r.date,person:name(s,x.r.phonePersonId,x.r.phoneOwnerName||'Unassigned'),month:x.m?.month||x.r.originalBillMonth||'',amount:cents(x.r.amount),note:x.r.phoneNote||''});
 const receipts=selectedPayments.filter(x=>x.kind!=='own').map(reportRow),ownPayments=selectedPayments.filter(x=>x.kind==='own').map(reportRow);
 const balances=members(s,cutoff).filter(r=>(!filter||r.id===filter)&&(!pids||pids.has(r.id)));
 return {rows,receipts,ownPayments,balances,chosen:[filter?name(s,filter):'',line?config(s).lines.find(l=>l.id===line)?.label:''].filter(Boolean).join(' / ')};
}
window.phoneLines={config,settings,people,name,ownerAt,lineDeviceName,saveBillingSettings,saveLine,allocateShared,billDetailCharges,billDetailDraft,monthRows,byMonth,linked,members,payments,validate,recordMonth,removeMonth,savePayment,saveAccountPayment,migratePayments,removePayment,deviceProjection,periodSummary,recordedMonths,report,total};
if(typeof document==='undefined')return;
const root=document.getElementById('phone'),tx=document.getElementById('phoneTransactionHost'),dialog=document.getElementById('phoneEditor');
if(!root||!tx||!dialog)return;
let month=monthNow(),phoneMonths=[month],txMonth='';
const q=(s,r=document)=>r.querySelector(s), e=esc, mny=money;
const btn=(label,action,id='',cls='secondary')=>'<button type="button" class="'+cls+'" data-phone-action="'+action+'" data-id="'+e(id)+'">'+e(label)+'</button>';
const section=(id,title,html,open)=>'<details data-phone-section="'+id+'"'+(open.has(id)?' open':'')+'><summary>'+e(title)+'</summary><div class="phone-body">'+html+'</div></details>';
const field=(label,n,v='',type='text',attrs='')=>{
 const input='<input name="'+n+'" type="'+type+'" value="'+e(v)+'" '+attrs+'>';
 const date=type==='date'||type==='month';
 return '<label'+(n==='label'?' class="phone-line-name"':'')+'><span class="phone-field-label">'+e(label)+'</span>'+(date?'<span class="phone-date-field">'+input+'</span>':input)+'</label>';
};
const opts=(a,selected)=>a.map(([id,label])=>'<option value="'+e(id)+'"'+(String(id)===String(selected)?' selected':'')+'>'+e(label)+'</option>').join('');
const select=(label,n,a,selected)=>'<label><span class="phone-field-label">'+e(label)+'</span><select name="'+n+'">'+opts(a,selected)+'</select></label>';
const active=()=>document.documentElement.dataset.appAccess==='open';
const move=(tab)=>document.querySelector('[data-tab="'+tab+'"]')?.click();
function commit(fn){
 if(!active())throw Error('Unlock the app first.');
 const old=structuredClone(data);
 try{ensure(data);fn(data);validate(data);if(!autoSaveDatabase())throw Error('Could not save. Changes were not applied.');}
 catch(err){data=old;throw err;}
 render();
}
function editor(title,html,save,bill=false){
 if(!active())return;
 dialog.classList.toggle('phone-bill-dialog',bill);
 dialog.classList.remove('phone-payment-dialog');
 q('button[type=submit]',dialog).textContent=bill?'Save monthly bill':'Save';
 q('h3',dialog).textContent=title;q('.phone-editor-fields',dialog).innerHTML=html;
 q('.phone-error',dialog).textContent='';
 const form=q('form',dialog);
 form.onsubmit=ev=>{ev.preventDefault();try{save(form);dialog.close()}catch(err){q('.phone-error',dialog).textContent=err.message||'Unable to save.'}};
 dialog.showModal();return form;
}
const value=(f,k)=>String(f.elements.namedItem(k)?.value??'').trim();
const n=(f,k)=>Math.round(Number(value(f,k))*100)/100;
function editPerson(id){
 const p=person(data,id);editor(id?'Edit member':'Add member',field('Name','name',p?.name||'','text','required maxlength="120"'),f=>commit(s=>{
  const v=value(f,'name');if(!labelValid(v))throw Error('Enter a name.');const cfg=ensure(s);
  if(id===SELF)cfg.settings={...settings(s),selfName:v};else if(id)cfg.people.find(x=>x.id===id).name=v;else cfg.people.push({id:uid('person'),name:v});
 }));
}
function editLine(id){
 const l=config(data).lines.find(x=>x.id===id),date=l?today():month+'-01';
 editor(l?'Edit phone line':'Add phone line',
  field('Phone number or line name','label',l?.label||'','text','required maxlength="120"')+
  field('User','userName',l?.userName||'','text','maxlength="80" placeholder="Who uses this line?"')+
  field('Device','deviceName',lineDeviceName(l),'text','maxlength="60" placeholder="e.g. iPhone 16"')+
  select('Responsible for payment','owner',[['','Inactive / no payer'],...people(data).map(p=>[p.id,p.name])],l?ownerAt(l,date):SELF)+
  field('Payment assignment effective date','date',date,'date','required')+
  field('Note (optional)','note',l?.note||'','text','maxlength="120"')+
  (l?'<p class="muted">Payment responsibility changes on the effective date. Previous bills keep their recorded responsible person.</p>':''),f=>commit(s=>saveLine(s,id,{
   label:value(f,'label'),userName:value(f,'userName'),deviceName:value(f,'deviceName'),note:value(f,'note'),personId:value(f,'owner'),date:value(f,'date')
  })));
}
function editDevice(id){
 const l=config(data).lines.find(x=>x.id===id),d=l.device||{};
 editor('Device financing · '+l.label,field('Device name','name',d.name||lineDeviceName(l),'text','required')+field('Original financed amount','price',d.price??'','number','required min="0.01" step="0.01"')+field('Monthly installment','installment',d.installment??'','number','required min="0.01" step="0.01"')+field('Monthly promotional credit','credit',d.credit??0,'number','required min="0" step="0.01"')+field('First installment month','start',d.start||monthNow(),'month','required')+field('Number of installments','term',d.term||36,'number','required min="1" max="120" step="1"')+field('Installments already paid (optional correction)','paid',d.paid??'','number','min="0" max="120" step="1"')+field('Correction as of month','paidAsOf',d.paidAsOf||monthNow(),'month')+'<p class="muted">Remaining balances are schedule estimates. Device charges on each bill are entered manually.</p>',f=>commit(s=>{
  const target=ensure(s).lines.find(x=>x.id===id);
  target.device={name:value(f,'name'),price:n(f,'price'),installment:n(f,'installment'),credit:n(f,'credit'),start:value(f,'start'),term:Number(value(f,'term'))};
  if(value(f,'paid')!==''){target.device.paid=Number(value(f,'paid'));target.device.paidAsOf=value(f,'paidAsOf')}
 }));
}
function editSettings(){
 const st=settings(data);editor('Billing settings',field('Bill name','billName',st.billName,'text','required maxlength="100"')+field('Carrier','carrier',st.carrier,'text','required maxlength="120"')+field('Your name','selfName',st.selfName,'text','required maxlength="120"')+field('Usual due day','dueDay',st.dueDay,'number','required min="1" max="31" step="1"')+'<p class="muted">The bill name is shared by all phone bills in Bills and Statements, including history. The due day suggests a date for new bills.</p>',f=>commit(s=>{saveBillingSettings(s,{billName:value(f,'billName'),carrier:value(f,'carrier'),selfName:value(f,'selfName'),dueDay:value(f,'dueDay')})}));
}
function editBill(){
 const old=byMonth(data,month),st=settings(data),last=billISO(new Date(+month.slice(0,4),+month.slice(5),0,12)),due=old?billScheduledDate(old.b,old.key):month+'-'+String(Math.min(st.dueDay,+last.slice(8))).padStart(2,'0');
 const candidates=billRows(month+'-01',last).filter(x=>x.b.category==='personal'&&!x.b.installment&&!x.b.phoneMonths?.[billKey(x)]);
 const carrierCandidates=candidates.filter(x=>isPhoneAccountBill(x.b)||x.b.name.toLowerCase().includes(st.carrier.toLowerCase())||/phone|mobile|wireless|cellular/i.test(x.b.name));
 const linkedChoices=[['','Create a new carrier bill'],...candidates.map(x=>[String(x.b.id)+'|'+billKey(x),billDisplayName(x.b)+' · '+x.date+' · '+mny(billFullAmount(x.b,billKey(x)))])];
 const lines=config(data).lines;
 if(!lines.length){alert('Add your phone lines and their payment responsibilities first.');return}
 const draft=billDetailDraft(old?.m,st.carrier+' bill');
 const assignedLines=lines.filter(l=>ownerAt(l,last));
 const blankRow=l=>({lineId:l.id,personId:ownerAt(l,last),lineName:l.label,ownerName:name(data,ownerAt(l,last)),service:0,device:0,insurance:0,taxes:0,adjustment:0});
 const base=draft.baseRows;
 if(!old)base.push(...assignedLines.sort((a,b)=>name(data,ownerAt(a,last)).localeCompare(name(data,ownerAt(b,last)))||a.label.localeCompare(b.label)).map(blankRow));
 // Drafts are local to this account/month; never part of the financial ledger.
 const draftKey=typeof localUid!=='undefined'&&localUid?'pfm-phone-bill-draft-v1:'+localUid+':'+month:null;
 const forgetDraft=()=>{try{if(draftKey)localStorage.removeItem(draftKey)}catch{}};
 let restored=null;
 try{
  const saved=draftKey?JSON.parse(localStorage.getItem(draftKey)||'null'):null;
  if(saved&&saved.version===1&&saved.month===month&&Array.isArray(saved.rows)&&saved.rows.every(r=>r&&typeof r.line==='string'&&typeof r.payer==='string'&&typeof r.amount==='string')&&Array.isArray(saved.shared)&&saved.shared.every(x=>x&&typeof x.title==='string'&&typeof x.amount==='string'&&Array.isArray(x.lines)&&x.customAmounts&&typeof x.customAmounts==='object')&&saved.header){
   const candidate=base.slice();
   if(saved.rows.length>=candidate.length&&candidate.every((r,i)=>r.lineName===saved.rows[i]?.line&&r.ownerName===saved.rows[i]?.payer)){
    for(const r of saved.rows.slice(candidate.length)){
     const matches=assignedLines.filter(l=>l.label===r.line&&name(data,ownerAt(l,last))===r.payer);
     if(matches.length!==1)break;candidate.push(blankRow(matches[0]));
    }
    if(candidate.length===saved.rows.length&&confirm('Restore your unsaved '+billMonthLabel(month)+' phone bill?')){base.splice(0,base.length,...candidate);restored=saved;}
    else if(candidate.length===saved.rows.length)forgetDraft();
   }
  }
 }catch{}

 const header='<div class="phone-bill-top">'+field('Statement total','total',old?draft.statementTotal:'','number','step="0.01" required')+field('Carrier due date','due',due,'date','required')+field('Bill description','description',draft.description,'text','required maxlength="120"')+(!old?select('Link to an existing bill (optional)','choice',linkedChoices,''):'')+'</div>';
 const body='<div class="phone-bill-columns"><section class="phone-bill-box"><h4>Phone line charges</h4><div id="phoneBaseRows"></div><details class="phone-add-line"><summary>Add another line charge</summary><div class="phone-add-line-row"><select id="phoneExtraLine" aria-label="Phone line">'+opts(assignedLines.map(l=>[l.id,l.label]),'')+'</select><button type="button" id="phoneExtraAdd" class="secondary">Add</button></div></details></section><section class="phone-bill-box"><div class="phone-between"><h4>Account-wide charges &amp; credits</h4><button type="button" id="phoneAddShared" class="secondary">+ Add</button></div><div id="phoneSharedRows"></div><div class="phone-bill-total"><span>Net adjustments</span><strong id="phoneSharedNet">$0.00</strong></div>'+field('Previous statement balance (not charged again)','previous',draft.previousBalance,'number','step="0.01" required')+'<small class="muted">Prior balances are not charged to members again. A net credit reduces their balances without creating a new payable in Bills.</small></section></div>';
 const totals='<div class="phone-bill-summary" role="status"><div class="phone-bill-total"><span>Current charges</span><strong id="phoneCurrent">—</strong></div><div class="phone-bill-total"><span>Allocated</span><strong id="phoneAllocated">—</strong></div><div class="phone-bill-total"><span>Remaining to allocate</span><strong id="phoneRemaining">—</strong></div><small id="phoneAllocationNotice" class="muted"></small></div>';
 const form=editor((old?'Edit ':'Add ')+billMonthLabel(month)+' phone bill',header+body+totals,f=>{
  const d=readDraft(),a=billDetailCharges(d),selected=value(f,'choice'),date=value(f,'due');
  if(a.remaining)throw Error('Allocate the entire current bill before saving.');
  if(!old&&!selected&&carrierCandidates.length&&!confirm('A carrier bill already exists this month. Create a separate bill anyway?'))throw Error('Choose the existing bill to avoid duplication.');
  commit(s=>recordMonth(s,month,selected,date,a.current,a.charges,d));
  forgetDraft();
 },true);
 const rows=q('#phoneBaseRows',form), shared=q('#phoneSharedRows',form);
 let draftReady=false;
 function storeDraft(){
  if(!draftReady||!draftKey)return;
  try{
   const header=Object.fromEntries(['total','due','description','choice','previous'].map(k=>[k,form.elements[k]?.value??'']));
   const rowsSaved=base.map((r,i)=>({line:r.lineName,payer:r.ownerName,amount:q('[data-line-amount="'+i+'"]',rows)?.value??''}));
   const sharedSaved=[...shared.children].map(card=>({title:q('.phone-shared-title',card).value,amount:q('.phone-shared-amount',card).value,lines:[...card.querySelectorAll('[data-shared-line]:checked')].map(el=>el.value),customAmounts:Object.fromEntries([...card.querySelectorAll('[data-shared-custom]')].filter(el=>!el.disabled&&el.value!=='').map(el=>[el.dataset.sharedCustom,el.value]))}));
   localStorage.setItem(draftKey,JSON.stringify({version:1,month,header,rows:rowsSaved,shared:sharedSaved}));
  }catch{}
 }

 const num=el=>el.value===''||!el.validity.valid?NaN:Number(el.value);
 const labelFor=i=>base[i].lineName+' · '+base[i].ownerName;
 function addBase(r){
  const i=base.length; base.push(r);renderBase(r,i);
  for(const card of shared.children)addChoice(card,i,false,'');
 }
 function renderBase(r,i){
  const row=document.createElement('div');row.className='phone-base-row';
  row.innerHTML='<div><strong>'+e(r.lineName)+'</strong><small class="phone-base-payer">'+e(r.ownerName)+'</small></div><input data-line-amount="'+i+'" aria-label="Charge for '+e(r.lineName)+'" type="number" step="0.01" required value="'+dollars(total([r])).toFixed(2)+'">';
  rows.append(row);
 }
 function readBase(){
  return base.map((r,i)=>{
   const amount=num(q('[data-line-amount="'+i+'"]',rows));
   if(!moneyValid(amount))throw Error('Enter a valid amount for each phone line.');
   const next={...r};
   if(cents(amount)!==total([r])){for(const k of fields)next[k]=0;next[amount<0?'adjustment':'service']=amount;}
   return next;
  });
 }
 function readShared(card){
  const selected=[...card.querySelectorAll('[data-shared-line]:checked')].map(el=>el.value);
  const customAmounts=Object.fromEntries([...card.querySelectorAll('[data-shared-custom]')].filter(el=>selected.includes(el.dataset.sharedCustom)&&el.value!=='').map(el=>[el.dataset.sharedCustom,num(el)]));
  return {title:q('.phone-shared-title',card).value.trim(),amount:num(q('.phone-shared-amount',card)),lines:selected,customAmounts};
 }
 function readDraft(){return {description:value(form,'description'),statementTotal:num(form.elements.total),previousBalance:num(form.elements.previous),baseRows:readBase(),shared:[...shared.children].map(readShared)};}
 function addChoice(card,i,checked,custom){
  const row=document.createElement('div');row.className='phone-shared-choice';
  row.innerHTML='<label><input type="checkbox" data-shared-line value="r'+i+'"'+(checked?' checked':'')+'><span data-shared-label="'+i+'">'+e(labelFor(i))+'</span></label><input type="number" step="0.01" data-shared-custom="r'+i+'" aria-label="Custom amount for '+e(base[i].lineName)+'" placeholder="Auto" value="'+e(custom)+'"'+(checked?'':' disabled hidden')+'>';
  q('[data-shared-line]',row).onchange=ev=>{const input=q('[data-shared-custom]',row);input.disabled=input.hidden=!ev.target.checked;compute()};
  q('.phone-shared-lines',card).append(row);
 }
 function addShared(x={title:'',amount:'',lines:[],customAmounts:{}},open=true){
  const card=document.createElement('details');card.className='phone-shared-card';card.open=open;
  card.innerHTML='<summary><span><strong class="phone-shared-name"></strong><small class="phone-shared-meta muted"></small></span><strong class="phone-shared-sum"></strong></summary><div class="phone-shared-body"><div class="phone-fields"><label><span class="phone-field-label">Description</span><input class="phone-shared-title" required maxlength="120" value="'+e(x.title)+'"></label><label><span class="phone-field-label">Amount</span><input class="phone-shared-amount" required type="number" step="0.01" value="'+e(x.amount)+'"></label></div><div class="phone-shared-lines"></div><small class="muted">Optional signed amounts (+ or −). Blank fields split the remainder equally.</small><small class="phone-shared-warning" role="status"></small><button type="button" class="danger phone-shared-remove">Remove charge</button></div>';
  base.forEach((r,i)=>addChoice(card,i,x.lines.includes('r'+i),x.customAmounts?.['r'+i]??''));
  q('.phone-shared-remove',card).onclick=()=>{card.remove();compute()};
  shared.append(card);
 }
 function compute(){
  let net=0,error='';
  for(const card of shared.children){
   const x=readShared(card);let a=[],warning='';
   try{a=allocateShared(x,base)}catch(err){warning=err.message;error=error||warning}
   if(Number.isFinite(x.amount))net+=cents(x.amount);
   q('.phone-shared-name',card).textContent=x.title||'New adjustment';
   q('.phone-shared-meta',card).textContent=x.lines.length+' lines · '+(Object.keys(x.customAmounts).length?'Custom split':'Equal split')+(warning?' · Check allocation':'');
   const sum=q('.phone-shared-sum',card);sum.textContent=Number.isFinite(x.amount)?(x.amount>0?'+':'')+mny(x.amount):'$0.00';sum.dataset.sign=x.amount<0?'credit':x.amount>0?'debit':'';
   q('.phone-shared-warning',card).textContent=warning;
   for(const input of card.querySelectorAll('[data-shared-custom]')){const part=a.find(v=>v.id===input.dataset.sharedCustom);input.placeholder=part?(part.amount/100).toFixed(2):'Auto'}
   for(const span of card.querySelectorAll('[data-shared-label]'))span.textContent=labelFor(+span.dataset.sharedLabel);
  }
  q('#phoneSharedNet',form).textContent=(net>0?'+':'')+mny(dollars(net));
  let a;try{a=billDetailCharges(readDraft())}catch(err){error=error||err.message}
  q('#phoneCurrent',form).textContent=a?mny(a.current):'—';
  q('#phoneAllocated',form).textContent=a?mny(a.allocated):'—';
  q('#phoneRemaining',form).textContent=a?mny(a.remaining):'—';
  q('#phoneRemaining',form).dataset.sign=a&&!a.remaining?'credit':a?'debit':'';
  q('#phoneAllocationNotice',form).textContent=error||(a?.remaining?'Allocate the remaining amount.':a?.current<0?'Statement reconciled. Net credits reduce member balances; no new carrier expense is created.':old?'Existing charges will be replaced. Payments remain unchanged.':'All current charges allocated.');
  q('button[type=submit]',form).disabled=!!error||!a||!!a.remaining||!form.checkValidity();
  storeDraft();
 }
 base.forEach(renderBase);(restored?restored.shared:draft.shared).forEach(x=>addShared(x,false));
 q('#phoneAddShared',form).onclick=()=>{addShared();compute()};
 q('#phoneExtraAdd',form).disabled=!assignedLines.length;
 q('#phoneExtraAdd',form).onclick=()=>{const l=assignedLines.find(l=>l.id===q('#phoneExtraLine',form).value);if(l){addBase(blankRow(l));compute()}};
 form.oninput=compute;form.onchange=compute;
 if(!old){form.elements.choice.onchange=()=>{const x=candidates.find(x=>String(x.b.id)+'|'+billKey(x)===value(form,'choice'));if(x){form.elements.due.value=x.date;form.elements.total.value=dollars(cents(billFullAmount(x.b,billKey(x)))+cents(form.elements.previous.value||0));form.elements.due.readOnly=true}else form.elements.due.readOnly=false;compute()};
  if(carrierCandidates.length===1){const suggested=carrierCandidates[0];form.elements.choice.value=String(suggested.b.id)+'|'+billKey(suggested);form.elements.choice.onchange();}
 }
 if(restored){
  if(form.elements.choice&&[...form.elements.choice.options].some(o=>o.value===restored.header.choice)){form.elements.choice.value=restored.header.choice;form.elements.choice.onchange()}
  for(const k of ['total','due','description','previous'])if(form.elements[k]&&typeof restored.header[k]==='string')form.elements[k].value=restored.header[k];
  restored.rows.forEach((r,i)=>{const input=q('[data-line-amount="'+i+'"]',rows);if(input)input.value=r.amount});
 }
 if(old?.b.paid?.[old.key]){form.elements.total.readOnly=true;form.elements.due.readOnly=true;form.elements.previous.readOnly=true}
 compute();draftReady=true;

}
function editPayment(ref){
 const p=ref?.r,persons=people(data).sort((a,b)=>a.name.localeCompare(b.name));
 const form=editor(ref?'Edit phone payment':'Record phone payment',select('Paid by','person',[['','Select person'],...persons.map(x=>[x.id,x.name+(x.id===SELF?' (my own payment)':'')])],p?.phonePersonId||'')+field('Payment amount','amount',p?.amount??'','number','required min="0.01" step="0.01"')+field('Payment date','date',p?.date||today(),'date','required max="'+today()+'"')+'<label class="phone-payment-note"><span class="phone-field-label">Description / note (optional)</span><textarea name="note" rows="3" maxlength="500" placeholder="Payment description">'+e(p?.phoneNote||'')+'</textarea></label>',f=>commit(s=>{
  saveAccountPayment(s,{phonePersonId:value(f,'person'),date:value(f,'date'),amount:n(f,'amount'),phoneNote:value(f,'note')},ref)
 }));
 if(form){dialog.classList.add('phone-payment-dialog');form.elements.person.required=true;q('button[type=submit]',dialog).textContent='Save payment';}
}
// Native disclosures keep the list compact and preserve each payer's existing line breakdown.
function responsibilityRows(breakdown,month,openPayers,multiple=false){
 return breakdown.map(({p,rows})=>'<details class="phone-person phone-payer" data-phone-payer="'+e(p.id)+'" data-phone-payer-month="'+e(month)+'"'+(openPayers.has(p.id)?' open':'')+'><summary><strong>'+e(p.name)+'</strong><strong class="phone-payer-total">'+mny(dollars(total(rows)))+'</strong><span class="phone-payer-chevron" aria-hidden="true"></span></summary><div class="phone-payer-lines">'+rows.map(r=>'<div class="phone-between phone-line-row"><span>'+(multiple?'<small class="phone-charge-month">'+e(billMonthLabel(r.billMonth,true))+'</small>':'')+e(r.lineName)+' <small>'+fields.filter(k=>r[k]).map(k=>e(k)+' '+mny(r[k])).join(' · ')+'</small></span><strong>'+mny(dollars(total([r])))+'</strong></div>').join('')+'</div></details>').join('');
}
function outstandingBalanceRow(r){
 return '<div class="phone-person phone-balance-row"><strong class="phone-balance-name">'+e(r.name)+(r.id===SELF?' (me)':'')+'</strong><strong class="phone-balance-value">'+e(r.balance<0?'Credit '+mny(dollars(-r.balance)):mny(dollars(r.balance)))+'</strong><small class="phone-balance-info"><span><span>Responsibility</span> <span>'+mny(dollars(r.charged))+'</span></span><span><span>'+(r.id===SELF?'My payments':'Received')+'</span> <span>'+mny(dollars(r.received))+'</span></span></small></div>';
}
function renderPhone(){
 const host=q('#phoneContent');if(!host||!root.classList.contains('active'))return;
 const open=new Set([...host.querySelectorAll('[data-phone-section][open]')].map(d=>d.dataset.phoneSection));
 const selected=phoneMonths??recordedMonths(data),single=phoneMonths?.length===1,periodKey=selected.join(','),summary=periodSummary(data,selected);
 const openPayers=new Set([...host.querySelectorAll('[data-phone-payer][open]')].filter(d=>d.dataset.phonePayerMonth===periodKey).map(d=>d.dataset.phonePayer));
 const x=single?byMonth(data,month):null,cfg=config(data),st=settings(data),paid=!!x?.b.paid?.[x.key],locked=paid&&!x.m.unlocked;
 const picker=q('#phoneMonth');picker.textContent=phoneMonths===null?'All months':single?billMonthLabel(month):selected.length+' months selected';picker.title=phoneMonths===null?'All recorded months':selected.map(m=>billMonthLabel(m,true)).join(', ');
 q('#phonePrev').disabled=!single||month==='1000-01';q('#phoneNext').disabled=!single||month==='9999-12';
 const breakdown=people(data).map(p=>({p,rows:summary.charges.filter(r=>r.personId===p.id)})).filter(v=>v.rows.length);
 const owing=members(data,today()),unassigned=payments(data).filter(v=>!v.r.phonePersonId).reduce((s,v)=>s+cents(v.r.amount),0);
 const full=x?.m.total||0,creditMonth=!!x&&full<0,statement=x?.m.detail?.statementTotal??full;
 const status=single?(x?(paid?(creditMonth&&billCashAmount(x.b,x.key)!==billCarrierCashTarget(x.b,x.key)?'Check payment':'Paid'):creditMonth&&billCarrierCashTarget(x.b,x.key)===0?'Credit month':'Unpaid'):'Not entered'):([summary.paid?summary.paid+' paid':'',summary.credits?summary.credits+' credit':'',summary.unpaid?summary.unpaid+' unpaid':'',summary.missing?summary.missing+' not entered':''].filter(Boolean).join(' · ')||'Not entered');
 const metrics='<div class="phone-metrics">'+[[single?'Carrier statement':'Net new charges',single?(x?mny(statement):'—'):mny(dollars(summary.net))],['My responsibility',single&&!x?'—':mny(dollars(summary.own))],['Others’ responsibility',single&&!x?'—':mny(dollars(summary.others))],['Carrier status',status],['Paid to carrier',mny(dollars(summary.carrierPaid))],['Payments received',mny(dollars(summary.received))],['My recorded payments',mny(dollars(summary.ownPaid))]].map(([k,v])=>'<div><small>'+e(k)+'</small><strong>'+e(v)+'</strong></div>').join('')+'</div>';
 const actions=single?'<div class="phone-actions">'+(!x?btn('Add monthly bill','bill','','primary'):locked?btn('Unlock responsibilities','unlock'):btn('Edit bill','bill','','primary'))+(paid&&!locked?btn('Lock responsibilities','relock'):'')+(x&&!paid?btn('Delete bill','delete','','danger'):'')+(x?btn('Carrier payment in Bills','bills'):'')+'</div>':'<p class="muted">Charges use billing months; payments use actual payment dates. Select one month to add or edit its bill.</p>';
 host.innerHTML=metrics+actions+'<div class="phone-actions">'+btn('Export Statement','statement')+'</div>'+
 (creditMonth&&billFullAmount(x.b,x.key)===0?'<p class="muted">Net credit month. Record the actual carrier statement payment in Bills without allocating prior charges again. Earlier carrier bills remain separate.</p>':'')+
 section('charges',single?'Monthly responsibilities':'Responsibilities for selected months',breakdown.length?responsibilityRows(breakdown,periodKey,openPayers,!single):'<p>No bills entered for the selected months.</p>',open)+
 section('balances','Current outstanding balances',owing.filter(r=>r.balance!==0||cfg.lines.some(l=>ownerAt(l,today())===r.id)).map(outstandingBalanceRow).join('')+(unassigned?'<p class="muted">'+mny(dollars(unassigned))+' of existing reimbursements need a member assigned in Transactions.</p>':'')+btn('View phone payments in Transactions','transactions'),open)+
 section('manage','Manage people & phone lines','<div class="phone-actions">'+btn('Add person','person')+btn('Add phone line','line','','primary')+'</div>'+people(data).map(p=>'<div class="phone-between"><span>'+e(p.name)+'</span>'+btn('Edit','person',p.id)+'</div>').join('')+cfg.lines.map(l=>{const owner=ownerAt(l,today()),d=l.device,p=d?deviceProjection(d):null;return '<div class="phone-person"><div class="phone-between"><div><strong>'+e(l.label)+'</strong><small>User: '+e(l.userName||'Not entered')+'</small><small>Device: '+e(lineDeviceName(l)||'Not entered')+'</small><small>Responsible for payment: '+e(owner?name(data,owner):'Inactive')+'</small>'+(l.note?'<small>Note: '+e(l.note)+'</small>':'')+'</div>'+btn('Edit line','line',l.id)+'</div><details><summary>Payment responsibility history</summary>'+l.assignments.map(a=>'<div class="phone-between"><span>'+e(a.date)+'</span><span>'+e(a.personId?name(data,a.personId):'Inactive')+'</span></div>').join('')+'</details>'+(p?'<div class="phone-device"><strong>'+e(d.name)+'</strong><small>Est. remaining '+mny(p.balance)+' · '+p.left+' installments'+(p.left?' · '+mny(p.net)+'/month after credit · Expected payoff '+e(p.payoff):p.balance?' · Verify remaining amount':' · Scheduled payoff complete')+'</small></div>':'')+btn(d?'Edit device financing':'Add device financing','device',l.id)+(d?btn('Remove financing','device-remove',l.id,'danger'):'')+'</div>'}).join(''),open)+
 section('settings','Billing settings','<div class="phone-between"><span>Bill name</span><strong>'+e(st.billName)+'</strong></div><div class="phone-between"><span>Carrier</span><strong>'+e(st.carrier)+'</strong></div><div class="phone-between"><span>Usual due day</span><strong>'+st.dueDay+'</strong></div>'+btn('Edit billing settings','settings'),open);
}
function renderTx(){
 if(!tx)return;
 const open=!!q('details',tx)?.open,all=payments(data),months=[...new Set(all.map(x=>x.r.date.slice(0,7)))];
 tx.innerHTML='<details class="phone-payment-panel"'+(open?' open':'')+'><summary>Phone bill payments · '+all.length+'</summary><div class="phone-body"><div class="phone-actions">'+btn('Record phone payment','payment','','primary')+'<label>Payment month<select id="phoneTxMonth">'+opts([['','All months'],...months.map(v=>[v,billMonthLabel(v)])],txMonth)+'</select></label></div>'+all.filter(v=>!txMonth||v.r.date.slice(0,7)===txMonth).map(v=>'<div class="phone-between phone-person"><div><strong>'+e(v.r.phonePersonId?name(data,v.r.phonePersonId,v.r.phoneOwnerName):'Unassigned member')+' · '+mny(v.r.amount)+'</strong><small>'+e(v.r.date)+(v.kind==='own'?' · Own payment (not reimbursement)':'')+(v.r.phoneNote?' · '+e(v.r.phoneNote):'')+'</small></div><div class="phone-actions">'+btn('Edit','payment-edit',String(all.indexOf(v)))+btn('Delete','payment-delete',String(all.indexOf(v)),'danger')+'</div></div>').join('')+(!all.length?'<p>No phone payments recorded.</p>':'')+'</div></details>';
 q('#phoneTxMonth',tx).onchange=ev=>{txMonth=ev.target.value;renderTx()};
}
function action(ev){
 const b=ev.target.closest('[data-phone-action]');if(!b||!active())return;const id=b.dataset.id,x=byMonth(data,month);
 try{if(['bill','unlock','relock','delete','bills'].includes(b.dataset.phoneAction)&&phoneMonths?.length!==1)return;switch(b.dataset.phoneAction){
  case 'statement':window.phoneStatement.chooseStatement();break;case 'person':editPerson(id);break;case 'line':editLine(id);break;case 'device':editDevice(id);break;
  case 'device-remove':if(confirm('Remove the current financing details? Historical bills stay unchanged.'))commit(s=>{delete ensure(s).lines.find(l=>l.id===id).device});break;
  case 'settings':editSettings();break;case 'bill':editBill();break;
  case 'unlock':if(x&&confirm('Unlock the paid bill to correct member responsibilities? Carrier payment stays recorded.'))commit(s=>{byMonth(s,month).m.unlocked=true});break;
  case 'relock':if(x&&x.b.paid?.[x.key])commit(s=>{byMonth(s,month).m.unlocked=false});break;
  case 'delete':if(confirm('Delete this monthly bill? Existing carrier bill history is preserved when linked.'))commit(s=>removeMonth(s,month));break;
  case 'bills':if(x){billSelectedMonths=[billScheduledDate(x.b,x.key).slice(0,7)];billSelectedIds=new Set([billFilterId(x.b)]);move('bills');renderBills(true);const group=document.querySelector('[data-bill-group-section="'+(x.b.paid?.[x.key]?'paid':'scheduled')+'"]');if(group)group.open=true;}break;case 'transactions':window.openPhonePayments();break;
  case 'payment':editPayment();break;case 'payment-edit':editPayment(payments(data)[+id]);break;
  case 'payment-delete':if(confirm('Delete this phone payment? All balances will update.')){const r=payments(data)[+id];commit(s=>removePayment(s,r))}break;
 }}catch(err){alert(err.message)}
}
root.addEventListener('click',action);tx.addEventListener('click',action);
q('#phoneMonth').onclick=()=>openBillMonths({months:phoneMonths??recordedMonths(data),allowAll:true,allLabel:'All recorded months',onApply:months=>{phoneMonths=months;if(months?.length===1)month=months[0];renderPhone()}});
q('#phonePrev').onclick=()=>shift(-1);q('#phoneNext').onclick=()=>shift(1);
function shift(n){if(phoneMonths?.length!==1)return;const d=new Date(+month.slice(0,4),+month.slice(5)-1+n,1,12),next=billISO(d).slice(0,7);if(!validMonth(next))return;month=next;phoneMonths=[month];renderPhone()}
dialog.querySelectorAll('[data-phone-close]').forEach(b=>b.onclick=()=>dialog.close());
document.querySelector('[data-tab="phone"]').addEventListener('click',renderPhone);
document.querySelector('[data-tab="transactions"]').addEventListener('click',renderTx);
window.renderPhoneLines=()=>{renderPhone();renderTx()};
window.openPhoneMonth=(b,key)=>{const m=b.phoneMonths?.[key]?.month;if(m){month=m;phoneMonths=[m]}move('phone');renderPhone()};
window.openPhonePayments=()=>{move('transactions');renderTx();requestAnimationFrame(()=>{if(document.getElementById('transactions').classList.contains('active'))q('details',tx).open=true})};
new MutationObserver(()=>{if(!active()&&dialog.open)dialog.close()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
})();

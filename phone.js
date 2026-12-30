// Phone Lines: monthly responsibility snapshots belong to actual Bills occurrences.
// Member payments are the existing bill reimbursement records, not a second cash ledger.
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
const settings=s=>({...{carrier:'Verizon',selfName:'Me',dueDay:1},...config(s).settings});
const people=s=>[{id:SELF,name:settings(s).selfName},...config(s).people];
const person=(s,id)=>people(s).find(p=>p.id===id);
const name=(s,id,fallback='')=>person(s,id)?.name||fallback||'Former member';
function ownerAt(line,date){return [...(line.assignments||[])].filter(a=>a.date<=date).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)?.personId||''}
function monthRows(s){return (s.bills||[]).flatMap(b=>Object.entries(b.phoneMonths||{}).map(([key,m])=>({b,key,m}))).sort((a,b)=>a.m.month.localeCompare(b.m.month))}
function linked(s,b,key){return !!(s?.bills?.find(x=>x.id===b.id)?.phoneMonths?.[key])}
function byMonth(s,m){return monthRows(s).find(x=>x.m.month===m)}
function members(s,asOf='9999-12-31'){
 const result=new Map();
 const get=(id, fallback)=>{if(!result.has(id))result.set(id,{id,name:name(s,id,fallback),charged:0,received:0,balance:0});return result.get(id)};
 for(const {b,key,m} of monthRows(s)){
  if(m.month+'-01'<=asOf)for(const r of m.charges){if(r.personId!==SELF)get(r.personId,r.ownerName).charged+=total([r])}
  for(const p of b.reimbursements?.[key]||[])if(p.phonePersonId&&p.date<=asOf)get(p.phonePersonId,p.phoneOwnerName).received+=cents(p.amount);
 }
 for(const l of config(s).lines) {const id=ownerAt(l,asOf);if(id&&id!==SELF)get(id);}
 for(const r of result.values())r.balance=r.charged-r.received;
 return [...result.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function payments(s){return monthRows(s).flatMap(({b,key,m})=>(b.reimbursements?.[key]||[]).map((r,index)=>({b,key,m,r,index}))).sort((a,b)=>b.r.date.localeCompare(a.r.date))}
function validate(s){
 const cfg=s.phoneLines;
 if(cfg!=null){
  if(!cfg||!Array.isArray(cfg.people)||!Array.isArray(cfg.lines)||new Set(cfg.people.map(p=>p.id)).size!==cfg.people.length||new Set(cfg.lines.map(l=>l.id)).size!==cfg.lines.length)throw Error('Invalid Phone Lines records.');
  if(cfg.people.some(p=>!idValid(p.id)||p.id===SELF||!labelValid(p.name)))throw Error('Invalid phone member.');
  const st=settings(s);if(!labelValid(st.carrier)||!labelValid(st.selfName)||!Number.isInteger(st.dueDay)||st.dueDay<1||st.dueDay>31)throw Error('Invalid phone billing settings.');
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
   if(!cfg||b.category!=='personal'||b.installment||!billDateValid(key)||!validMonth(m.month)||months.has(m.month)||!Array.isArray(m.charges)||!m.charges.length||!moneyValid(m.total)||m.total<0)throw Error('Invalid linked phone bill.');
   months.add(m.month);
   for(const r of m.charges)if(!idValid(r.lineId)||!config(s).lines.some(l=>l.id===r.lineId)||!person(s,r.personId)||!labelValid(r.ownerName)||!labelValid(r.lineName)||fields.some(k=>!moneyValid(r[k])||k!=='adjustment'&&r[k]<0))throw Error('Invalid phone line charges.');
   if(total(m.charges)!==cents(m.total)||cents(billAmount(b,key))!==total(m.charges.filter(r=>r.personId===SELF))||cents(billFullAmount(b,key))!==cents(m.total))throw Error('Phone bill responsibilities must match its carrier bill.');
   if(b.paid?.[key]&&cents(billCashAmount(b,key))!==cents(m.total))throw Error('Phone bill must match recorded carrier payment.');
   for(const p of b.reimbursements?.[key]||[])if(!billDateValid(p.date)||!moneyValid(p.amount)||p.amount<=0||p.phonePersonId!=null&&(!person(s,p.phonePersonId)||p.phonePersonId===SELF))throw Error('Invalid phone reimbursement.');
  }
 }
}
function ensure(s){return s.phoneLines??={people:[],lines:[],settings:settings(s)}}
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
function recordMonth(s,month,choice,due,amount,charges){
 if(!validMonth(month)||!billDateValid(due)||!moneyValid(amount)||amount<0||!charges.length||total(charges)!==cents(amount))throw Error('The individual responsibilities must equal the carrier bill total.');
 const old=byMonth(s,month);let b,key;
 if(old){
  ({b,key}=old);
  if(b.paid?.[key]&&!old.m.unlocked)throw Error('Unlock the paid bill before correcting responsibilities.');
  if(b.paid?.[key]&&(cents(amount)!==cents(billCashAmount(b,key))||due!==billScheduledDate(b,key)))throw Error('A paid bill’s carrier amount and due date cannot be changed here. Correct the payment in Bills first.');
 }else if(choice){
  const [bid,k]=choice.split('|');b=s.bills.find(x=>String(x.id)===bid);key=k;
  if(!b||b.category!=='personal'||b.installment||b.phoneMonths?.[key]||!billDateValid(key)||billOccurrenceIndex(b,key)<0&&!b.paid?.[key])throw Error('The selected bill occurrence is no longer available.');
  if(b.paid?.[key]&&cents(amount)!==cents(billCashAmount(b,key)))throw Error('The total must match the already recorded carrier payment.');
  due=billScheduledDate(b,key);
 }else{
  b={id:uid('phonebill'),name:settings(s).carrier+' phone bill',category:'personal',frequency:'once',start:due,amount:0,amountType:'fixed',fullAmount:0,shared:true,paid:{},phoneCreated:true};key=due;s.bills.push(b);
 }
 if(due!==billScheduledDate(b,key)){b.paymentDates??={};b.paymentDates[key]=due;}
 const own=dollars(total(charges.filter(r=>r.personId===SELF)));
 if(own<0||own>amount)throw Error('Your total share must be between zero and the carrier bill total.');
 b.actual??={};b.fullActual??={};b.actual[key]=own;b.fullActual[key]=amount;
 // A phone-created one-time bill also gets a correct base rate for all existing views.
 if(b.phoneCreated){b.amount=own;b.fullAmount=amount;b.shared=amount>own;}
 b.phoneMonths??={};b.phoneMonths[key]={month,total:amount,charges:structuredClone(charges),unlocked:false};
 return {b,key,m:b.phoneMonths[key]};
}
function removeMonth(s,month){
 const x=byMonth(s,month);if(!x)return;
 const {b,key}=x;if(b.paid?.[key])throw Error('Undo the carrier payment before deleting a monthly bill.');
 if(b.reimbursements?.[key]?.length)throw Error('This bill has member payments. Correct or remove them in Transactions before deleting.');
 delete b.phoneMonths[key];
 if(b.phoneCreated)s.bills.splice(s.bills.indexOf(b),1);
}
function savePayment(s,month,values,editing){
 const x=byMonth(s,month);if(!x)throw Error('Add a phone bill first.');
 if(!person(s,values.phonePersonId)||values.phonePersonId===SELF||!billDateValid(values.date)||values.date>today()||!moneyValid(values.amount)||values.amount<=0)throw Error('Choose a member, a valid payment date and a positive amount.');
 if(editing){const arr=editing.b.reimbursements?.[editing.key];if(!arr?.[editing.index])throw Error('Payment no longer exists.');arr.splice(editing.index,1);}
 x.b.reimbursements??={};x.b.reimbursements[x.key]??=[];
 x.b.reimbursements[x.key].push({date:values.date,amount:values.amount,phonePersonId:values.phonePersonId,phoneOwnerName:name(s,values.phonePersonId),phoneNote:String(values.phoneNote||'').slice(0,120)});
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
 const rows=monthRows(s).filter(x=>selected(x.m.month)).flatMap(({b,key,m})=>m.charges.filter(r=>(!filter||r.personId===filter)&&(!line||r.lineId===line)).map(r=>({month:m.month,person:r.ownerName,line:r.lineName,amount:total([r]),paid:!!b.paid?.[key]})));
 const pids=line?new Set(monthRows(s).filter(x=>selected(x.m.month)).flatMap(x=>x.m.charges.filter(r=>r.lineId===line).map(r=>r.personId))):null;
 const receipts=payments(s).filter(x=>x.r.date>=from&&x.r.date<=cutoff&&selected(x.r.date.slice(0,7))&&(!filter||x.r.phonePersonId===filter)&&(!pids||pids.has(x.r.phonePersonId))).map(x=>({date:x.r.date,person:name(s,x.r.phonePersonId,x.r.phoneOwnerName||'Unassigned'),month:x.m.month,amount:cents(x.r.amount),note:x.r.phoneNote||''}));
 const balances=members(s,cutoff).filter(r=>(!filter||r.id===filter)&&(!pids||pids.has(r.id)));
 return {rows,receipts,balances,chosen:[filter?name(s,filter):'',line?config(s).lines.find(l=>l.id===line)?.label:''].filter(Boolean).join(' / ')};
}
window.phoneLines={config,settings,people,name,ownerAt,lineDeviceName,saveLine,monthRows,byMonth,linked,members,payments,validate,recordMonth,removeMonth,savePayment,deviceProjection,report,total};
if(typeof document==='undefined')return;
const root=document.getElementById('phone'),tx=document.getElementById('phoneTransactionHost'),dialog=document.getElementById('phoneEditor');
if(!root||!tx||!dialog)return;
let month=monthNow(),txMonth='';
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
function editor(title,html,save){
 if(!active())return;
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
 const st=settings(data);editor('Billing settings',field('Carrier','carrier',st.carrier,'text','required maxlength="120"')+field('Your name','selfName',st.selfName,'text','required maxlength="120"')+field('Usual due day','dueDay',st.dueDay,'number','required min="1" max="31" step="1"')+'<p class="muted">The due day suggests a date for new bills. Enter actual carrier charges each month.</p>',f=>commit(s=>{ensure(s).settings={carrier:value(f,'carrier'),selfName:value(f,'selfName'),dueDay:Number(value(f,'dueDay'))}}));
}
function editBill(){
 const old=byMonth(data,month),st=settings(data),last=billISO(new Date(+month.slice(0,4),+month.slice(5),0,12)),due=old?billScheduledDate(old.b,old.key):month+'-'+String(Math.min(st.dueDay,+last.slice(8))).padStart(2,'0');
 const candidates=billRows(month+'-01',last).filter(x=>x.b.category==='personal'&&!x.b.installment&&!x.b.phoneMonths?.[billKey(x)]);
 const carrierCandidates=candidates.filter(x=>x.b.name.toLowerCase().includes(st.carrier.toLowerCase())||/phone|mobile|wireless|cellular/i.test(x.b.name));
 const linkedChoices=[['','Create a new carrier bill'],...candidates.map(x=>[String(x.b.id)+'|'+billKey(x),x.b.name+' · '+x.date+' · '+mny(billFullAmount(x.b,billKey(x)))])];
 const lines=config(data).lines;if(!lines.length){alert('Add your phone lines and their owners first.');return}
 const snapshots=old?structuredClone(old.m.charges):lines.filter(l=>ownerAt(l,last)).map(l=>({lineId:l.id,personId:ownerAt(l,last),lineName:l.label,ownerName:name(data,ownerAt(l,last)),service:0,device:0,insurance:0,taxes:0,adjustment:0}));
 const form=editor((old?'Edit ':'Add ')+billMonthLabel(month)+' phone bill',(!old?select('Link to a bill already in Bills','choice',linkedChoices,'')+'<p class="muted">If the carrier bill already exists, select it here to avoid recording it twice.</p>':'')+field('Carrier due date','due',due,'date','required')+field('Actual carrier bill total','total',old?.m.total??'','number','min="0" step="0.01" required')+'<div id="phoneChargeRows"></div>'+btn('Add line charge','row')+'<div class="phone-calculated" role="status"></div>',f=>{
  const charges=[...q('#phoneChargeRows',f).querySelectorAll('.phone-charge-edit')].map(row=>{
   const val=k=>q('[name="'+k+'"]',row).value;
   const lineId=val('line'),personId=val('person'),prior=snapshots[Number(row.dataset.snapshot)],line=lines.find(l=>l.id===lineId);
   const r={lineId,personId,lineName:prior?.lineId===lineId?prior.lineName:line.label,ownerName:prior?.personId===personId?prior.ownerName:name(data,personId)};
   for(const k of fields)r[k]=Math.round(Number(val(k))*100)/100;return r;
  });
  const amount=n(f,'total'),selected=value(f,'choice'),date=value(f,'due');
  if(!old&&!selected&&carrierCandidates.length&&!confirm('A carrier bill already exists this month. Create a separate bill anyway?'))throw Error('Choose the existing bill to avoid duplication.');
  commit(s=>recordMonth(s,month,selected,date,amount,charges));
 });
 const rows=q('#phoneChargeRows',form);
 const compute=()=>{const sum=[...rows.querySelectorAll('input[type=number]')].reduce((v,i)=>v+cents(i.value||0),0);const target=cents(n(form,'total'));q('.phone-calculated',form).textContent='Assigned '+mny(dollars(sum))+' · '+(sum===target?'Matches bill total':'Difference '+mny(dollars(target-sum)));};
 function addRow(r,idx=-1){
  const node=document.createElement('div');node.className='phone-charge-edit';node.dataset.snapshot=idx;
  node.innerHTML='<div class="phone-fields">'+select('Phone line','line',lines.map(l=>[l.id,l.label]),r.lineId)+select('Responsible person','person',people(data).map(p=>[p.id,p.name]),r.personId)+fields.map(k=>field(({service:'Plan / service',device:'Device installment',insurance:'Protection',taxes:'Taxes & fees',adjustment:'Adjustment / credit'})[k],k,r[k]??0,'number',(k==='adjustment'?'':'min="0" ')+'step="0.01" required')).join('')+'</div><button type="button" class="danger">Remove charge</button>';
  q('button',node).onclick=()=>{node.remove();compute()};
  q('[name=line]',node).onchange=()=>{const l=lines.find(l=>l.id===q('[name=line]',node).value);q('[name=person]',node).value=ownerAt(l,last)||SELF};
  rows.append(node);compute();
 }
 snapshots.forEach((r,i)=>addRow(r,i));
 q('[data-phone-action=row]',form).onclick=()=>addRow({lineId:lines[0].id,personId:ownerAt(lines[0],last)||SELF});
 form.addEventListener('input',compute);
 if(!old)form.elements.choice.onchange=()=>{const x=candidates.find(x=>String(x.b.id)+'|'+billKey(x)===value(form,'choice'));if(x){form.elements.due.value=x.date;form.elements.total.value=billFullAmount(x.b,billKey(x));form.elements.due.readOnly=true}else form.elements.due.readOnly=false;compute()};
 if(!old&&carrierCandidates.length===1){const suggested=carrierCandidates[0];form.elements.choice.value=String(suggested.b.id)+'|'+billKey(suggested);form.elements.choice.onchange();}
 if(old?.b.paid?.[old.key]){form.elements.total.readOnly=true;form.elements.due.readOnly=true}
 compute();
}
function editPayment(ref){
 const rows=monthRows(data);if(!rows.length){alert('Add a monthly phone bill first.');return}
 const p=ref?.r,persons=people(data).filter(x=>x.id!==SELF);if(!persons.length){alert('Add a member first.');return}
 editor(ref?'Edit phone payment':'Record phone payment',select('Bill month','month',rows.map(x=>[x.m.month,billMonthLabel(x.m.month)]),ref?.m.month||rows.at(-1).m.month)+select('Received from','person',persons.map(x=>[x.id,x.name]),p?.phonePersonId||persons[0].id)+field('Payment date','date',p?.date||today(),'date','required max="'+today()+'"')+field('Amount received','amount',p?.amount??'','number','required min="0.01" step="0.01"')+field('Note','note',p?.phoneNote||'','text','maxlength="120"')+'<p class="muted">Partial payments and overpayments update the member balance and existing reimbursement ledger.</p>',f=>commit(s=>{
  const old=ref?payments(s).find(x=>x.b.id===ref.b.id&&x.key===ref.key&&x.index===ref.index):null;
  savePayment(s,value(f,'month'),{phonePersonId:value(f,'person'),date:value(f,'date'),amount:n(f,'amount'),phoneNote:value(f,'note')},old)
 }));
}
function renderPhone(){
 const host=q('#phoneContent');if(!host||!root.classList.contains('active'))return;
 const open=new Set([...host.querySelectorAll('[data-phone-section][open]')].map(d=>d.dataset.phoneSection));
 const x=byMonth(data,month),cfg=config(data),st=settings(data),paid=!!x?.b.paid?.[x.key],locked=paid&&!x.m.unlocked;
 q('#phoneMonth').value=month;
 const breakdown=x?people(data).map(p=>({p,rows:x.m.charges.filter(r=>r.personId===p.id)})).filter(v=>v.rows.length):[];
 const owing=members(data,today()),unassigned=payments(data).filter(v=>!v.r.phonePersonId).reduce((s,v)=>s+cents(v.r.amount),0);
 const own=x?billAmount(x.b,x.key):0,full=x?.m.total||0;
 const metrics='<div class="phone-metrics">'+[['Carrier bill',x?mny(full):'—'],['My responsibility',x?mny(own):'—'],['Others’ responsibility',x?mny(full-own):'—'],['Carrier status',x?(paid?'Paid':'Unpaid'):'Not entered']].map(([k,v])=>'<div><small>'+e(k)+'</small><strong>'+e(v)+'</strong></div>').join('')+'</div>';
 host.innerHTML=metrics+'<div class="phone-actions">'+(!x?btn('Add monthly bill','bill','','primary'):locked?btn('Unlock responsibilities','unlock'):btn('Edit bill','bill','','primary'))+(paid&&!locked?btn('Lock responsibilities','relock'):'')+(x&&!paid?btn('Delete bill','delete','','danger'):'')+(x?btn('Carrier payment in Bills','bills'):'')+'</div>'+
 section('charges','Monthly responsibilities',x?breakdown.map(({p,rows})=>'<div class="phone-person"><div class="phone-between"><strong>'+e(p.name)+'</strong><strong>'+mny(dollars(total(rows)))+'</strong></div>'+rows.map(r=>'<div class="phone-between phone-line-row"><span>'+e(r.lineName)+' <small>'+fields.filter(k=>r[k]).map(k=>e(k)+' '+mny(r[k])).join(' · ')+'</small></span><strong>'+mny(dollars(total([r])))+'</strong></div>').join('')+'</div>').join('')+(locked?'<p class="muted">Carrier bill paid. Responsibilities locked.</p>':''):'<p>No bill entered for this month.</p>',open)+
 section('balances','Current outstanding balances',owing.filter(r=>r.balance!==0||cfg.lines.some(l=>ownerAt(l,today())===r.id)).map(r=>'<div class="phone-between phone-person"><span><strong>'+e(r.name)+'</strong><small class="muted">Responsibility '+mny(dollars(r.charged))+' · Received '+mny(dollars(r.received))+'</small></span><strong>'+e(r.balance<0?'Credit '+mny(dollars(-r.balance)):mny(dollars(r.balance)))+'</strong></div>').join('')+(unassigned?'<p class="muted">'+mny(dollars(unassigned))+' of existing reimbursements need a member assigned in Transactions.</p>':'')+btn('View member payments in Transactions','transactions'),open)+
 section('manage','Manage people & phone lines','<div class="phone-actions">'+btn('Add person','person')+btn('Add phone line','line','','primary')+'</div>'+people(data).map(p=>'<div class="phone-between"><span>'+e(p.name)+'</span>'+btn('Edit','person',p.id)+'</div>').join('')+cfg.lines.map(l=>{const owner=ownerAt(l,today()),d=l.device,p=d?deviceProjection(d):null;return '<div class="phone-person"><div class="phone-between"><div><strong>'+e(l.label)+'</strong><small>User: '+e(l.userName||'Not entered')+'</small><small>Device: '+e(lineDeviceName(l)||'Not entered')+'</small><small>Responsible for payment: '+e(owner?name(data,owner):'Inactive')+'</small>'+(l.note?'<small>Note: '+e(l.note)+'</small>':'')+'</div>'+btn('Edit line','line',l.id)+'</div><details><summary>Payment responsibility history</summary>'+l.assignments.map(a=>'<div class="phone-between"><span>'+e(a.date)+'</span><span>'+e(a.personId?name(data,a.personId):'Inactive')+'</span></div>').join('')+'</details>'+(p?'<div class="phone-device"><strong>'+e(d.name)+'</strong><small>Est. remaining '+mny(p.balance)+' · '+p.left+' installments'+(p.left?' · '+mny(p.net)+'/month after credit · Expected payoff '+e(p.payoff):p.balance?' · Verify remaining amount':' · Scheduled payoff complete')+'</small></div>':'')+btn(d?'Edit device financing':'Add device financing','device',l.id)+(d?btn('Remove financing','device-remove',l.id,'danger'):'')+'</div>'}).join(''),open)+
 section('settings','Billing settings','<div class="phone-between"><span>Carrier</span><strong>'+e(st.carrier)+'</strong></div><div class="phone-between"><span>Usual due day</span><strong>'+st.dueDay+'</strong></div>'+btn('Edit billing settings','settings'),open);
}
function renderTx(){
 if(!tx)return;
 const open=!!q('details',tx)?.open,all=payments(data),months=[...new Set(all.map(x=>x.r.date.slice(0,7)))];
 tx.innerHTML='<details class="phone-payment-panel"'+(open?' open':'')+'><summary>Phone bill payments received · '+all.length+'</summary><div class="phone-body"><div class="phone-actions">'+btn('Record phone payment','payment','','primary')+'<label>Payment month<select id="phoneTxMonth">'+opts([['','All months'],...months.map(v=>[v,billMonthLabel(v)])],txMonth)+'</select></label></div>'+all.filter(v=>!txMonth||v.r.date.slice(0,7)===txMonth).map(v=>'<div class="phone-between phone-person"><div><strong>'+e(v.r.phonePersonId?name(data,v.r.phonePersonId,v.r.phoneOwnerName):'Unassigned member')+' · '+mny(v.r.amount)+'</strong><small>'+e(v.r.date)+' · Bill '+e(billMonthLabel(v.m.month))+(v.r.phoneNote?' · '+e(v.r.phoneNote):'')+'</small></div><div class="phone-actions">'+btn('Edit','payment-edit',String(all.indexOf(v)))+btn('Delete','payment-delete',String(all.indexOf(v)),'danger')+'</div></div>').join('')+(!all.length?'<p>No phone payments recorded.</p>':'')+'</div></details>';
 q('#phoneTxMonth',tx).onchange=ev=>{txMonth=ev.target.value;renderTx()};
}
function action(ev){
 const b=ev.target.closest('[data-phone-action]');if(!b||!active())return;const id=b.dataset.id,x=byMonth(data,month);
 try{switch(b.dataset.phoneAction){
  case 'person':editPerson(id);break;case 'line':editLine(id);break;case 'device':editDevice(id);break;
  case 'device-remove':if(confirm('Remove the current financing details? Historical bills stay unchanged.'))commit(s=>{delete ensure(s).lines.find(l=>l.id===id).device});break;
  case 'settings':editSettings();break;case 'bill':editBill();break;
  case 'unlock':if(x&&confirm('Unlock the paid bill to correct member responsibilities? Carrier payment stays recorded.'))commit(s=>{byMonth(s,month).m.unlocked=true});break;
  case 'relock':if(x&&x.b.paid?.[x.key])commit(s=>{byMonth(s,month).m.unlocked=false});break;
  case 'delete':if(confirm('Delete this monthly bill? Existing carrier bill history is preserved when linked.'))commit(s=>removeMonth(s,month));break;
  case 'bills':move('bills');break;case 'transactions':window.openPhonePayments();break;
  case 'payment':editPayment();break;case 'payment-edit':editPayment(payments(data)[+id]);break;
  case 'payment-delete':if(confirm('Delete this received payment? All balances will update.')){const r=payments(data)[+id];commit(s=>{s.bills.find(b=>b.id===r.b.id).reimbursements[r.key].splice(r.index,1)})}break;
 }}catch(err){alert(err.message)}
}
root.addEventListener('click',action);tx.addEventListener('click',action);
q('#phoneMonth').onchange=ev=>{if(validMonth(ev.target.value)){month=ev.target.value;renderPhone()}};
q('#phonePrev').onclick=()=>shift(-1);q('#phoneNext').onclick=()=>shift(1);
function shift(n){const d=new Date(+month.slice(0,4),+month.slice(5)-1+n,1,12);month=billISO(d).slice(0,7);renderPhone()}
q('[data-phone-close]',dialog).onclick=()=>dialog.close();
document.querySelector('[data-tab="phone"]').addEventListener('click',renderPhone);
document.querySelector('[data-tab="transactions"]').addEventListener('click',renderTx);
window.renderPhoneLines=()=>{renderPhone();renderTx()};
window.openPhoneMonth=(b,key)=>{const m=b.phoneMonths?.[key]?.month;if(m)month=m;move('phone');renderPhone()};
window.openPhonePayments=()=>{move('transactions');renderTx();requestAnimationFrame(()=>{if(document.getElementById('transactions').classList.contains('active'))q('details',tx).open=true})};
new MutationObserver(()=>{if(!active()&&dialog.open)dialog.close()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
})();

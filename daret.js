// Daret records are part of the private finance database, not actual transfers.
(function(root){
 'use strict';
 const currencies=['USD','MAD','EUR'],limit=60;
 const fail=m=>{throw Error(m)};
 const dateOK=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.slice(0,4)<'1900'||s.slice(0,4)>'2199')return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s};
 const textOK=(x,n=80)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n;
 const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
 const centsOK=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
 const unique=a=>new Set(a).size===a.length;
 function dueDate(start,i){
  if(!dateOK(start)||!Number.isInteger(i)||i<0||i>limit)fail('Invalid Daret date.');
  const [y,m,d]=start.split('-').map(Number),month=new Date(Date.UTC(y,m-1+i,1)),last=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
  month.setUTCDate(Math.min(d,last));return month.toISOString().slice(0,10);
 }
 function positionLabel(start,position,locale="en-US"){
  const prefix="#"+position;
  if(!dateOK(start)||!Number.isInteger(position)||position<1||position>limit)return prefix;
  return prefix+" - "+new Intl.DateTimeFormat(locale,{year:"numeric",month:"long",timeZone:"UTC"}).format(new Date(dueDate(start,position-1)+"T12:00:00Z"));
 }
 function validate(groups){
  if(!Array.isArray(groups)||groups.length>100||!unique(groups.map(g=>g?.id)))fail('Invalid Daret groups. Original records protected.');
  if(!unique(groups.filter(g=>g?.previousCycleId!==undefined).map(g=>g.previousCycleId)))fail('A Daret cycle can have only one successor.');
  for(const g of groups){
   if(!g||!idOK(g.id)||!textOK(g.name)||!currencies.includes(g.currency)||!centsOK(g.amount)||!dateOK(g.start)||!Array.isArray(g.members)||g.members.length<2||g.members.length>limit)fail('Invalid Daret group.');
   if(g.previousCycleId!==undefined&&(!idOK(g.previousCycleId)||g.previousCycleId===g.id))fail('Invalid previous Daret cycle.');
   const ids=g.members.map(m=>m?.id);
   if(!g.members.every(m=>m&&idOK(m.id)&&textOK(m.name))||!unique(ids)||!unique(g.members.map(m=>m.name.toLocaleLowerCase())))fail('Invalid or duplicate Daret participants.');
   if(g.mine!==null&&!ids.includes(g.mine))fail('Invalid Daret personal participant.');
   if(!Array.isArray(g.order)||g.order.length!==ids.length||!unique(g.order)||!g.order.every(id=>ids.includes(id)))fail('Each Daret participant must receive exactly one payout.');
   if(g.reservations!==undefined){validateReservations(ids,g.reservations);if(!g.reservations.every(r=>g.order[r.position-1]===r.member))fail('Reserved payout positions do not match the saved order.');}
   if(!dateOK(dueDate(g.start,ids.length-1)))fail('Daret cycle exceeds the supported date range.');
   if(!Array.isArray(g.rounds)||g.rounds.length!==ids.length)fail('Invalid Daret rounds.');
   for(const r of g.rounds){
    if(!r||!Array.isArray(r.payments)||!unique(r.payments.map(p=>p?.member))||!r.payments.every(p=>p&&ids.includes(p.member)&&centsOK(p.amount)&&p.amount<=g.amount&&dateOK(p.date)))fail('Invalid Daret contribution.');
    if(r.payout!==null&&!dateOK(r.payout))fail('Invalid Daret payout date.');
   }
  }
  return groups;
 }
 const hasActivity=g=>g.rounds.some(r=>r.payments.length||r.payout);
 const orderLocked=g=>hasActivity(g);
 function shuffle(ids,rand=()=>{const b=new Uint32Array(1);root.crypto.getRandomValues(b);return b[0]/4294967296}){
  const a=ids.slice();for(let i=a.length-1;i>0;i--){const n=rand();if(!(n>=0&&n<1))fail('Invalid random draw.');const j=Math.floor(n*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
 }
 function validateReservations(ids,reservations){
  if(!unique(ids)||!Array.isArray(reservations)||!reservations.length||!reservations.every(r=>r&&ids.includes(r.member)&&Number.isInteger(r.position)&&r.position>=1&&r.position<=ids.length))fail('Choose a participant and valid position for every request.');
  if(!unique(reservations.map(r=>r.member)))fail('Each participant can reserve only one position.');
  if(!unique(reservations.map(r=>r.position)))fail('Each reserved position must be unique.');
 }
 function priorityOrder(ids,reservations,rand){
  validateReservations(ids,reservations);
  const fixed=new Map(reservations.map(r=>[r.position,r.member])),reserved=new Set(fixed.values()),remaining=shuffle(ids.filter(id=>!reserved.has(id)),rand);
  return Array.from({length:ids.length},(_,i)=>fixed.has(i+1)?fixed.get(i+1):remaining.shift());
 }
 const freePositions=g=>{const reserved=new Set((g.reservations||[]).map(r=>r.position-1));return g.order.map((_,i)=>i).filter(i=>!reserved.has(i))};
 // Use one description of the draw for both app interfaces and the actual lottery.
 function spinInfo(g){
  const fixed=(g.reservations||[]).map(r=>({position:r.position,member:r.member,name:g.members.find(m=>m.id===r.member)?.name||''})).sort((a,b)=>a.position-b.position);
  const free=freePositions(g),locked=orderLocked(g);
  return {fixed,free,locked,canSpin:!locked&&free.length>=2};
 }
 function spinOrder(g,rand){
  validate([g]);const {free,locked}=spinInfo(g);if(locked)fail('Payout order is locked because payments have been recorded.');if(free.length<2)fail('At least two unreserved positions are required to spin again.');
  const original=free.map(i=>g.order[i]);let drawn;
  for(let attempt=0;attempt<16;attempt++){drawn=shuffle(original,rand);if(drawn.some((id,i)=>id!==original[i]))break;}
  if(drawn.every((id,i)=>id===original[i])){[drawn[0],drawn[1]]=[drawn[1],drawn[0]];}
  const order=g.order.slice();free.forEach((position,i)=>{order[position]=drawn[i]});
  const next={...g,order};validate([next]);return next;
 }
 function create({id,name,currency,amount,start,members,mine,order,reservations,previousCycleId}){
  const g={id,name,currency,amount,start,members,mine:mine||null,order,rounds:order.map(()=>({payments:[],payout:null}))};
  if(previousCycleId!==undefined)g.previousCycleId=previousCycleId;
  if(reservations!==undefined)g.reservations=reservations.map(r=>({...r}));validate([g]);return g;
 }
 function round(g,i){
  const r=g.rounds[i];if(!r)fail('Invalid Daret round.');
  return {due:dueDate(g.start,i),recipient:g.members.find(m=>m.id===g.order[i]),collected:r.payments.reduce((a,p)=>a+p.amount,0),pot:g.members.length*g.amount,paid:r.payments.filter(p=>p.amount===g.amount).length,payout:r.payout};
 }
 function summary(g){
  const paid=g.mine?g.rounds.reduce((n,r)=>n+(r.payments.find(p=>p.member===g.mine)?.amount||0),0):0;
  const mineIndex=g.order.indexOf(g.mine);
  const got=mineIndex>=0&&g.rounds[mineIndex].payout!==null;
  return {paid,expected:g.mine?g.members.length*g.amount:0,received:got?g.members.length*g.amount:0,mineIndex,completed:g.rounds.filter(r=>r.payout&&r.payments.length===g.members.length&&r.payments.every(p=>p.amount===g.amount)).length};
 }
 const cycleComplete=g=>summary(g).completed===g.rounds.length;
 function nextCycle(previous,settings){
  validate([previous]);if(!cycleComplete(previous))fail('Complete every monthly contribution and payout before starting a new cycle.');
  if(!dateOK(settings.start)||settings.start<=dueDate(previous.start,previous.members.length-1))fail('The new cycle must start after the previous cycle’s last due date.');
  const next=create({...settings,previousCycleId:previous.id});validate([previous,next]);return next;
 }
 function setPayment(g,i,member,entry){
  const copy=structuredClone(g);const r=copy.rounds[i];if(!r||!copy.members.some(m=>m.id===member))fail('Invalid contribution.');
  r.payments=r.payments.filter(p=>p.member!==member);if(entry)r.payments.push({member,amount:entry.amount,date:entry.date});delete copy.orderLocked;validate([copy]);return copy;
 }
 function advanceCount(g,i,member){
  if(!Number.isInteger(i)||!g.members.some(m=>m.id===member)||!g.rounds[i])return 0;
  let n=0;for(let k=i;k<g.rounds.length;k++){if(g.rounds[k].payments.some(p=>p.member===member))break;n++}return n;
 }
 function setAdvance(g,i,member,count,date){
  if(!Number.isInteger(count)||count<2||count>advanceCount(g,i,member))fail('Select consecutive unpaid months. Existing payments will not be overwritten.');
  if(!dateOK(date))fail('Invalid advance payment date.');
  const copy=structuredClone(g);
  for(let k=i;k<i+count;k++)copy.rounds[k].payments.push({member,amount:g.amount,date});delete copy.orderLocked;
  validate([copy]);return copy;
 }
 function setPayout(g,i,date){const copy=structuredClone(g);if(!copy.rounds[i])fail('Invalid payout.');copy.rounds[i].payout=date;delete copy.orderLocked;validate([copy]);return copy;}
 function validateSavings(value){
  if(!value||!Array.isArray(value.plans)||!Array.isArray(value.entries)||value.plans.length>100||value.entries.length>6000)fail('Invalid private Daret savings records.');
  if(!unique(value.plans.map(p=>p?.id))||!value.plans.every(p=>p&&idOK(p.id)&&Array.isArray(p.members)&&p.members.length<=limit&&unique(p.members)&&p.members.every(idOK)))fail('Invalid savings contributors.');
  if(!unique(value.entries.map(e=>e?.cycle+'|'+e?.member)))fail('Duplicate savings payout.');
  for(const e of value.entries){
   if(!e||![e.plan,e.cycle,e.member].every(idOK)||!textOK(e.name)||!textOK(e.groupName)||!currencies.includes(e.currency)||!Number.isSafeInteger(e.pot)||e.pot<=0||e.pot>limit*100000000||!dateOK(e.payout)||!dateOK(e.date)||e.date<e.payout||!Array.isArray(e.spending)||e.spending.length>100)fail('Invalid savings payout.');
   if(!unique(e.spending.map(s=>s?.id))||!e.spending.every(s=>s&&idOK(s.id)&&dateOK(s.date)&&s.date>=e.payout&&Number.isSafeInteger(s.amount)&&s.amount>0&&s.amount<=e.pot&&typeof s.comment==='string'&&s.comment.length<=500)||e.spending.reduce((n,s)=>n+s.amount,0)>e.pot)fail('Spending cannot exceed the payout. Check amounts and dates.');
  }
  return value;
 }
 const savingsSpent=e=>e.spending.reduce((n,s)=>n+s.amount,0);
 function savingsSource(e,groups){
  const g=groups.find(g=>g.id===e.cycle),i=g?.order.indexOf(e.member);
  return !!(g&&i>=0&&g.rounds[i].payout===e.payout&&g.amount*g.members.length===e.pot&&g.currency===e.currency);
 }
 function savingsTotals(entries,groups){
  const totals={};
  for(const e of entries){if(!savingsSource(e,groups))continue;const t=totals[e.currency]??={saved:0,spent:0,received:0,people:Object.create(null)};const spent=savingsSpent(e),saved=e.pot-spent; t.saved+=saved;t.spent+=spent;t.received+=e.pot;const person=t.people[e.member]??={name:e.name,saved:0};person.saved+=saved;}
  return totals;
 }
 const api={validateSavings,savingsSpent,savingsSource,savingsTotals,validate,create,dueDate,positionLabel,round,summary,setPayment,setPayout,advanceCount,setAdvance,shuffle,priorityOrder,spinInfo,spinOrder,hasActivity,orderLocked,cycleComplete,nextCycle,currencies,limit};
 if(typeof module==='object'&&module.exports){module.exports=api;return}
 root.daret=api;
 const q=s=>document.querySelector(s),host=q('#daretApp'),dialog=q('#daretEditor');
 if(!host||!dialog)return;
 let selected=null,roundIndex=0,owner=null,pendingCycle=null;
 const localGroups=()=>data.daretGroups||[];
 const groups=()=>root.daretShare?.merge(localGroups())||localGroups();
 const successor=g=>groups().find(x=>x.previousCycleId===g.id);
 const ownMember=g=>g.members.find(m=>m.id===g.mine);
 const fmt=(g,n)=>new Intl.NumberFormat('en-US',{style:'currency',currency:g.currency}).format(n/100);
 const today=()=>billISO(new Date());
 const dateText=d=>d?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z')):'—';
 const dateMonth=d=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const amountCents=s=>{if(!/^\d+(?:\.\d{1,2})?$/.test(String(s).trim()))fail('Enter a positive amount with up to two decimal places.');const n=Math.round(Number(s)*100);if(!centsOK(n))fail('Enter a valid contribution amount.');return n};
 const currentRound=g=>{const now=today().slice(0,7);let index=g.rounds.findIndex((r,i)=>dueDate(g.start,i).slice(0,7)===now);if(index<0)index=g.rounds.findIndex((r,i)=>!round(g,i).payout||round(g,i).collected<round(g,i).pot);return index<0?g.rounds.length-1:index};
 const editable=(g)=>document.documentElement.dataset.appAccess==='open'&&typeof databaseReady!=='undefined'&&databaseReady&&!databaseBlocked&&(root.daretShare?.canEdit(g)??true);
 function persist(next){
  if(!editable())fail('Unlock the app and wait for records to load.');
  validate(next);const old=data.daretGroups;data.daretGroups=next;
  let ok=false;try{ok=autoSaveDatabase()}catch{}
  if(!ok){if(old===undefined)delete data.daretGroups;else data.daretGroups=old;fail('Could not save. Original Daret records preserved.')}
  renderDaret();
 }
 function update(g,next){if(!editable(g)||!groups().includes(g))fail('The group changed or is disconnected. Reopen the editor.');if(root.daretShare?.status(g.id))return root.daretShare.write(g,next);return persist(localGroups().map(x=>x===g?next:x))}
 const emptySavings=()=>({plans:[],entries:[]});
 const privateSavings=()=>data.daretSavings||emptySavings();
 function savingsPlan(g,all=groups()){
  const seen=new Set();while(g.previousCycleId&&!seen.has(g.id)){seen.add(g.id);const parent=all.find(x=>x.id===g.previousCycleId);if(!parent)return g.previousCycleId;g=parent}return g.id;
 }
 const savingsMoney=(currency,n)=>new Intl.NumberFormat('en-US',{style:'currency',currency}).format(n/100);
 function savingsContext(g){
  const all=groups(),plan=savingsPlan(g,all),cycles=all.filter(x=>savingsPlan(x,all)===plan),ledger=privateSavings(),config=ledger.plans.find(x=>x.id===plan);
  const members=config?.members|| (g.mine?[g.mine]:[]),entries=ledger.entries.filter(x=>x.plan===plan);
  return {all,plan,cycles,ledger,members,entries};
 }
 function saveSavings(next){
  if(document.documentElement.dataset.appAccess!=='open'||!databaseReady||databaseBlocked)fail('Unlock the app and wait for your private records.');
  validateSavings(next);const old=data.daretSavings;data.daretSavings=next;let ok=false;try{ok=autoSaveDatabase()}catch{}
  if(!ok){if(old===undefined)delete data.daretSavings;else data.daretSavings=old;fail('Could not save. Original savings records preserved.')}
  renderDaret();
 }
 function savingsMarkup(g){
  const {all,cycles,members,entries}=savingsContext(g),totals=savingsTotals(entries,all),open=host.querySelector('#daretSavings')?.open;
  for(const c of new Set(cycles.map(x=>x.currency))){const t=totals[c]??={saved:0,spent:0,received:0,people:Object.create(null)};for(const id of members){const m=cycles.filter(x=>x.currency===c).flatMap(x=>x.members).find(x=>x.id===id);if(m)t.people[id]??={name:m.name,saved:0}}}
  const balance=Object.entries(totals).map(([c,t])=>savingsMoney(c,t.saved)).join(' · ')||savingsMoney(g.currency,0);
  const metric=(label,n,c)=>'<div class="daret-metric"><small>'+esc(label)+'</small><strong>'+esc(savingsMoney(c,n))+'</strong></div>';
  const cards=Object.entries(totals).map(([c,t])=>'<div class="daret-group-stats">'+metric('Saved',t.saved,c)+metric('Payouts',t.received,c)+metric('Spent',t.spent,c)+'</div><div class="daret-saving-people">'+Object.entries(t.people).map(([id,p])=>'<div><span>'+esc(cycles.flatMap(x=>x.members).find(m=>m.id===id)?.name||p.name)+'</span><strong>'+esc(savingsMoney(c,p.saved))+'</strong></div>').join('')+'</div>').join('');
  const available=cycles.flatMap(c=>c.order.map((id,i)=>({c,id,i}))).filter(({c,id})=>members.includes(id)&&!entries.some(e=>e.cycle===c.id&&e.member===id)).map(({c,id,i})=>{
   const p=c.members.find(m=>m.id===id),paid=c.rounds[i].payout;
   return '<div class="daret-saving-line"><div><strong>'+esc(p.name)+'</strong><small>'+esc(dateMonth(dueDate(c.start,i))+' · '+savingsMoney(c.currency,c.amount*c.members.length))+'</small><small>'+esc(paid?'Received '+dateText(paid):'Payout pending')+'</small></div>'+(paid?'<button class="secondary" type="button" data-act="savings-record" data-cycle="'+esc(c.id)+'" data-id="'+esc(id)+'">Record savings</button>':'<small>Pending</small>')+'</div>';
  }).join('');
  const history=entries.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.payout.localeCompare(a.payout)).map(e=>{
   const active=savingsSource(e,all),c=all.find(x=>x.id===e.cycle),i=c?.order.indexOf(e.member),canEdit=c&&i>=0&&c.rounds[i].payout;
   const spent=savingsSpent(e);
   return '<div class="daret-saving-history"><div class="daret-saving-line"><div><strong>'+esc(e.name)+'</strong><small>'+esc(dateText(e.date)+' · Payout '+dateText(e.payout))+'</small><small>'+esc(savingsMoney(e.currency,e.pot)+' received · '+savingsMoney(e.currency,spent)+' spent')+'</small>'+(active?'':'<small class="daret-status overdue">Payout changed or unavailable — excluded from savings</small>')+'</div><div class="daret-saving-right"><strong>'+esc(savingsMoney(e.currency,e.pot-spent))+'</strong><button class="secondary" type="button" data-act="'+(canEdit?'savings-record':'savings-review')+'" data-cycle="'+esc(e.cycle)+'" data-id="'+esc(e.member)+'">'+(canEdit?'Edit':'Review')+'</button></div></div>'+ (e.spending.length?'<div class="daret-spend-history">'+e.spending.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>'<div><span>'+esc(dateText(x.date)+(x.comment?' · '+x.comment:''))+'</span><strong>'+esc(savingsMoney(e.currency,x.amount))+'</strong></div>').join('')+'</div>':'')+'</div>';
  }).join('');
  const names=members.map(id=>cycles.flatMap(x=>x.members).find(m=>m.id===id)?.name).filter(Boolean);
  return '<details class="daret-fold" id="daretSavings" '+(open?'open':'')+'><summary><strong>Saved money</strong><span>'+esc(balance)+'</span></summary><div class="daret-fold-body"><div class="daret-saving-line"><div><small>Private · only in your finance app</small><strong>'+esc(names.join(' · ')||'Choose contributors')+'</strong></div><button class="secondary" type="button" data-act="savings-people">Contributors</button></div>'+ (cards||'<small>No payout savings recorded yet.</small>')+(available?'<h4>Payouts to track</h4>'+available:'')+'<h4>Savings history</h4>'+(history||'<small>No savings history yet.</small>')+'</div></details>';
 }
 function savingsPeople(g){
  const ctx=savingsContext(g),members=[...new Map(ctx.cycles.flatMap(x=>x.members).map(m=>[m.id,m])).values()];
  openEditor('Savings contributors','<p class="daret-muted">Select the participants whose own payouts will contribute to your combined savings. Past records are kept.</p><div class="daret-savings-choices">'+members.map(m=>'<label><input type="checkbox" name="saver" value="'+esc(m.id)+'" '+(ctx.members.includes(m.id)?'checked':'')+'><span>'+esc(m.name)+'</span></label>').join('')+'</div>',f=>{
   const ids=f.getAll('saver');if(!ids.every(id=>members.some(m=>m.id===id)))fail('Invalid participant.');
   const current=privateSavings();saveSavings({...current,plans:[...current.plans.filter(p=>p.id!==ctx.plan),{id:ctx.plan,members:ids}]});
  });
 }
 function savingsEditor(g,cycle,id,review=false){
  const ctx=savingsContext(g),old=ctx.entries.find(e=>e.cycle===cycle&&e.member===id),c=ctx.cycles.find(x=>x.id===cycle),i=c?.order.indexOf(id);
  const remove=old?()=>{if(!confirm('Remove this private savings record and its spending history? The Daret payout itself is not changed.'))fail('Removal canceled.');const current=privateSavings();saveSavings({...current,entries:current.entries.filter(e=>!(e.cycle===cycle&&e.member===id))})}:null;
  if(review){if(!old)return;openEditor('Review savings · '+old.name,'<p>The linked payout is not currently confirmed. This record stays in your history but is not included in savings. Restore the payout or remove this private record.</p><p>'+esc(savingsMoney(old.currency,old.pot-savingsSpent(old)))+'</p>',()=>{},remove);return}
  if(!c||i<0||!c.rounds[i].payout||(!old&&!ctx.members.includes(id))||!editable(c))return alert('Wait for this payout to be recorded and synchronized.');
  const payout=c.rounds[i].payout,pot=c.amount*c.members.length,name=c.members.find(m=>m.id===id).name,currency=c.currency;
  const amountField=x=>'<label>Amount ('+esc(currency)+')<input name="spendAmount" type="number" min=".01" max="'+pot/100+'" step=".01" required inputmode="decimal" value="'+(x?x.amount/100:'')+'"></label>';
  openEditor('Payout savings · '+name,'<div class="daret-saving-preview"><small>Received '+esc(dateText(payout))+'</small><strong>'+esc(savingsMoney(currency,pot))+'</strong></div><label>Date saved<input type="date" name="savedDate" min="'+esc(payout)+'" max="'+today()+'" required value="'+esc(old&&old.date>=payout?old.date:payout)+'"></label><h4>Spending</h4><div id="daretSpendingRows"></div><button type="button" class="secondary" id="daretAddSpending">+ Add spending</button><div class="daret-advance-total" id="daretSavingsPreview"></div><small class="daret-muted">The unspent amount is credited to '+esc(name)+' in combined savings.</small>',f=>{
   const latest=groups().find(x=>x.id===cycle),j=latest?.order.indexOf(id);
   if(!latest||j<0||latest.rounds[j].payout!==payout||latest.currency!==currency||latest.amount*latest.members.length!==pot||!editable(latest))fail('The payout changed. Reopen the editor.');
   const rows=[...dialog.querySelectorAll('[data-spend-row]')],spending=rows.map(row=>({id:row.dataset.spendRow,amount:Math.round(Number(row.querySelector('[name=spendAmount]').value)*100),date:row.querySelector('[name=spendDate]').value,comment:row.querySelector('[name=spendComment]').value.trim()}));
   if(f.get('savedDate')>today()||spending.some(s=>s.date>today()))fail('Use actual dates, not future dates.');
   const current=privateSavings(),entry={plan:ctx.plan,cycle,member:id,name,groupName:c.name,currency,pot,payout,date:f.get('savedDate'),spending};
   saveSavings({...current,entries:[...current.entries.filter(e=>!(e.cycle===cycle&&e.member===id)),entry]});
  },remove);
  const list=dialog.querySelector('#daretSpendingRows'),preview=dialog.querySelector('#daretSavingsPreview');
  const refresh=()=>{const spent=[...list.querySelectorAll('[name=spendAmount]')].reduce((n,x)=>n+Math.round((Number(x.value)||0)*100),0);preview.textContent=spent>pot?'Spending exceeds the payout.':'Saved by '+name+': '+savingsMoney(currency,pot-spent);preview.classList.toggle('overdue',spent>pot)};
  const add=x=>{const row=document.createElement('div');row.className='daret-spending-row';row.dataset.spendRow=x?.id||uid('daret-spend');row.innerHTML='<div class="daret-spending-fields">'+amountField(x)+'<label>Spent on<input name="spendDate" type="date" required min="'+esc(payout)+'" max="'+today()+'" value="'+esc(x?.date||today())+'"></label><button type="button" class="secondary" aria-label="Remove spending">×</button></div><label>Comment<textarea name="spendComment" maxlength="500" rows="2" placeholder="Where did the money go?">'+esc(x?.comment||'')+'</textarea></label>';row.querySelector('button').onclick=()=>{row.remove();refresh()};list.append(row);refresh()};
  list.addEventListener('input',refresh);dialog.querySelector('#daretAddSpending').onclick=()=>{if(list.children.length<100)add(null)};
  for(const x of old?.spending||[])add(x);refresh();
 }
 const actionIcons={
  group:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--dm-panel2)"/><circle cx="15" cy="17" r="2.5" fill="var(--dm-panel2)"/>',
  new:'<path d="M12 5v14M5 12h14"/>',
  export:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 11v6m-3-3 3 3 3-3"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"/>'
 };
 const actionIcon=type=>'<svg class="daret-action-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+actionIcons[type]+'</svg>';
 const groupAction=(act,icon,label,description,primary=false)=>'<button type="button" class="'+(primary?'primary':'secondary')+'" data-act="'+act+'" aria-label="'+description+'">'+actionIcon(icon)+'<span>'+label+'</span></button>';
 function updateShareStatus(g){
  const el=q('#daretShareStatus');if(!el)return;
  el.hidden=!g||!root.daretShare;if(el.hidden)return;
  const share=root.daretShare.status(g.id);
  const state=!share?(g.sharedDaret?'reconnect':'private'):!share.ready?(share.error?'reconnect':'connecting'):share.enabled?'live':'paused';
  const statuses={reconnect:'Reconnect required',private:'Private plan',connecting:'Connecting…',live:'Live sync',paused:'Sharing paused'};
  const label=statuses[state],text=el.querySelector('[data-share-status-text]');el.dataset.state=state;el.title=state==='live'?'Shared plan · live sync':label;if(text.textContent!==label)text.textContent=label;
 }
 function renderDaret(){
  if(owner!==data){owner=data;selected=null;pendingCycle=null;roundIndex=0;if(dialog.open)dialog.close()}
  if(pendingCycle&&groups().some(x=>x.id===pendingCycle)){selected=pendingCycle;pendingCycle=null;roundIndex=currentRound(groups().find(x=>x.id===selected))}
  let g=groups().find(x=>x.id===selected);
  if(!g&&groups().length){g=groups()[0];selected=g.id;roundIndex=currentRound(g)}
  updateShareStatus(g);
  if(!g){host.innerHTML='<div class="daret-head"><button type="button" class="primary" data-act="new">+ Create group</button></div><div class="daret-empty">Create a rotating savings group to track contributions and payouts.</div>';return}
  roundIndex=Math.max(0,Math.min(g.rounds.length-1,roundIndex));
  const s=summary(g),r=round(g,roundIndex),raw=g.rounds[roundIndex],mine=ownMember(g);
  const openPersonal=host.querySelector('#daretPersonal')?.open,draw=spinInfo(g);
  const metric=(label,value,sub='')=>'<div class="daret-metric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>';
  const members=g.order.map((id,i)=>{
   const m=g.members.find(m=>m.id===id),p=raw.payments.find(x=>x.member===id),remaining=g.amount-(p?.amount||0),isRecipient=id===r.recipient.id;
   const status=!remaining?'Paid':r.due<today()?'Overdue':p?'Partial':'Pending';
   const contribution='<button type="button" class="secondary daret-cell-button" data-act="pay" data-id="'+esc(id)+'" aria-label="'+esc((p?'Edit':'Record')+' contribution for '+m.name)+'"><strong class="daret-status '+(!remaining?'complete':'')+'">'+(p?(!remaining?'✓ ':'')+esc(fmt(g,p.amount)):'Record')+'</strong><small class="daret-status '+(status==='Overdue'?'overdue':'')+'">'+esc(p?dateText(p.date)+(remaining?' · '+status:''):status)+'</small></button>';
   const payout=isRecipient?'<button type="button" class="'+(r.payout?'secondary':'primary')+' daret-cell-button" data-act="payout" aria-label="'+esc((r.payout?'Edit':'Record')+' payout for '+m.name)+'"><strong class="daret-status '+(r.payout?'complete':'')+'">'+(r.payout?'✓ '+esc(fmt(g,r.pot)):'Record')+'</strong><small>'+esc(r.payout?dateText(r.payout):fmt(g,r.pot))+'</small></button>':'<span class="daret-no-payout" aria-label="Not recipient this month">—</span>';
   return '<div class="daret-tracker-row" role="row" data-member="'+esc(id)+'"><div role="rowheader" class="daret-person"><strong>'+esc(m.name)+(id===g.mine?' <small class="daret-me">(Me)</small>':'')+'</strong><small>'+esc(dateMonth(dueDate(g.start,i)))+(draw.fixed.some(x=>x.position===i+1)?' · Reserved #'+(i+1):'')+'</small></div><div role="cell">'+contribution+'</div><div role="cell">'+payout+'</div></div>';
  }).join('');
  const months=g.order.map((id,i)=>{const x=round(g,i);return '<option value="'+i+'" '+(i===roundIndex?'selected':'')+'>'+esc(dateMonth(x.due)+' · '+x.recipient.name+(x.payout?' ✓':''))+'</option>'}).join('');
  const sharing=!!root.daretShare;
  const groupBar='<div class="daret-groupbar"><label class="daret-group-selector"><span class="daret-sr">Group</span>'+actionIcon('group')+'<select id="daretGroup">'+groups().map(x=>'<option value="'+esc(x.id)+'" '+(x.id===selected?'selected':'')+'>'+esc(x.name+(x.previousCycleId||successor(x)?' · '+dateMonth(x.start):''))+'</option>').join('')+'</select></label><div class="daret-group-actions'+(sharing?' has-share':'')+'">'+groupAction('edit','settings','Settings','Group settings')+groupAction('new','new','New','Create group',true)+groupAction('export','export','PDF','Export selected group PDF')+(sharing?groupAction('share','share','Share','Share plan'):'')+'</div></div>';
  const groupStats='<div class="daret-group-stats">'+metric('Contribution',fmt(g,g.amount),'per person')+metric('Monthly pool',fmt(g,r.pot),g.members.length+' people')+metric('Completed',s.completed+' / '+g.members.length,'rounds')+'</div><div class="daret-cycle">'+esc(dateMonth(g.start))+' – '+esc(dateMonth(dueDate(g.start,g.members.length-1)))+'</div>';
  const personal='<details class="daret-fold" id="daretPersonal" '+(openPersonal?'open':'')+'><summary><strong>My Daret</strong><span>'+esc(mine?'Paid '+fmt(g,s.paid)+' · Received '+fmt(g,s.received):'Choose yourself')+'</span></summary><div class="daret-fold-body"><label>My participant<select id="daretMine"><option value="">Not participating</option>'+g.members.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===g.mine?'selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></label>'+(mine?'<div class="daret-group-stats personal">'+metric('Paid',fmt(g,s.paid),'Remaining '+fmt(g,s.expected-s.paid))+metric('My payout',fmt(g,r.pot),dateMonth(dueDate(g.start,s.mineIndex)))+metric('Received',fmt(g,s.received),s.received?'Recorded':'Pending')+'</div>':'')+'</div></details>';
  const spinReason=draw.locked||successor(g)?'Payout order locked':draw.free.length<2?'At least two unreserved positions are needed':draw.fixed.length?'Redraw '+draw.free.length+' unreserved positions':'Redraw all '+draw.free.length+' positions';
  const spinDisabled=!draw.canSpin||!!successor(g);
  const spinText='Spin'+(draw.fixed.length?' ('+draw.free.length+')':'');
  const reservedSummary=draw.fixed.length?'<small class="daret-reserved-summary">Reserved: '+esc(draw.fixed.map(x=>'#'+x.position+' '+x.name).join(' · '))+'</small>':'';
  const following=successor(g);
  const cycleButton=following&&cycleComplete(g)?'<button type="button" class="secondary daret-spin" data-act="next-cycle">Next cycle ›</button>':cycleComplete(g)?'<button type="button" class="primary daret-spin" data-act="new-cycle">+ New cycle</button>':'<button type="button" class="secondary daret-spin" data-act="spin" aria-label="'+esc(spinReason)+'" title="'+esc(spinReason)+'" '+(spinDisabled?'disabled':'')+'><span aria-hidden="true">↻</span> '+esc(spinText)+'</button>';
  const monthly='<section class="daret-card daret-monthly"><div class="daret-section-head"><h3>Payment tracker</h3><div class="daret-round-controls"><label><span class="daret-sr">Month and payout recipient</span><select id="daretRound">'+months+'</select></label>'+cycleButton+'</div>'+reservedSummary+'</div><div class="daret-tracker" role="table" aria-label="Monthly contributions and payouts"><div class="daret-tracker-row daret-tracker-heading" role="row"><span role="columnheader">Participant</span><span role="columnheader">Contribution</span><span role="columnheader">Payout</span></div>'+members+'</div><div class="daret-group-stats daret-month-stats">'+metric('Collected',fmt(g,r.collected),r.paid+' / '+g.members.length+' paid')+metric('Outstanding',fmt(g,r.pot-r.collected),'Due '+dateText(r.due))+'</div><div class="daret-progress" role="progressbar" aria-label="Monthly contributions collected" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(Math.min(100,r.collected/r.pot*100))+'"><span style="width:'+Math.min(100,r.collected/r.pot*100)+'%"></span></div></section>';
  host.innerHTML=groupBar+groupStats+personal+savingsMarkup(g)+monthly;
 }
 function openEditor(title,markup,onSave,onRemove){
  const form=dialog.querySelector('form'),expected=data;
  dialog.querySelector('h3').textContent=title;dialog.querySelector('.daret-fields').innerHTML=markup;
  const error=dialog.querySelector('.daret-error'),remove=dialog.querySelector('[data-remove]');error.textContent='';remove.hidden=!onRemove;
  let busy=false;
  function run(action){if(busy)return;try{if(data!==expected)fail('Records changed. Close and reopen this editor.');const result=action();if(result?.then){busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);result.then(()=>{if(dialog.open)dialog.close()},err=>{error.textContent=err.message||'Could not save.'}).finally(()=>{busy=false;buttons.forEach(b=>b.disabled=false)})}else dialog.close()}catch(err){error.textContent=err.message}}
  form.onsubmit=e=>{e.preventDefault();run(()=>onSave(new FormData(form),form))};
  remove.onclick=()=>run(onRemove);
  dialog.showModal();
 }
 function groupEditor(g,previous=null){
  const locked=g&&(orderLocked(g)||successor(g)),source=g||previous;
  const original=source?source.order.map(id=>source.members.find(m=>m.id===id).name).join('\n'):'';
  const parseNames=value=>String(value).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  openEditor(previous?'Start next cycle':g?'Group settings':'Create Daret group','<label>Group name<input name="name" maxlength="80" required value="'+esc(source?.name||'')+'"></label>'+(locked?'<p class="daret-muted">The payout order, amount and cycle are locked while any contribution or payout is recorded.</p>':'<div class="daret-fields-grid"><div class="daret-setting-fields"><label>Contribution per person<input name="amount" type="number" min="0.01" max="1000000" step="0.01" inputmode="decimal" required value="'+(source?source.amount/100:'')+'"></label><label>Currency<select name="currency">'+currencies.map(c=>'<option '+(source?.currency===c?'selected':'')+'>'+c+'</option>').join('')+'</select></label><label>First contribution date<input name="start" type="date" required value="'+esc(previous?dueDate(previous.start,previous.members.length):g?.start||today())+'"></label></div><label class="daret-setting-people">Participants<textarea name="members" required rows="5" placeholder="One name per line">'+esc(original)+'</textarea></label></div><label>Payout order<select name="order"><option value="manual">Use names in the order entered</option><option value="lottery" '+(!g?'selected':'')+'>Random draw</option><option value="priority" '+(g?.reservations?'selected':'')+'>Reserve positions, draw remaining</option></select></label><div class="daret-reservations" hidden><strong class="daret-reservations-head">Requested positions</strong><div class="daret-reservation-list"></div><div class="daret-request-actions"><button type="button" class="secondary" data-reserve-add>+ Add request</button></div><small class="daret-muted">Unreserved positions are randomly drawn.</small></div><p class="daret-muted">Each participant receives one monthly pool and contributes in every round, including their own payout month.</p>'),(f)=>{
   const name=String(f.get('name')).trim();
   if(locked)return update(g,{...g,name});
   const names=parseNames(f.get('members'));
   if(names.length<2||names.length>limit)fail('Enter 2–60 participants.');
   if(!unique(names.map(n=>n.toLocaleLowerCase())))fail('Participant names must be unique.');
   const members=names.map(n=>({id:source?.members.find(m=>m.name.toLocaleLowerCase()===n.toLocaleLowerCase())?.id||uid('daret-member'),name:n}));
   const ids=members.map(m=>m.id),mode=f.get('order');
   const reservations=mode==='priority'?[...dialog.querySelectorAll('.daret-reservation-row')].map(row=>({member:members.find(m=>m.name===row.querySelector('[data-reserve-member]').value)?.id,position:Number(row.querySelector('[data-reserve-position]').value)})):undefined;
   if(reservations)validateReservations(ids,reservations);
   const sameReservations=reservations&&g?.reservations&&ids.length===g.members.length&&ids.every(id=>g.order.includes(id))&&reservations.length===g.reservations.length&&reservations.every(r=>g.reservations.some(old=>old.member===r.member&&old.position===r.position));
   const order=mode==='priority'?(sameReservations?g.order.slice():priorityOrder(ids,reservations)):mode==='lottery'?shuffle(ids):ids;
   const settings={id:g?.id||uid('daret'),name,currency:f.get('currency'),amount:amountCents(f.get('amount')),start:f.get('start'),members,mine:ids.includes(source?.mine)?source.mine:null,order,reservations,previousCycleId:g?.previousCycleId};
   if(previous&&(!groups().includes(previous)||successor(previous)))fail('This cycle changed or already has a successor. Reopen the group.');
   const next=previous?nextCycle(previous,settings):create(settings);
   if(mode!=='manual'&&!sameReservations&&!confirm(mode==='priority'?'Save '+reservations.length+' reserved position(s) and randomly assign the remaining participants?':'Save this random payout order? The result will be shown in the schedule.'))fail('Draw not saved.');
   selected=next.id;roundIndex=currentRound(next);if(g)return update(g,next);if(previous&&root.daretShare?.status(previous.id)){pendingCycle=next.id;return root.daretShare.related(previous,next,true).catch(err=>{pendingCycle=null;throw err})}return persist([...localGroups(),next]);
  },g&&!locked&&!successor(g)&&!root.daretShare?.status(g.id)&&!privateSavings().entries.some(e=>e.cycle===g.id)?()=>{if(!confirm('Delete this empty Daret group?'))fail('Deletion canceled.');return persist(localGroups().filter(x=>x!==g))}:null);
  if(!locked){
   const names=dialog.querySelector('[name=members]'),start=dialog.querySelector('[name=start]'),mode=dialog.querySelector('[name=order]'),panel=dialog.querySelector('.daret-reservations'),list=panel.querySelector('.daret-reservation-list'),add=panel.querySelector('[data-reserve-add]');
   const options=()=>[...new Set(parseNames(names.value))].slice(0,limit);
   const readRows=()=>[...list.querySelectorAll('.daret-reservation-row')].map(row=>({row,member:row.querySelector('[data-reserve-member]'),position:row.querySelector('[data-reserve-position]')}));
   const refresh=()=>{
    const active=mode.value==='priority',people=options(),rows=readRows(),chosen=rows.map(r=>({member:r.member.value,position:Number(r.position.value)}));
    panel.hidden=!active;add.disabled=!active||rows.length>=people.length;
    rows.forEach((r,i)=>{
     const own=chosen[i];
     r.member.innerHTML='<option value="">Select participant</option>'+people.map(n=>'<option value="'+esc(n)+'" '+(chosen.some((c,j)=>j!==i&&c.member===n)?'disabled':'')+'>'+esc(n)+'</option>').join('');
     r.member.value=people.includes(own.member)?own.member:'';
     r.position.innerHTML='<option value="">Position</option>'+people.map((_,j)=>'<option value="'+(j+1)+'" '+(chosen.some((c,k)=>k!==i&&c.position===j+1)?'disabled':'')+'>'+esc(positionLabel(start.value,j+1))+'</option>').join('');
     r.position.value=own.position>0&&own.position<=people.length?String(own.position):'';
     r.member.disabled=r.position.disabled=!active;r.member.required=r.position.required=active;
    });
   };
   const addRow=(member='',position=0)=>{
    const row=document.createElement('div');row.className='daret-reservation-row';
    row.innerHTML='<select data-reserve-member aria-label="Participant requesting a position"><option value="'+esc(member)+'">'+esc(member)+'</option></select><select data-reserve-position aria-label="Requested payout position"><option value="'+(position||'')+'">'+(position||'')+'</option></select><button type="button" class="secondary" data-reserve-remove aria-label="Remove request">×</button>';
    list.appendChild(row);refresh();
   };
   const newRow=()=>{
    const used=new Set(readRows().map(r=>Number(r.position.value))),position=options().findIndex((_,i)=>!used.has(i+1))+1;
    addRow('',position);
   };
   add.onclick=()=>newRow();list.addEventListener('change',refresh);
   list.addEventListener('click',e=>{const button=e.target.closest('[data-reserve-remove]');if(button){button.closest('.daret-reservation-row').remove();refresh()}});
   names.addEventListener('input',refresh);start.addEventListener('input',refresh);start.addEventListener('change',refresh);mode.addEventListener('change',()=>{if(mode.value==='priority'&&!readRows().length)newRow();refresh()});
   for(const r of g?.reservations||[])addRow(g.members.find(m=>m.id===r.member).name,r.position);
   if(mode.value==='priority'&&!readRows().length)newRow();refresh();
  }
 }
 function paymentEditor(g,member){
  const i=roundIndex,m=g.members.find(m=>m.id===member),p=g.rounds[i].payments.find(x=>x.member===member);
  if(!m)return;
  const count=advanceCount(g,i,member);
  const advance=count>1?'<label>Months to cover<select name="months"><option value="1">This month only · '+esc(dateMonth(dueDate(g.start,i)))+'</option>'+Array.from({length:count-1},(_,j)=>{const n=j+2;return '<option value="'+n+'">'+n+' months · through '+esc(dateMonth(dueDate(g.start,i+n-1)))+'</option>'}).join('')+'</select></label><div class="daret-advance-total" aria-live="polite" hidden></div>':'';
  openEditor('Contribution · '+m.name,advance+'<label>Amount for this month ('+esc(g.currency)+')<input name="amount" type="number" inputmode="decimal" min="0.01" max="'+g.amount/100+'" step="0.01" required value="'+(p?p.amount/100:g.amount/100)+'"></label><label>Actual payment date<input name="date" type="date" required value="'+esc(p?.date||today())+'"></label><p class="daret-muted">Record the total received for a month, or cover consecutive unpaid months with one payment. Existing records are protected.</p>',f=>{
   if(f.get('date')>today())fail('An actual contribution cannot have a future date.');
   const n=Number(f.get('months')||1);
   if(n>1)return update(g,setAdvance(g,i,member,n,f.get('date')));
   return update(g,setPayment(g,i,member,{amount:amountCents(f.get('amount')),date:f.get('date')}));
  },p?()=>{if(!confirm('Remove this contribution record?'))fail('Removal canceled.');return update(g,setPayment(g,i,member,null))}:null);
  const select=dialog.querySelector('[name=months]'),amount=dialog.querySelector('[name=amount]'),total=dialog.querySelector('.daret-advance-total');
  if(select)select.onchange=()=>{const n=Number(select.value);amount.readOnly=n>1;if(n>1)amount.value=g.amount/100;total.hidden=n===1;total.textContent='Total payment: '+fmt(g,n*g.amount)+' ('+n+' months)';};
 }
 function payoutEditor(g){
  const i=roundIndex,r=round(g,i),p=g.rounds[i].payout;
  openEditor('Payout · '+r.recipient.name,'<p>Full monthly pool: <strong>'+esc(fmt(g,r.pot))+'</strong></p><label>Actual payout date<input name="date" type="date" required value="'+esc(p||today())+'"></label>'+(r.collected<r.pot?'<p class="daret-muted">Some contributions are outstanding. Only confirm if the full pool was actually paid.</p>':''),f=>{if(f.get('date')>today())fail('An actual payout cannot have a future date.');if(r.collected<r.pot&&!confirm('Confirm the full payout despite outstanding contributions?'))fail('Payout not recorded.');return update(g,setPayout(g,i,f.get('date')))},p?()=>{if(!confirm('Undo this payout record?'))fail('Undo canceled.');return update(g,setPayout(g,i,null))}:null);
 }
 function shareEditor(g){
  if(!root.daretShare||document.documentElement.dataset.appAccess!=='open')return;
  let box=document.getElementById('daretShareDialog');if(!box){box=document.createElement('dialog');box.id='daretShareDialog';box.className='daret-share-dialog';box.innerHTML='<h3>Share Daret plan</h3><div data-share-detail></div><p role="status" data-share-message></p><div class="daret-actions"><button type="button" class="secondary" data-share-close>Close</button></div>';document.body.append(box);box.querySelector('[data-share-close]').onclick=()=>box.close()}
  const detail=box.querySelector('[data-share-detail]'),message=box.querySelector('[data-share-message]');message.textContent='';
  const btn=(text,action,primary=false)=>{const b=document.createElement('button');b.type='button';b.className=primary?'primary':'secondary';b.textContent=text;b.onclick=async()=>{b.disabled=true;try{await action()}catch(err){message.textContent=err.message||'Unable to share. Try again.'}finally{b.disabled=false}};return b};
  function show(id,enabled){
   detail.replaceChildren();const note=document.createElement('p');note.textContent='Enter this Plan ID in the separate Daret app. Anyone with the ID can manage this plan’s settings, participants, payout order, payments and subsequent cycles while sharing is enabled. Keep it private.';detail.append(note);
   const input=document.createElement('input');input.readOnly=true;input.value=id;input.setAttribute('aria-label','Plan ID');detail.append(input);
   const actions=document.createElement('div');actions.className='daret-actions';actions.append(btn('Copy Plan ID',async()=>{try{await navigator.clipboard.writeText(id);message.textContent='Plan ID copied.'}catch{input.select();message.textContent='Select and copy the Plan ID.'}}),btn(enabled?'Pause access':'Resume access',async()=>{await root.daretShare.setEnabled(g.id,!enabled);show(id,!enabled);message.textContent=enabled?'Sharing paused.':'Sharing enabled.'}));detail.append(actions);
   const link=document.createElement('a');link.href='/daret/';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open Daret app';detail.append(link)
  }
  const state=root.daretShare.status(g.id);if(state?.ready)show(state.token,state.enabled);else{detail.replaceChildren();const note=document.createElement('p');note.textContent=state?'Connecting to shared plan…':'Share only this Daret plan, not your other financial records.';detail.append(note);if(!state&&!g.sharedDaret)detail.append(btn('Create Plan ID',async()=>{if(!confirm('Give anyone with this private Plan ID full management access to this Daret group and its subsequent cycles?'))return;const id=await root.daretShare.createShare(g);const backup=localGroups().find(x=>x.id===g.id);if(backup&&!backup.sharedDaret){try{persist(localGroups().map(x=>x===backup?{...x,sharedDaret:true}:x))}catch{message.textContent='Plan shared; local backup marker could not be saved.'}}show(id,true)},true))}
  if(!box.open)box.showModal();
 }
 host.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const g=groups().find(x=>x.id===selected);if(b.dataset.act==='share'&&g){shareEditor(g);return}if(g&&b.dataset.act.startsWith('savings-')){if(!editable())return alert('Unlock the app and wait for your private records.');if(b.dataset.act==='savings-people')savingsPeople(g);else savingsEditor(g,b.dataset.cycle,b.dataset.id,b.dataset.act==='savings-review');return}if(!editable(b.dataset.act==='new'?null:g))return alert('Unlock the app and wait for Daret to connect.');if(b.dataset.act==='new')groupEditor(null);else if(g){if(b.dataset.act==='export'){try{if(!root.daretPdf||!root.financeStatements)fail('PDF export is not ready. Reload the app.');root.daretPdf.download(g,today())}catch(err){alert('Could not export Daret PDF: '+err.message)}}if(b.dataset.act==='spin'){try{const draw=spinInfo(g);if(!draw.canSpin||successor(g))fail('This payout order cannot be redrawn.');const question=draw.fixed.length?'These reserved positions will stay fixed:\n'+draw.fixed.map(x=>'#'+x.position+' '+x.name).join('\n')+'\n\nSpin the '+draw.free.length+' remaining positions?':'No reserved positions are saved. Randomly rearrange all '+draw.free.length+' participants?';if(confirm(question))await update(g,spinOrder(g))}catch(err){alert(err.message)}}if(b.dataset.act==='new-cycle'){if(cycleComplete(g)&&!successor(g))groupEditor(null,g);else alert('Finish the cycle or open its existing successor.')}if(b.dataset.act==='next-cycle'){const next=successor(g);if(next){selected=next.id;roundIndex=currentRound(next);renderDaret()}}if(b.dataset.act==='edit')groupEditor(g);if(b.dataset.act==='pay')paymentEditor(g,b.dataset.id);if(b.dataset.act==='payout')payoutEditor(g);}});
 host.addEventListener('change',async e=>{const g=groups().find(x=>x.id===selected);try{if(e.target.id==='daretGroup'){selected=e.target.value;roundIndex=currentRound(groups().find(x=>x.id===selected));renderDaret()}else if(e.target.id==='daretRound'){roundIndex=+e.target.value;renderDaret()}else if(e.target.id==='daretMine'&&g)await update(g,{...g,mine:e.target.value||null})}catch(err){alert(err.message);renderDaret()}});
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
 new MutationObserver(()=>{if(document.documentElement.dataset.appAccess!=='open'){if(dialog.open)dialog.close();const share=document.getElementById('daretShareDialog');if(share?.open)share.close()}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 root.renderDaret=renderDaret;
})(globalThis);

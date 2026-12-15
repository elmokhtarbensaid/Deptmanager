let data={version:1,cards:[]}; let fileHandle=null;
const $=s=>document.querySelector(s);
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const uid=p=>p+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
function txSigned(t){ return ['payment','credit'].includes(t.type)?-Number(t.amount):Number(t.amount); }
function balance(card){ return Math.max(0, Number(card.startingBalance||0) + card.transactions.reduce((b,t)=>b+txSigned(t),0)); }

function cardMinimum(card, outstanding=balance(card), billedInterest=null){
 const B=Math.max(0,Number(outstanding)||0); if(B<0.005)return 0;
 if(arguments.length===1){const key=statementMinimumKey(card);const amount=data.minimumAmountOverrides?.[key];if(amount!=null)return Math.round(Math.min(B,Math.max(0,Number(amount)))*100)/100;if(card.statementMinimum!=null&&!card.statementMinimumCycle){data.minimumAmountOverrides??={};data.minimumAmountOverrides[key]=Number(card.statementMinimum);card.statementMinimumCycle=true;card.statementMinimum=null;return Math.round(Math.min(B,Math.max(0,data.minimumAmountOverrides[key]))*100)/100;}}
 const name=(String(card.name||'')+' '+String(card.issuer||'')).toLowerCase();
 const I=Math.max(0,billedInterest===null?B*Math.max(0,Number(card.apr)||0)/1200:Number(billedInterest)||0);
 const base=Math.max(0,B-I), cents=x=>Math.round((x+Number.EPSILON)*100)/100, whole=x=>Math.round(x), ceil=x=>Math.ceil(x-1e-9);
 let due;
 if(/ready now|overdraft/.test(name))due=Math.max(18,B*.02);
 else if(/mercury/.test(name))due=Math.max(15,cents(base*.01+I));
 else if(/apple/.test(name))due=Math.max(25,ceil(B*.01+I));
 else if(/costco|citi/.test(name))due=Math.max(35,whole(base*.01)+I,whole(base*.015));
 else if(/capital one|quicksilver|platinum/.test(name))due=Math.max(25,whole(base*.01+I));
 else if(/truist|spectrum/.test(name))due=Math.max(27,whole(base*.01+I));
 else if(/chase|slate/.test(name))due=Math.max(40,whole(base*.01+I));
 else if(/ollo|merrick/.test(name))due=Math.max(25,ceil(base*.01+I));
 else due=Math.max(25,ceil(base*.01+I));
 return cents(Math.min(B,due));
}
function sortedTx(card){return [...(card.transactions||[])].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));}
function sortedCards(){return [...(data.cards||[])].sort((a,b)=>balance(a)-balance(b)||String(a.name||'').localeCompare(String(b.name||'')));}
function monthlyRate(apr){return Math.pow(1+Number(apr)/100,1/12)-1}
function notifyDebt(msg,kind='success'){
let host=document.getElementById('debtToastHost');if(!host){host=document.createElement('div');host.id='debtToastHost';host.setAttribute('aria-live','polite');document.documentElement.append(host);Object.assign(host.style,{position:'fixed',top:'18px',right:'18px',bottom:'auto',left:'auto',zIndex:'2147483647',display:'flex',flexDirection:'column',gap:'8px',width:'min(360px, calc(100vw - 36px))',pointerEvents:'none',margin:'0',padding:'0',border:'0',background:'transparent',overflow:'visible'});if(typeof host.showPopover==='function'){host.setAttribute('popover','manual');host.showPopover()}}
const cloud=/^Cloud sync:/i.test(msg);if(cloud)for(const child of [...host.children])if(child.dataset.cloud==='true')child.remove();
const el=document.createElement('div');el.dataset.cloud=String(cloud);el.setAttribute('role',kind==='error'?'alert':'status');const colors=kind==='error'?['#482e34','#a45c65','#ffd2d5']:kind==='info'?['#303c4c','#586b85','#e0ebfa']:['#263c35','#4a7565','#d0f8e2'];Object.assign(el.style,{display:'flex',alignItems:'center',gap:'10px',padding:'14px 16px',borderRadius:'11px',border:'1px solid '+colors[1],background:colors[0],color:colors[2],font:'600 14px system-ui',boxShadow:'0 8px 24px #0009',boxSizing:'border-box',opacity:'1'});const icon=document.createElement('span');icon.textContent=kind==='error'?'⚠':kind==='info'?'↻':'✓';Object.assign(icon.style,{fontSize:'19px',flexShrink:'0',color:colors[2]});const label=document.createElement('span');label.textContent=msg;el.append(icon,label);host.append(el);while(host.children.length>3)host.firstElementChild.remove();setTimeout(()=>el.remove(),kind==='error'?7000:4500)}
function setStatus(msg,good=false){const status=$('#status');if(status){status.textContent=msg;status.style.borderColor=good?'#86efac':'#e5e7eb';}if(/FAILED|unsaved local/i.test(msg))notifyDebt(msg,'error');else if(/^Cloud sync: updated\./i.test(msg))return;else if(/saving…|newer changes/i.test(msg))notifyDebt(msg,'info');else if(/saved successfully|updated\.|device only|saved locally/i.test(msg))notifyDebt(msg,good?'success':'info');else if(/^(Card|Transaction) (added|updated|deleted)/.test(msg))notifyDebt(msg.replace(' and saved',''),'success')}
function render(){
  const cards=sortedCards(), total=cards.reduce((s,c)=>s+balance(c),0), limits=cards.reduce((s,c)=>s+Number(c.creditLimit||0),0);
  const min=cards.reduce((s,c)=>s+cardMinimum(c),0);
  const interest=cards.reduce((s,c)=>s+balance(c)*Number(c.apr||0)/100/12,0);
  const util=limits?total/limits*100:0;
  $('#stats').innerHTML=[['Total debt',money(total)],['Credit limit',money(limits)],['Utilization',util.toFixed(1)+'%'],['Monthly minimums',money(min)],['Est. monthly interest',money(interest)]].map(x=>`<div class="stat"><small>${x[0]}</small><strong>${x[1]}</strong></div>`).join('');
  $('#dashboardCards').innerHTML=cards.length?cards.map(card=>{const b=balance(card),lim=Number(card.creditLimit)||0,pct=lim?Math.min(100,b/lim*100):0;return `<div class="account-card"><h3>${esc(card.name)}</h3><div class="muted">${esc(card.issuer||'')}</div><div class="balance">${money(b)}</div><div class="progress"><span style="width:${pct}%"></span></div><div class="mini"><span>${pct.toFixed(1)}% used</span><span>${Number(card.apr||0).toFixed(2)}% APR</span></div><div class="mini"><span>Min ${money(cardMinimum(card))}</span><span>Due day ${card.dueDay||'—'}</span></div></div>`}).join(''):'<div class="empty">No credit cards yet.</div>';
  $('#cardsTable').innerHTML=cards.length?cards.map(c=>`<tr><td data-label="Card"><strong>${esc(c.name)}</strong><br><span class="muted">${esc(c.issuer||'')}</span></td><td data-label="Balance">${money(balance(c))}</td><td data-label="Limit">${money(c.creditLimit)}</td><td data-label="APR">${Number(c.apr||0).toFixed(2)}%</td><td data-label="Minimum">${money(cardMinimum(c))}</td><td data-label="Due">${c.dueDay||'—'}</td><td data-label="Actions" class="actions"><button class="secondary" onclick="editCard('${c.id}')">Edit</button><button class="danger" onclick="deleteCard('${c.id}')">Delete</button></td></tr>`).join(''):'<tr><td colspan="7" class="empty">No cards.</td></tr>';
  const opts=cards.map(c=>`<option value="${c.id}">${esc(c.name)} — ${money(balance(c))}</option>`).join('');
  $('#txCardFilter').innerHTML='<option value="">All cards</option>'+opts;
  renderTransactions(); if(typeof renderDashboardExtras==='function')renderDashboardExtras(); if(document.querySelector('#payoff.active')) queuePayoffRender();
}
let txSelectedYear='',txPreviousFilters='';
const txMonthOpen=new Map();
function renderTransactions(){
  const cf=$('#txCardFilter').value,tf=$('#txTypeFilter').value,month=document.querySelector('#txMonthFilter')?.value||'';let rows=[];
  for(const c of data.cards||[]){if(cf&&c.id!==cf)continue;let running=Number(c.startingBalance)||0;for(const t of sortedTx(c)){running+=txSigned(t);if(tf&&t.type!==tf)continue;if(month&&!String(t.date||'').startsWith(month))continue;rows.push({...t,card:c.name,balanceAfter:Math.max(0,running),utilizationAfter:Number(c.creditLimit)>0?(Math.max(0,running)/Number(c.creditLimit)*100).toFixed(1)+'%':'N/A'});}}
  rows.sort((a,b)=>b.date.localeCompare(a.date));
  const tbody=$('#txTable'),years=[...new Set(rows.map(t=>t.date.slice(0,4)))].sort().reverse(),filterKey=JSON.stringify([cf,tf,month]);
if(filterKey!==txPreviousFilters||!years.includes(txSelectedYear))txSelectedYear=years[0]||'';txPreviousFilters=filterKey;
let nav=document.getElementById('txYearPagination');if(!nav){nav=document.createElement('div');nav.id='txYearPagination';nav.className='tx-year-pagination';nav.setAttribute('aria-label','Transaction year pagination');tbody.closest('table').parentElement.before(nav)}
nav.replaceChildren();const paginate=new Set(rows.map(t=>t.date.slice(0,7))).size>12;nav.hidden=!paginate;
if(paginate){const index=years.indexOf(txSelectedYear);const button=(label,target)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.disabled=target<0||target>=years.length;b.onclick=()=>{txSelectedYear=years[target];renderTransactions()};return b};const title=document.createElement('strong');title.textContent=txSelectedYear+' · '+(index+1)+' / '+years.length;nav.append(button('‹ Newer',index-1),title,button('Older ›',index+1));}
if(paginate)rows=rows.filter(t=>t.date.slice(0,4)===txSelectedYear);
  if(!rows.length){tbody.innerHTML='<tr class="tx-empty"><td colspan="7" class="empty">No transactions match these filters.</td></tr>';return}
  const icons={
    payment:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
    credit:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m9 12 2 2 4-4"/>',
    purchase:'<circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/><path d="M2 3h2l3 13h13l2-9H5"/>',
    interest:'<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M19 5 5 19"/>',
    fee:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>'
  };
  const svg=type=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[type]||icons.fee)+'</svg>';
  const formatDate=date=>{const d=new Date(String(date)+'T12:00:00');return Number.isNaN(d.getTime())?date:d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})};
  const monthCounts=new Map();for(const t of rows){const m=t.date.slice(0,7);monthCounts.set(m,(monthCounts.get(m)||0)+1)}
  const isOpen=m=>txMonthOpen.get(m)===true;
  const groups=new Map();
  rows.forEach(t=>{
    const m=t.date.slice(0,7);if(!groups.has(m))groups.set(m,[]);
    const positive=['payment','credit'].includes(t.type);
    const type=t.type==='purchase'?'Purchase':t.type==='credit'?'Credit':t.type==='fee'?'Fee':t.type.charAt(0).toUpperCase()+t.type.slice(1);
    const label=type+' – '+(t.description||t.card);
    const id=String(t.id).replace(/[^a-zA-Z0-9_-]/g,'');
    groups.get(m).push('<tr class="tx-compact-row" data-month="'+esc(m)+'" data-tx-id="'+esc(id)+'" tabindex="0" role="button" aria-expanded="false" aria-label="Show details for '+esc(label)+'">'+
      '<td class="tx-main" colspan="7"><span class="tx-row-icon tx-icon-'+esc(t.type)+'">'+svg(t.type)+'</span><span class="tx-row-copy"><strong>'+esc(label)+'</strong><small>'+esc(formatDate(t.date))+'</small></span><strong class="tx-row-amount '+(positive?'positive':'')+'">'+(positive?'-':'')+money(t.amount)+'</strong><span class="tx-chevron" aria-hidden="true">›</span></td>'+
      '<td class="tx-expanded" colspan="7"><div class="tx-detail-grid"><span>Card <strong>'+esc(t.card)+'</strong></span><span>Balance after <strong>'+money(t.balanceAfter)+'</strong></span><span>Utilization after <strong>'+esc(t.utilizationAfter)+'</strong></span></div><div class="tx-row-actions"><button type="button" class="secondary" data-tx-action="edit">Edit</button><button type="button" class="danger" data-tx-action="delete">Delete</button></div></td></tr>');
  });
  tbody.innerHTML=[...groups].map(([m,items])=>'<tr class="tx-month-group"><td colspan="7"><button type="button" class="tx-month-toggle" data-month="'+esc(m)+'" aria-expanded="'+isOpen(m)+'"><span>'+esc(new Date(m+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}))+'</span><small>'+monthCounts.get(m)+' transactions</small><span class="tx-month-chevron" aria-hidden="true">›</span></button><div class="tx-month-body"'+(isOpen(m)?'':' hidden')+'><table><tbody>'+items.join('')+'</tbody></table></div></td></tr>').join('');
  tbody.querySelectorAll('.tx-month-toggle').forEach(b=>b.onclick=()=>{const m=b.dataset.month,open=b.getAttribute('aria-expanded')!=='true';txMonthOpen.set(m,open);b.setAttribute('aria-expanded',String(open));b.nextElementSibling.hidden=!open});
  tbody.querySelectorAll('.tx-compact-row').forEach((tr,i)=>{
    const t=rows[i];
    function toggle(){const open=tr.classList.toggle('expanded');tr.setAttribute('aria-expanded',String(open))}
    tr.querySelector('.tx-main').addEventListener('click',toggle);
    tr.addEventListener('keydown',e=>{if(e.target===tr&&(e.key==='Enter'||e.key===' ')){e.preventDefault();toggle()}});
    tr.querySelector('[data-tx-action="edit"]').addEventListener('click',e=>{e.stopPropagation();editTx(t.card,t.id)});
    tr.querySelector('[data-tx-action="delete"]').addEventListener('click',e=>{e.stopPropagation();deleteTx(t.card,t.id)});
  });
}

function showModal(title,body){$('#modalTitle').textContent=title;$('#modalForm').innerHTML=body;$('#modal').classList.remove('hidden')}
function closeModal(){$('#modal').classList.add('hidden')}
function statementMinimumKey(c,month=''){const now=new Date(),day=Number(c.dueDay)||1;let due=month?payoffDueDate(Number(month.slice(0,4)),Number(month.slice(5,7))-1,day):payoffDueDate(now.getFullYear(),now.getMonth(),day);now.setHours(12,0,0,0);if(!month&&due<now)due=payoffDueDate(now.getFullYear(),now.getMonth()+1,day);return c.id+'|'+[due.getFullYear(),String(due.getMonth()+1).padStart(2,'0'),String(due.getDate()).padStart(2,'0')].join('-')}
function saveStatementMinimum(c,f){const key=statementMinimumKey(c,f.get('minimumMonth'));data.minimumAmountOverrides??={};if(f.get('statementMinimum')==='')delete data.minimumAmountOverrides[key];else data.minimumAmountOverrides[key]=Number(f.get('statementMinimum'));if(c.statementMinimum!=null&&!c.statementMinimumCycle){const current=statementMinimumKey(c);if(current!==key&&data.minimumAmountOverrides[current]==null)data.minimumAmountOverrides[current]=c.statementMinimum;}c.statementMinimum=null;c.statementMinimumCycle=true;}
function bindMinimumMonth(c){const form=$('#modalForm'),m=form.elements.minimumMonth,a=form.elements.statementMinimum;const refresh=()=>{const key=statementMinimumKey({...c,dueDay:Number(form.elements.dueDay.value)||1},m.value);a.value=data.minimumAmountOverrides?.[key]??(key===statementMinimumKey(c)&&!c.statementMinimumCycle?c.statementMinimum??'':'')};m.onchange=refresh;form.elements.dueDay.onchange=refresh;form.querySelectorAll('[data-minimum-month]').forEach(b=>b.onclick=()=>{m.value=b.dataset.minimumMonth;refresh();a.focus()});}
function minimumHistory(c){if(!c.id)return '';const rows=Object.entries(data.minimumAmountOverrides||{}).filter(([k,v])=>k.startsWith(c.id+'|')&&v!=null&&Number.isFinite(Number(v))).sort((a,b)=>b[0].localeCompare(a[0]));return '<div style="margin-top:16px"><h3>Minimum payment history</h3>'+(rows.length?'<table style="width:100%"><thead><tr><th>Due date</th><th>Bank minimum</th><th></th></tr></thead><tbody>'+rows.map(([k,v])=>'<tr><td>'+esc(k.split('|')[1])+'</td><td>'+money(Number(v))+'</td><td><button type="button" class="secondary" data-minimum-month="'+esc(k.split('|')[1].slice(0,7))+'">Edit</button></td></tr>').join('')+'</tbody></table>':'<p class="muted">No recorded monthly minimums yet.</p>')+'</div>'}
function cardForm(c={}){return `<div class="form-grid"><div class="form-field"><label>Card name<input name="name" required value="${esc(c.name||'')}"></label></div><div class="form-field"><label>Issuer<input name="issuer" value="${esc(c.issuer||'')}"></label></div><div class="form-field"><label>Starting balance<input name="startingBalance" type="number" min="0" step=".01" value="${c.startingBalance??0}"></label></div><div class="form-field"><label>Credit limit<input name="creditLimit" type="number" min="0" step=".01" required value="${c.creditLimit??''}"></label></div><div class="form-field"><label>APR (%)<input name="apr" type="number" min="0" step=".01" required value="${c.apr??''}"></label></div><div class="form-field"><label>Due day (1-31)<input name="dueDay" type="number" min="1" max="31" value="${c.dueDay??''}"></label></div><div class="form-field"><label>Minimum payment ($)<input name="statementMinimum" type="number" min="0" step=".01" placeholder="Automatic estimate" value="${data.minimumAmountOverrides?.[statementMinimumKey(c)]??(!c.statementMinimumCycle?c.statementMinimum??'':'')}"></label><small class="muted">Enter the bank minimum for the selected due month, or leave blank for an estimate.</small></div><div class="form-field"><label>Minimum payment due month<input name="minimumMonth" type="month" required value="${statementMinimumKey(c).split('|')[1].slice(0,7)}"></label></div><div class="form-field"><label>Statement closing day<input name="closingDay" type="number" min="1" max="31" value="${c.closingDay??''}"></label></div></div>${minimumHistory(c)}<div class="form-actions"><button type="button" class="secondary" onclick="closeModal()">Cancel</button><button class="primary">Save Card</button></div>`}
function addCard(){showModal('Add Credit Card',cardForm());$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);data.cards.push({id:uid('card'),name:f.get('name'),issuer:f.get('issuer'),startingBalance:+f.get('startingBalance')||0,creditLimit:+f.get('creditLimit'),apr:+f.get('apr'),dueDay:+f.get('dueDay')||null,closingDay:+f.get('closingDay')||null,transactions:[]});saveStatementMinimum(data.cards[data.cards.length-1],f);closeModal();render();autoSaveDatabase();setStatus('Card added and saved.',true)}}
function editCard(id){const c=data.cards.find(x=>x.id===id);if(!c)return;showModal('Edit Credit Card',cardForm(c));bindMinimumMonth(c);$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);Object.assign(c,{name:f.get('name'),issuer:f.get('issuer'),startingBalance:+f.get('startingBalance')||0,creditLimit:+f.get('creditLimit'),apr:+f.get('apr'),dueDay:+f.get('dueDay')||null,closingDay:+f.get('closingDay')||null});saveStatementMinimum(c,f);closeModal();render();autoSaveDatabase();setStatus('Card updated and saved.',true)}}
function deleteCard(id){const c=data.cards.find(x=>x.id===id);if(confirm(`Delete ${c?.name||'this card'} and all its transactions?`)){data.cards=data.cards.filter(x=>x.id!==id);render();autoSaveDatabase();setStatus('Card deleted and saved.',true)}}
function txForm(c={},cardId=''){const opts=sortedCards().map(x=>`<option value="${x.id}" ${x.id===cardId?'selected':''}>${esc(x.name)}</option>`).join('');return `<div class="form-grid"><div class="form-field"><label>Card<select name="cardId" required>${opts}</select></label></div><div class="form-field"><label>Date<input name="date" type="date" required value="${c.date||new Date().toISOString().slice(0,10)}"></label></div><div class="form-field"><label>Type<select name="type"><option value="purchase" ${c.type==='purchase'?'selected':''}>Spending</option><option value="payment" ${c.type==='payment'?'selected':''}>Payment</option><option value="interest" ${c.type==='interest'?'selected':''}>Interest charge</option><option value="fee" ${c.type==='fee'?'selected':''}>Late fee / fee</option><option value="credit" ${c.type==='credit'?'selected':''}>Credit / adjustment</option></select></label></div><div class="form-field"><label>Amount<input name="amount" type="number" min="0.01" step=".01" required value="${c.amount??''}"></label></div><div class="form-field" style="grid-column:1/-1"><label>Description<input name="description" value="${esc(c.description||'')}"></label></div></div><div class="form-actions"><button type="button" class="secondary" onclick="closeModal()">Cancel</button><button class="primary">Save Transaction</button></div>`}
function addTx(){if(!data.cards.length)return alert('Add a credit card first.');showModal('Add Transaction',txForm({},sortedCards()[0].id));$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),c=data.cards.find(x=>x.id===f.get('cardId'));c.transactions.push({id:uid('tx'),date:f.get('date'),type:f.get('type'),amount:+f.get('amount'),description:f.get('description')});closeModal();render();autoSaveDatabase();setStatus('Transaction added and saved.',true)}}
function editTx(cardName,id){let c=data.cards.find(x=>x.name===cardName),t=c?.transactions.find(x=>x.id===id);if(!t)return;showModal('Edit Transaction',txForm(t,c.id));$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),nc=data.cards.find(x=>x.id===f.get('cardId'));if(nc.id!==c.id){c.transactions=c.transactions.filter(x=>x.id!==id);nc.transactions.push(t)}Object.assign(t,{date:f.get('date'),type:f.get('type'),amount:+f.get('amount'),description:f.get('description')});closeModal();render();autoSaveDatabase();setStatus('Transaction updated and saved.',true)}}
function deleteTx(cardName,id){const c=data.cards.find(x=>x.name===cardName);if(c&&confirm('Delete this transaction?')){c.transactions=c.transactions.filter(x=>x.id!==id);render();autoSaveDatabase();setStatus('Transaction deleted and saved.',true)}}
function dashboardPlanKey(){return JSON.stringify([localPayoffISO(new Date()),data.cards,data.minimumAmountOverrides,data.minimumCycleOverrides,data.payoffAdjustments,data.payoffCardAdjustments,$('#payoffFrequency')?.value,$('#customPayment')?.value,$('#firstPaymentDate')?.value]);}
function renderDashboardExtras(){
 const host=$('#dashboardExtras');if(!host)return;
 const now=new Date(),today=localPayoffISO(now),month=today.slice(0,7),cards=data.cards||[],cache=window.dashboardPlan,plan=cache?.key===dashboardPlanKey()?cache:null;
 const tx=cards.flatMap(c=>(c.transactions||[]).map(t=>({...t,card:c.name}))).filter(t=>t.date<=today);
 const activity=tx.filter(t=>t.date.startsWith(month)),sum=types=>activity.filter(t=>types.includes(t.type)).reduce((s,t)=>s+Number(t.amount||0),0);
 const paid=sum(['payment']),charges=sum(['purchase','charge','fee']),interest=sum(['interest']),credits=sum(['credit']),net=-activity.reduce((s,t)=>s+txSigned(t),0);
 const dateLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
 const row=(a,b,sub='',cls='')=>'<div class="dash-row"><div><strong>'+esc(a)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div><strong class="'+cls+'">'+esc(b)+'</strong></div>';
 const panel=(title,body)=>'<section class="panel dash-panel"><h3>'+title+'</h3>'+body+'</section>';
 const cycles=cards.filter(c=>balance(c)>.005).map(c=>({c,cycle:payoffCurrentCycle(c)})).filter(x=>x.cycle).sort((a,b)=>a.cycle.due-b.cycle.due);
 const urgent=[],missing=[],high=[],other=[];
 for(const {c,cycle:x} of cycles){const confirmed=data.minimumAmountOverrides?.[x.key]!=null;if(!x.satisfied&&x.due-now<4*86400000)urgent.push(row(c.name,money(x.remaining),'Due '+dateLabel(localPayoffISO(x.due))+' · '+(confirmed?'Bank minimum':'Estimated minimum'),'dash-bad'));if(!confirmed&&!x.satisfied)missing.push(row(c.name,'Not recorded',dateLabel(localPayoffISO(x.due))));}
 for(const c of cards){if(!c.dueDay&&balance(c)>.005)other.push(c.name+': missing due date');if(c.creditLimit>0&&balance(c)>=c.creditLimit*.95)high.push(row(c.name,(100*balance(c)/c.creditLimit).toFixed(1)+'%','Credit utilization'));}
 if(net<-.005)other.push('Recorded debt increased this month by '+money(-net));
 if(plan)for(const w of plan.warnings)other.push(w);
 const alertCount=urgent.length+missing.length+high.length+other.length;
 const alertGroup=(label,items)=>items.length?'<details class="dash-alert-group"><summary><strong>'+label+'</strong><span>'+items.length+'</span></summary>'+items.join('')+'</details>':'';
 const alertBody=(urgent.length?'<div class="dash-urgent"><strong>Upcoming payments</strong>'+urgent.join('')+'</div>':'')+alertGroup('Minimum payments to update',missing)+alertGroup('High credit utilization',high)+alertGroup('Other notices',other.map(x=>'<p>'+esc(x)+'</p>'));
 const openPlan='<button type="button" class="secondary" data-dashboard-payoff>Open payoff calculator</button>';
 const due=cycles.map(({c,cycle:x})=>{
 const dueDate=localPayoffISO(x.due);
 const planned=(plan?.current?.rows||[]).filter(r=>r.card===c.name&&r.date>=today&&r.date<=dueDate).reduce((s,r)=>s+Math.max(0,Number(r.payment)||0),0);
 const remaining=Math.max(0,Math.round((x.remaining-planned)*100)/100);
 if(!x.satisfied&&planned>0&&remaining<.005)return '';
 return row(c.name,x.satisfied?'Covered':money(remaining),dateLabel(dueDate)+' · '+(x.manual?'Manually confirmed':data.minimumAmountOverrides?.[x.key]!=null?'Bank minimum':'Estimated minimum')+(planned>0&&!x.satisfied?' · After planned payments':''),x.satisfied?'dash-good':'');
 }).join('');
 const current=plan?.current;let planBody=current?row('Payment budget',money(current.budget))+row('Recorded payments',money(current.actual),'','dash-good')+row('Budget remaining',money(Math.max(0,current.budget-current.actual)))+current.rows.map(x=>row(x.card,money(x.payment),'Planned · '+dateLabel(x.date))).join(''):'<p class="muted">Open the payoff calculator to refresh the current payment plan. No new simulation runs on the dashboard.</p>';
 const util='<div class="dash-util-grid">'+cards.slice().sort((a,b)=>balance(b)/(b.creditLimit||1)-balance(a)/(a.creditLimit||1)).map(c=>{const lim=Number(c.creditLimit),b=balance(c),pct=lim>0?100*b/lim:0,color=pct>=70?'#bd8589':pct>=30?'#b5a077':'#86ad98';return '<div class="dash-util-card"><div class="dash-util-top"><strong>'+esc(c.name)+'</strong><strong style="color:'+color+'">'+(lim>0?pct.toFixed(1)+'%':'No limit')+'</strong></div>'+(lim>0?'<div class="dash-util-track"><span style="width:'+Math.max(0,Math.min(100,pct))+'%;background:'+color+'"></span></div>':'')+'<div class="dash-util-values"><div><small>Balance</small><strong>'+esc(money(b))+'</strong></div><div><small>Available credit</small><strong>'+esc(lim>0?money(Math.max(0,lim-b)):'—')+'</strong></div></div>'+(lim>0&&b>lim?'<small class="dash-bad">Over limit by '+esc(money(b-lim))+'</small>':'')+'</div>'}).join('')+'</div>';
 const months=[...new Set(tx.map(t=>t.date.slice(0,7)))].sort().slice(-12);let cumulative=0;const points=months.map(m=>{cumulative=-tx.filter(t=>t.date.slice(0,7)<=m).reduce((s,t)=>s+txSigned(t),0);return {m,v:cumulative}});
 const monthLabel=m=>new Date(m+'-01T12:00:00').toLocaleDateString('en-US',{month:'short',year:'numeric'});
 const max=Math.max(1,...points.map(x=>Math.abs(x.v))),total=points.at(-1)?.v||0;
 const history='<div class="dash-feature"><small>Total recorded debt reduction</small><strong class="'+(total>=0?'dash-good':'dash-bad')+'">'+money(total)+'</strong></div>'+(points.length?'<div class="dash-history-chart">'+points.map(x=>'<div class="dash-history-column"><small>'+esc(money(x.v))+'</small><div class="dash-history-track"><span style="height:'+Math.max(2,Math.abs(x.v)/max*100)+'%;background:'+(x.v>=0?'#86ad98':'#bd777b')+'"></span></div><small>'+esc(monthLabel(x.m))+'</small></div>').join('')+'</div>':'<p class="muted">No recorded transactions.</p>')+row('Net reduction this month',money(net),'',net>=0?'dash-good':'dash-bad')+'<small class="muted">Based on recorded transactions, not historical bank balances.</small>';
 const activityMax=Math.max(1,paid,charges,interest,credits);
 const activityBody='<div class="dash-feature"><small>'+esc(monthLabel(month))+' · Net debt reduction</small><strong class="'+(net>=0?'dash-good':'dash-bad')+'">'+money(net)+'</strong></div>'+[['Payments',paid,'#86ad98'],['Purchases and fees',charges,'#929ba8'],['Interest charged',interest,'#bca47f'],['Credits',credits,'#86ad98']].map(([label,value,color])=>'<div class="dash-activity-item">'+row(label,money(value),'',label==='Payments'||label==='Credits'?'dash-good':'')+'<div class="dash-track"><span style="width:'+Math.max(0,value/activityMax*100)+'%;background:'+color+'"></span></div></div>').join('');
 host.innerHTML=(alertCount?panel('Payment &amp; Account Alerts <small class="dash-alert-count">'+alertCount+' notices</small>',alertBody+(urgent.length||other.length?openPlan:'')):'')+'<div class="dash-grid">'+panel('Upcoming minimum payments',due||'<p class="muted">No additional upcoming minimums outside the current plan.</p>')+panel('Current payment plan',planBody+openPlan)+panel('Debt progress',history)+panel('Monthly activity',activityBody)+'</div>'+panel('Credit utilization by card','<details><summary>View '+cards.length+' cards</summary>'+util+'</details>');
 host.querySelectorAll('[data-dashboard-payoff]').forEach(b=>b.onclick=()=>document.querySelector('[data-tab="payoff"]')?.click());
}

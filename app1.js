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
  $('#stats').innerHTML=`<div class="stat stat-limit"><small>Credit limit</small><strong>${money(limits)}</strong></div><div class="stat stat-debt"><small>Total debt</small><strong class="debt-value">${money(total)}</strong></div><div class="stat stat-utilization"><small>Utilization</small><strong>${limits?util.toFixed(1)+'%':'—'}</strong><div class="stat-debt-track"><span style="width:${Math.max(0,Math.min(100,util))}%;background:${util>=70?'#bd8589':util>=30?'#b5a077':'#86ad98'}"></span></div></div><div class="stat stat-available"><small>Total available credit</small><strong class="available-value">${money(cards.reduce((s,c)=>s+Math.max(0,Number(c.creditLimit||0)-balance(c)),0))}</strong></div><div class="stat stat-min"><small>Monthly minimums</small><strong>${money(min)}</strong></div><div class="stat stat-interest"><small>Est. monthly interest</small><strong>${money(interest)}</strong></div>`;

  $('#dashboardCards').innerHTML=cards.length?cards.map(card=>{const b=balance(card),lim=Number(card.creditLimit)||0,pct=lim?Math.min(100,b/lim*100):0;return `<div class="account-card"><h3>${esc(card.name)}</h3><div class="muted">${esc(card.issuer||'')}</div><div class="balance">${money(b)}</div><div class="progress"><span style="width:${pct}%"></span></div><div class="mini"><span>${pct.toFixed(1)}% used</span><span>${Number(card.apr||0).toFixed(2)}% APR</span></div><div class="mini"><span>Min ${money(cardMinimum(card))}</span><span>Due day ${card.dueDay||'—'}</span></div></div>`}).join(''):'<div class="empty">No credit cards yet.</div>';
  $('#cardsTable').innerHTML=cards.length?cards.map(creditCardTile).join(''):'<div class="empty">No cards.</div>';
  renderTransactions(); renderBills(); window.renderPlanner?.(); window.renderPrivateRides?.(); window.renderTax?.(); window.renderPhoneLines?.(); window.renderDaret?.(); if(typeof renderDashboardExtras==='function')renderDashboardExtras(); if(document.querySelector('#payoff.active')) queuePayoffRender();
}
function creditCardTile(c){
 const b=balance(c),limit=Number(c.creditLimit)||0,available=Math.max(0,limit-b),util=limit>0?b/limit*100:null;
 const color=util==null?'neutral':util>=70?'high':util>=30?'medium':'low';
 const due=Number(c.dueDay)>=1&&Number(c.dueDay)<=31?statementMinimumKey(c).split('|').pop():'—';
 const id=esc(JSON.stringify(String(c.id)));
 const metric=(label,value,tone='')=>'<div class="credit-tile-metric"><span>'+label+'</span><strong class="'+tone+'">'+value+'</strong></div>';
 return `<article class="credit-tile" aria-label="${esc(c.name)}">
 <div class="credit-tile-header"><div class="credit-tile-identity"><strong>${esc(c.name)}</strong><div class="credit-tile-meta"><span>${Number(c.apr||0).toFixed(2)}% APR</span><span>Due ${esc(due)}</span><span>Min ${money(cardMinimum(c))}</span></div></div><div class="credit-tile-actions"><button type="button" class="secondary" onclick="editCard(${id})">Edit</button><button type="button" class="danger" onclick="deleteCard(${id})">Delete</button></div></div>
 <div class="credit-tile-metrics">${metric('Balance',money(b),b<=0.005?'low':'')}${metric('Available credit',money(available),available>0?'low':'')}${metric('Utilization',util==null?'—':util.toFixed(1).replace(/\.0$/,'')+'%',color)}</div>
 <div class="credit-tile-track" aria-hidden="true"><span class="${color}" style="width:${Math.max(0,Math.min(100,util||0))}%"></span></div>
 ${b>0.005?'<div class="card-minimum-confirmation" data-card-id="'+esc(c.id)+'"><span class="card-minimum-label"></span><button type="button" class="card-minimum-toggle" data-minimum-toggle="'+esc(c.id)+'"></button></div>':''}
 </article>`;
}
let txSelectedYear='',txPreviousFilters='',txSelectedMonths=null,txSelectedCards=null;
const txMonthOpen=new Map();
function renderTransactions(){
  const tf=$('#txTypeFilter').value;let rows=[];
  const cardGroups=creditCardFilterGroups(),cardOptions=cardGroups.flatMap(g=>g.options);
  filterButton($('#txCardFilter'),cardOptions,txSelectedCards,'All cards','cards');
  monthFilterButton($('#txMonthFilter'),txSelectedMonths,'All months');
  for(const c of data.cards||[]){if(txSelectedCards!==null&&!txSelectedCards.has(String(c.id)))continue;let running=Number(c.startingBalance)||0;for(const t of sortedTx(c)){running+=txSigned(t);if(tf&&t.type!==tf)continue;if(txSelectedMonths!==null&&!txSelectedMonths.includes(t.date.slice(0,7)))continue;rows.push({...t,card:c.name,balanceAfter:Math.max(0,running),utilizationAfter:Number(c.creditLimit)>0?(Math.max(0,running)/Number(c.creditLimit)*100).toFixed(1)+'%':'N/A'});}}
  rows.sort((a,b)=>b.date.localeCompare(a.date));
  const tbody=$('#txTable'),years=[...new Set(rows.map(t=>t.date.slice(0,4)))].sort().reverse(),filterKey=JSON.stringify([txSelectedCards===null?null:[...txSelectedCards].sort(),tf,txSelectedMonths]);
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
function minimumRecords(c){
 const prefix=String(c.id)+'|',records=c.id?Object.entries(data.minimumAmountOverrides||{}).filter(([k,v])=>k.startsWith(prefix)&&/^\d{4}-\d{2}-\d{2}$/.test(k.slice(prefix.length))&&v!=null&&Number.isFinite(Number(v))).map(([k,v])=>({date:k.slice(prefix.length),month:k.slice(prefix.length,prefix.length+7),amount:Number(v)})):[];
 if(c.id&&c.statementMinimum!=null&&!c.statementMinimumCycle){const date=statementMinimumKey(c).split('|')[1];if(!records.some(r=>r.date===date))records.push({date,month:date.slice(0,7),amount:Number(c.statementMinimum)})}
 return records.sort((a,b)=>a.month.localeCompare(b.month)||a.date.localeCompare(b.date));
}
function minimumDraft(c){
 const initial=minimumRecords(c),rows=initial.map(r=>({...r}));
 return {initial,rows};
}
function nextMinimumMonth(rows,month){
 let result=month;
 while(rows.some(r=>r.month===result)){const [y,m]=result.split('-').map(Number);result=String(y+(m===12?1:0)).padStart(4,'0')+'-'+String(m===12?1:m+1).padStart(2,'0')}
 return result;
}
function stageMinimum(draft,month,raw,editing=null){
 if(!/^\d{4}-\d{2}$/.test(month)||Number(month.slice(5))<1||Number(month.slice(5))>12||Number(month.slice(0,4))<1)throw Error('Choose a valid due month.');
 const value=Number(raw);
 if(String(raw).trim()===''||!Number.isFinite(value)||value<0||Math.abs(value*100-Math.round(value*100))>0.00001)throw Error('Enter a valid minimum payment amount.');
 if((!editing||editing.month!==month)&&draft.rows.some(r=>r.month===month&&r!==editing))throw Error('A minimum for this month already exists. Use Edit to change it.');
 const record={date:editing?.month===month?editing.date:null,month,amount:Math.round(value*100)/100};
 if(editing){const index=draft.rows.indexOf(editing);if(index<0)throw Error('This record no longer exists.');draft.rows[index]=record}else draft.rows.push(record);
 return record;
}
function saveStatementMinimum(c,draft){
 const prefix=String(c.id)+'|',overrides={...(data.minimumAmountOverrides||{})};
 const current=new Map(draft.rows.map(r=>[prefix+(r.date||statementMinimumKey(c,r.month).split('|')[1]),r.amount]));
 const original=new Map(draft.initial.map(r=>[prefix+r.date,r.amount]));
 for(const key of original.keys())if(!current.has(key))delete overrides[key];
 for(const [key,amount] of current)if(!original.has(key)||original.get(key)!==amount||(!Object.hasOwn(overrides,key)&&c.statementMinimum!=null&&!c.statementMinimumCycle))overrides[key]=amount;
 data.minimumAmountOverrides=overrides;c.statementMinimum=null;c.statementMinimumCycle=true;
}
function minimumHistory(c){
 return '<section class="minimum-editor" aria-label="Minimum payment history"><div class="minimum-editor-title">Minimum payments</div><div data-minimum-list></div><div class="minimum-add-row"><input aria-label="Minimum payment due month" name="minimumMonth" type="month" value="'+esc(nextMinimumMonth(minimumRecords(c),statementMinimumKey(c).split('|')[1].slice(0,7)))+'"><div class="minimum-money"><span aria-hidden="true">$</span><input aria-label="Minimum payment amount" name="statementMinimum" type="number" min="0" step=".01" inputmode="decimal" placeholder="0.00"></div><button type="button" class="primary" data-minimum-add>Add</button><button type="button" class="secondary" data-minimum-cancel hidden>Cancel edit</button></div><p class="minimum-error" data-minimum-error role="status" hidden></p><small class="muted popup-editor-note">Unrecorded months use automatic estimates.</small></section>';
}
function bindMinimumMonth(c){
 const form=$('#modalForm'),draft=minimumDraft(c),month=form.elements.minimumMonth,amount=form.elements.statementMinimum,host=form.querySelector('[data-minimum-list]'),add=form.querySelector('[data-minimum-add]'),cancel=form.querySelector('[data-minimum-cancel]'),error=form.querySelector('[data-minimum-error]');
 let editing=null;
 const showError=message=>{error.hidden=!message;error.textContent=message||''};
 const draw=()=>{
  draft.rows.sort((a,b)=>a.month.localeCompare(b.month)||String(a.date||'').localeCompare(String(b.date||'')));
  host.innerHTML=draft.rows.map((r,i)=>'<div class="minimum-record"><span>'+esc(billMonthLabel(r.month))+(r.date&&draft.rows.filter(x=>x.month===r.month).length>1?'<small>'+esc(r.date)+'</small>':'')+'</span><strong>'+money(r.amount)+'</strong><button type="button" class="secondary" data-minimum-edit="'+i+'">Edit</button><button type="button" class="danger" data-minimum-delete="'+i+'">Delete</button></div>').join('');
  host.querySelectorAll('[data-minimum-edit]').forEach(b=>b.onclick=()=>{editing=draft.rows[+b.dataset.minimumEdit];month.value=editing.month;amount.value=editing.amount.toFixed(2);add.textContent='Update';cancel.hidden=false;showError('');amount.focus()});
  host.querySelectorAll('[data-minimum-delete]').forEach(b=>b.onclick=()=>{const record=draft.rows[+b.dataset.minimumDelete];draft.rows.splice(draft.rows.indexOf(record),1);if(editing===record)reset();draw()});
 };
 function reset(from=statementMinimumKey({...c,dueDay:Number(form.elements.dueDay.value)||1}).split('|')[1].slice(0,7)){editing=null;month.value=nextMinimumMonth(draft.rows,from);amount.value='';add.textContent='Add';cancel.hidden=true;showError('')}
 function stage(){
  try{const r=stageMinimum(draft,month.value,amount.value,editing);reset(r.month);draw();return true}catch(e){showError(e.message);return false}
 }
 add.onclick=stage;cancel.onclick=()=>reset();form.elements.dueDay.onchange=()=>{if(!editing&&!amount.value)reset()};
 month.oninput=amount.oninput=()=>showError('');
 draw();
 return {draft,finish(){return editing||amount.value.trim()!==''?stage():true}};
}
function popupMoneyField(label,name,value,extra=''){return '<label class="popup-money-field">'+esc(label)+'<span class="popup-money"><span aria-hidden="true">$</span><input name="'+esc(name)+'" type="number" value="'+esc(value)+'" inputmode="decimal" placeholder="0.00" '+extra+'></span></label>'}
function cardForm(c={}){return `<div class="popup-amount-hero">${popupMoneyField('Starting balance','startingBalance',c.startingBalance??0,'min="0" step=".01"')}</div><div class="popup-editor-body"><div class="popup-editor-grid"><label>Card name<input name="name" required value="${esc(c.name||'')}"></label><label>Issuer<input name="issuer" value="${esc(c.issuer||'')}"></label><label>Credit limit<input name="creditLimit" type="number" min="0" step=".01" required value="${esc(c.creditLimit??'')}"></label><label>APR (%)<input name="apr" type="number" min="0" step=".01" required value="${esc(c.apr??'')}"></label><label>Due day (1-31)<input name="dueDay" type="number" min="1" max="31" value="${esc(c.dueDay??'')}"></label><label>Statement closing day<input name="closingDay" type="number" min="1" max="31" value="${esc(c.closingDay??'')}"></label></div>${minimumHistory(c)}</div><div class="form-actions popup-editor-footer"><button type="button" class="secondary" onclick="closeModal()">Cancel</button><button class="primary" type="submit">Save card</button></div>`}
function addCard(){showModal('Add Credit Card',cardForm());const minimum=bindMinimumMonth({});$('#modalForm').onsubmit=e=>{e.preventDefault();if(!minimum.finish())return;const f=new FormData(e.target);data.cards.push({id:uid('card'),name:f.get('name'),issuer:f.get('issuer'),startingBalance:+f.get('startingBalance')||0,creditLimit:+f.get('creditLimit'),apr:+f.get('apr'),dueDay:+f.get('dueDay')||null,closingDay:+f.get('closingDay')||null,transactions:[]});saveStatementMinimum(data.cards[data.cards.length-1],minimum.draft);closeModal();render();autoSaveDatabase();setStatus('Card added and saved.',true)}}
function editCard(id){const c=data.cards.find(x=>x.id===id);if(!c)return;showModal('Edit Credit Card',cardForm(c));const minimum=bindMinimumMonth(c);$('#modalForm').onsubmit=e=>{e.preventDefault();if(!minimum.finish())return;const f=new FormData(e.target);Object.assign(c,{name:f.get('name'),issuer:f.get('issuer'),startingBalance:+f.get('startingBalance')||0,creditLimit:+f.get('creditLimit'),apr:+f.get('apr'),dueDay:+f.get('dueDay')||null,closingDay:+f.get('closingDay')||null});saveStatementMinimum(c,minimum.draft);closeModal();render();autoSaveDatabase();setStatus('Card updated and saved.',true)}}
function deleteCard(id){const c=data.cards.find(x=>x.id===id);if(confirm(`Delete ${c?.name||'this card'} and all its transactions?`)){data.cards=data.cards.filter(x=>x.id!==id);render();autoSaveDatabase();setStatus('Card deleted and saved.',true)}}
function txForm(c={},cardId=''){const opts=sortedCards().map(x=>`<option value="${x.id}" ${x.id===cardId?'selected':''}>${esc(x.name)}</option>`).join('');return `<div class="popup-amount-hero">${popupMoneyField('Amount','amount',c.amount??'','min="0.01" step=".01" required')}</div><div class="popup-editor-body"><div class="popup-editor-grid"><div class="form-field"><label>Card<select name="cardId" required>${opts}</select></label></div><div class="form-field"><label>Date<input name="date" type="date" required max="${billISO(new Date())}" value="${c.date||billISO(new Date())}"></label></div><div class="form-field"><label>Type<select name="type"><option value="purchase" ${c.type==='purchase'?'selected':''}>Spending</option><option value="payment" ${c.type==='payment'?'selected':''}>Payment</option><option value="interest" ${c.type==='interest'?'selected':''}>Interest charge</option><option value="fee" ${c.type==='fee'?'selected':''}>Late fee / fee</option><option value="credit" ${c.type==='credit'?'selected':''}>Credit / adjustment</option></select></label></div><div class="form-field" style="grid-column:1/-1"><label>Description<input name="description" value="${esc(c.description||'')}"></label></div></div></div><div class="form-actions popup-editor-footer"><button type="button" class="secondary" onclick="closeModal()">Cancel</button><button class="primary">Save Transaction</button></div>`}
function addTx(){if(!data.cards.length)return alert('Add a credit card first.');showModal('Add Transaction',txForm({},sortedCards()[0].id));$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),c=data.cards.find(x=>x.id===f.get('cardId'));c.transactions.push({id:uid('tx'),date:f.get('date'),type:f.get('type'),amount:+f.get('amount'),description:f.get('description')});closeModal();render();autoSaveDatabase();setStatus('Transaction added and saved.',true)}}
function editTx(cardName,id){let c=data.cards.find(x=>x.name===cardName),t=c?.transactions.find(x=>x.id===id);if(!t)return;showModal('Edit Transaction',txForm(t,c.id));$('#modalForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),nc=data.cards.find(x=>x.id===f.get('cardId'));if(nc.id!==c.id){c.transactions=c.transactions.filter(x=>x.id!==id);nc.transactions.push(t)}Object.assign(t,{date:f.get('date'),type:f.get('type'),amount:+f.get('amount'),description:f.get('description')});closeModal();render();autoSaveDatabase();setStatus('Transaction updated and saved.',true)}}
function deleteTx(cardName,id){const c=data.cards.find(x=>x.name===cardName);if(c&&confirm('Delete this transaction?')){c.transactions=c.transactions.filter(x=>x.id!==id);render();autoSaveDatabase();setStatus('Transaction deleted and saved.',true)}}
function dashboardPlanKey(){return JSON.stringify([localPayoffISO(new Date()),data.cards,data.minimumAmountOverrides,data.minimumCycleOverrides,data.payoffAdjustments,data.payoffCardAdjustments,$('#payoffFrequency')?.value,$('#customPayment')?.value,$('#firstPaymentDate')?.value]);}
// The dashboard only shows imminent payment warnings. Non-urgent minimum
// reminders and missing due dates live with the credit cards.
function dashboardCreditNotices(cards,now=new Date(),plan=null){
 const cutoff=new Date(now);cutoff.setHours(12,0,0,0);cutoff.setDate(cutoff.getDate()+3);
 const urgent=[],missing=[],dueDates=[];
 for(const c of cards){
  if(balance(c)<=.005)continue;
  const day=Number(c.dueDay);
  const x=Number.isInteger(day)&&day>=1&&day<=31?payoffCurrentCycle(c,now):null;
  if(!x){dueDates.push(c.name);continue}
  const confirmed=data.minimumAmountOverrides?.[x.key]!=null;
  if(!x.satisfied&&x.remaining>.005&&x.due<=cutoff)urgent.push({name:c.name,date:localPayoffISO(x.due),amount:x.remaining,confirmed});
  if(!confirmed&&!x.satisfied)missing.push({name:c.name,date:localPayoffISO(x.due)});
 }
 const projected=(plan?.warnings||[]).filter(w=>{const match=w.match(/(\d{4}-\d{2}-\d{2})$/);return match&&match[1]<=localPayoffISO(cutoff)});
 return {urgent:urgent.sort((a,b)=>a.date.localeCompare(b.date)),missing:missing.sort((a,b)=>a.date.localeCompare(b.date)),dueDates,projected};
}
function renderDashboardExtras(){
 const host=$('#dashboardExtras'),creditHost=$('#creditMinimumNotices');if(!host)return;
 const cache=window.dashboardPlan,plan=cache?.key===dashboardPlanKey()?cache:null;
 const {urgent,missing,dueDates,projected}=dashboardCreditNotices(data.cards||[],new Date(),plan);
 const dateLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
 const collapsed=host.querySelector('details')?.open!==true;
 const urgentRows=urgent.map(x=>'<div class="dash-row"><div><strong>'+esc(x.name)+'</strong><small>Due '+esc(dateLabel(x.date))+' · '+(x.confirmed?'Bank minimum':'Estimated minimum')+'</small></div><strong class="dash-bad">'+money(x.amount)+'</strong></div>').join('');
 const projectedRows=projected.map(w=>'<p>'+esc(w)+'</p>').join('');
 host.innerHTML=urgent.length||projected.length?'<details class="panel dash-panel dash-alert-panel"'+(collapsed?'':' open')+'><summary><strong>Urgent payment alerts</strong></summary><div class="dash-alert-body">'+urgentRows+projectedRows+'<button type="button" class="secondary" data-dashboard-payoff>Open payoff calculator</button></div></details>':'';
 host.querySelectorAll('[data-dashboard-payoff]').forEach(b=>b.onclick=()=>document.querySelector('[data-tab="payoff"]')?.click());
 if(creditHost){
  const wasClosed=creditHost.querySelector('details')?.open!==true;
  creditHost.innerHTML=missing.length||dueDates.length?'<details class="credit-minimum-notices"'+(wasClosed?'':' open')+'><summary>Minimum payments to update</summary>'+missing.map(x=>'<div class="credit-notice-row"><strong>'+esc(x.name)+'</strong><span>Due '+esc(dateLabel(x.date))+' · Not recorded</span></div>').join('')+dueDates.map(name=>'<div class="credit-notice-row"><strong>'+esc(name)+'</strong><span>Missing due date</span></div>').join('')+'</details>':'';
 }
}

function billISO(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function billDates(b,from,to){let a=new Date(b.start+'T12:00:00'),d=new Date(a),out=[];for(let i=0;i<100000&&billISO(d)<=to;i++){let s=billISO(d);if(s>=from&&!b.deletedOccurrences?.[s])out.push(s);if(b.frequency==='once')break;if(b.frequency==='weekly'||b.frequency==='daily')d.setDate(d.getDate()+(b.frequency==='daily'?1:7));else{d=new Date(a.getFullYear(),a.getMonth()+(i+1)*(b.frequency==='yearly'?12:1),1,12);d.setDate(Math.min(a.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}}return out}
// An occurrence keeps its original recurrence date as a stable record key.
// Its displayed/payment date can move independently, including across months.
function billDateValid(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&billISO(new Date(d+'T12:00:00'))===d}
function billDayDiff(a,z){return Math.round((Date.parse(z+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)}
function billShiftDays(d,n){const t=new Date(d+'T12:00:00');t.setDate(t.getDate()+n);return billISO(t)}
function billNthDate(start,frequency,n){const a=new Date(start+'T12:00:00');if(frequency==='daily'||frequency==='weekly')return billShiftDays(start,n*(frequency==='weekly'?7:1));if(frequency==='once')return start;const d=new Date(a.getFullYear(),a.getMonth()+n*(frequency==='yearly'?12:1),1,12);d.setDate(Math.min(a.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return billISO(d)}
function billOccurrenceIndex(b,d){if(!billDateValid(d)||!billDateValid(b.start)||d<b.start)return -1;const f=b.frequency;let n;if(f==='once')n=0;else if(f==='daily'||f==='weekly')n=billDayDiff(b.start,d)/(f==='weekly'?7:1);else n=((+d.slice(0,4)-+b.start.slice(0,4))*12+(+d.slice(5,7)-+b.start.slice(5,7)))/(f==='yearly'?12:1);return Number.isInteger(n)&&n>=0&&billNthDate(b.start,f,n)===d?n:-1}
function billKey(x){return x.occurrenceDate||x.date}
function billIsExtra(b,key){return b.extraPayments?.[key]===true}
function billExtraAllowed(b){return !!b&&['daily','weekly','monthly','yearly'].includes(b.frequency)&&b.category!=='debt'&&!isPhoneAccountBill(b)&&!Object.keys(b.phoneMonths||{}).length}
function billExtraKeyValid(b,key){return billIsExtra(b,key)&&/^\d{4}-\d{2}-\d{2}~extra-[1-9]\d*$/.test(key)&&billDateValid(key.slice(0,10))&&b.historyOnly?.[key]===true&&billDateValid(b.paidDates?.[key])&&billDateValid(b.cashPaidDates?.[key])}

function billScheduledDate(b,key){
 const explicit=b.paymentDates?.[key],storedPaid=b.paidDates?.[key];
 // A paid occurrence must keep its saved payment date. Older builds
 // also wrote generated identity-date overrides while editing schedules;
 // those must not mask a different, explicitly recorded paid date.
 if(b.paid?.[key]&&billDateValid(storedPaid)&&(!billDateValid(explicit)||explicit===key))return storedPaid;
 if(billDateValid(explicit))return explicit;
 if(b.paid?.[key])return key;
 const n=billOccurrenceIndex(b,key);if(n<0)return key;
 const anchor=Object.keys(b.recurringDates||{}).filter(d=>d<=key&&billDateValid(b.recurringDates[d])&&billOccurrenceIndex(b,d)>=0).sort().pop();
 return anchor?billNthDate(b.recurringDates[anchor],b.frequency,n-billOccurrenceIndex(b,anchor)):key;
}
function billDefaultRate(b){return {amount:Number(b.amount)||0,fullAmount:Number(b.fullAmount??b.amount)||0,shared:!!b.shared}}
function billCurrentRate(b){const last=Object.keys(b.recurringRates||{}).sort().pop();return last?b.recurringRates[last]:billDefaultRate(b)}
function billPaymentComment(b,key){return typeof b.paymentComments?.[key]==='string'?b.paymentComments[key]:''}
function billCashDate(b,key){return b.cashPaidDates?.[key]||b.paidDates?.[key]||key}
function billCashAmount(b,key){const recorded=b.cashPaidAmounts?.[key];return recorded!=null&&Number.isFinite(Number(recorded))?Math.max(0,Number(recorded)):billFullAmount(b,key)}
// Freeze only actual paid cash movements, never estimates. Carry these
// independent snapshots across edits of the schedule or default amount.
function billFreezeCashHistory(target,source=target){
 target.cashPaidAmounts={...(target.cashPaidAmounts||{})};target.cashPaidDates={...(target.cashPaidDates||{})};target.cashPaidSources={...(target.cashPaidSources||{})};
 for(const key of Object.keys(source.paid||{}).filter(k=>source.paid[k])){
  if(!target.cashPaidSources[key]&&(!billDateValid(source.cashPaidDates?.[key])||source.cashPaidAmounts?.[key]==null))target.cashPaidSources[key]='inferred';
  target.cashPaidAmounts[key]=billCashAmount(source,key);
  target.cashPaidDates[key]=billCashDate(source,key);
 }
}
function billCashSignature(b,except){return JSON.stringify(Object.keys(b.paid||{}).filter(k=>b.paid[k]&&k!==except).sort().map(k=>[k,billCashDate(b,k),Math.round(billCashAmount(b,k)*100)]))}

function billRateAt(b,key){
 const history=b.recurringRates||{},anchor=Object.keys(history).filter(d=>d<=key).sort().pop();
 return anchor?history[anchor]:b.recurringRateBase||billDefaultRate(b);
}
// Installment balances are anchored to the lender's current balance, not to
// the original loan amount. Prior recorded payments are already included.
function billPlanPaidValue(b,key){return Math.max(0,Math.round(Number(b.cashPaidAmounts?.[key]??b.actual?.[key]??billRateAt(b,key).amount)*100)||0)}
function billPlanPaidTotal(b){return Object.keys(b.paid||{}).filter(k=>b.paid[k]).reduce((s,k)=>s+billPlanPaidValue(b,k),0)}
function billPlanState(b,now=billISO(new Date())){
 const p=b.installment,anchor=p.asOf,mode=p.interestType,apr=mode==='apr'?Number(p.apr)/100:0;
 let principal=Math.round(Number(p.balance)*100),interest=0,last=anchor;
 const events=Object.keys(b.paid||{}).filter(k=>b.paid[k]).map(k=>({date:billCashDate(b,k),amount:billPlanPaidValue(b,k)})).filter(e=>billDateValid(e.date)&&e.date<=now).sort((a,b)=>a.date.localeCompare(b.date));
 const prior=events.filter(e=>e.date<=anchor).reduce((s,e)=>s+e.amount,0);
 principal=Math.max(0,principal+Number(p.paidAtAnchor||0)-prior);
 const accrue=until=>{if(until>last){interest+=principal*apr*billDayDiff(last,until)/365;last=until}};
 const pay=amount=>{const applied=Math.min(amount,Math.max(0,Math.round(principal+interest))),toInterest=Math.min(applied,Math.round(interest));interest=Math.max(0,interest-toInterest);principal=Math.max(0,principal-(applied-toInterest));if(principal+interest<.5){principal=0;interest=0}};
 for(const e of events){if(e.date>anchor){accrue(e.date);pay(e.amount)}}
 accrue(now);
 return {accrue,pay,balance:()=>Math.max(0,Math.round(principal+interest))};
}
function billPlanBalance(b,now=billISO(new Date())){return b.installment?billPlanState(b,now).balance()/100:0}
function billPlanProjection(b,to,now=billISO(new Date())){
 const state=billPlanState(b,now),amounts=new Map();if(!state.balance())return amounts;
 // Include rescheduled occurrences without generating past a bounded horizon.
 const earliestShift=Math.min(0,...Object.entries(b.recurringDates||{}).filter(([k,d])=>billDateValid(k)&&billDateValid(d)).map(([k,d])=>billDayDiff(k,d)));
 const end=billShiftDays(to,-earliestShift+(earliestShift<0&&['monthly','yearly'].includes(b.frequency)?32:0));
 const keys=new Set([...billDates(b,b.start,end),...Object.keys(b.paymentDates||{}).filter(k=>billOccurrenceIndex(b,k)>=0)]);
 const ordered=[...keys].filter(k=>!b.paid?.[k]&&!b.deletedOccurrences?.[k]).map(key=>({key,date:billScheduledDate(b,key)})).filter(x=>x.date<=to).sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
 for(const {key,date} of ordered){
  if(!state.balance())break;
  state.accrue(date>now?date:now);
  const scheduled=Math.max(0,Math.round(Number(b.actual?.[key]??billRateAt(b,key).amount)*100)||0);
  const amount=Math.min(state.balance(),scheduled);amounts.set(key,amount/100);state.pay(amount);
 }
 return amounts;
}
function billPlanConfiguration(b,balance,interestType,apr,now=billISO(new Date())){
 if(!Number.isFinite(balance)||balance<0||!['none','included','apr'].includes(interestType)||!Number.isFinite(apr)||apr<0||apr>100)throw Error('Enter a valid remaining balance and interest rate (0–100%).');
 return {balance:Math.round(balance*100)/100,asOf:now,paidAtAnchor:billPlanPaidTotal(b),interestType,apr:interestType==='apr'?apr:0};
}
function billAmount(b,key){if(b.installment&&!b.paid?.[key])return billPlanProjection(b,[key,billScheduledDate(b,key)].sort().pop()).get(key)??0;return Number(b.actual?.[key]??billRateAt(b,key).amount)||0}
function billFullAmount(b,key){const own=billAmount(b,key),rate=billRateAt(b,key);if(b.installment&&!b.paid?.[key])return own;return Math.max(own,Number(b.fullActual?.[key]??(rate.shared?rate.fullAmount:own))||0)}
// A net-credit statement can still require cash to settle an earlier carrier balance.
function billCarrierCashTarget(b,key,full=billFullAmount(b,key),m=b.phoneMonths?.[key]){
 return m?.total<0&&m.detail&&full===0?Math.max(0,m.detail.statementTotal):full;
}
function billIsShared(b,key){return key?billFullAmount(b,key)>billAmount(b,key)+.005||!!b.reimbursements?.[key]?.length||!!billRateAt(b,key).shared&&b.fullActual?.[key]==null:!!b.shared}
function billFreezeRecordedAmounts(b,except){
 b.actual??={};b.fullActual??={};
 const records=new Set([...Object.keys(b.actual),...Object.keys(b.fullActual),...Object.keys(b.paid||{}).filter(k=>b.paid[k]),...Object.keys(b.reimbursements||{}).filter(k=>b.reimbursements[k]?.length)]);
 for(const key of records){if(key===except)continue;const own=billAmount(b,key),full=billFullAmount(b,key);if(b.actual[key]==null)b.actual[key]=own;if(b.fullActual[key]==null)b.fullActual[key]=full}
}
function billSetRecurringRate(b,key,amount,full,shared,except,replaceFuture=false){
 billFreezeRecordedAmounts(b,except);
 if(replaceFuture){
  // Replace one-off amount overrides only on subsequent active unpaid occurrences.
  // Shared entries with received reimbursements retain their agreed split.
  for(const k of new Set([...Object.keys(b.actual||{}),...Object.keys(b.fullActual||{})])){
   if(k>=key&&!b.paid?.[k]&&!b.reimbursements?.[k]?.length&&billOccurrenceIndex(b,k)>=0){delete b.actual[k];delete b.fullActual[k]}
  }
 }b.recurringRateBase??=billDefaultRate(b);b.recurringRates??={};
 for(const k of Object.keys(b.recurringRates))if(k>=key)delete b.recurringRates[k];
 b.recurringRates[key]={amount,fullAmount:shared?full:amount,shared:!!shared};
}
function billSetRecurringDate(b,key,paymentDate){
 if(billOccurrenceIndex(b,key)<0)throw Error('This payment no longer belongs to the recurring schedule. Change only this payment.');
 b.recurringDates??={};
 for(const k of Object.keys(b.recurringDates))if(k>=key)delete b.recurringDates[k];
 // An explicit schedule shift supersedes old one-off due dates for subsequent
 // unpaid occurrences on this recurrence. Never remove paid or retired keys.
 for(const k of Object.keys(b.paymentDates||{}))if(k>=key&&!b.paid?.[k]&&billOccurrenceIndex(b,k)>=0)delete b.paymentDates[k];
 b.recurringDates[key]=paymentDate;
}
// Offer explicit correction of historical manual entries without changing amounts, schedules, or paid status.
// Bulk correction cannot distinguish known bank dates from old estimated dates.
function billPaymentDateCorrections(){return []}
function billUseSavedPaymentDates(){return 0}
function billHasHistory(b){return Object.values(b.paid||{}).some(Boolean)||Object.values(b.reimbursements||{}).some(r=>r?.length)}
function billValidateDefinitionEdit(old,next){
 if(!old)return;
 if(Object.values(old.deletedOccurrences||{}).some(Boolean)&&(old.start!==next.start||old.frequency!==next.frequency))throw Error('This bill has deleted occurrences. Keep the original recurrence frequency and date so deleted entries do not reappear.');
 if(!billHasHistory(old))return;
 if(old.start!==next.start||old.frequency!==next.frequency)throw Error('Existing payment history is protected. You can change the next unpaid due date, but changing the original recurrence identity or frequency is blocked.');
 if(old.category!==next.category)throw Error('Changing this category would reclassify historical payments. Category is protected for bills with payment history.');
}
function billSetPaid(b,key,paid,cashDate){
 if(b.deletedOccurrences?.[key])throw Error('This occurrence was deleted. Refresh the bill list.');
 b.paid??={};
 if(b.phoneMonths?.[key])b.phoneMonths[key].unlocked=false;
 if(!paid&&billIsExtra(b,key)){
  if(b.reimbursements?.[key]?.length)throw Error('Remove linked reimbursements before removing this extra payment.');
  for(const field of ['paid','actual','fullActual','paymentDates','paidDates','cashPaidDates','cashPaidAmounts','cashPaidSources','paymentComments','historyOnly','extraPayments','reimbursements'])if(b[field])delete b[field][key];
  return;
 }
 if(!paid){if(b.historyOnly?.[key]){if(b.reimbursements?.[key]?.length)throw Error('Remove linked reimbursements before undoing this historical payment.');delete b.historyOnly[key];if(b.paymentDates)delete b.paymentDates[key];if(b.actual)delete b.actual[key];if(b.fullActual)delete b.fullActual[key];if(b.paidDates)delete b.paidDates[key];}const scheduled=billScheduledDate(b,key);if(b.paid[key]&&scheduled!==key){b.paymentDates??={};b.paymentDates[key]=scheduled}delete b.paid[key];if(b.paidDates)delete b.paidDates[key];if(b.cashPaidDates)delete b.cashPaidDates[key];if(b.cashPaidAmounts)delete b.cashPaidAmounts[key];if(b.cashPaidSources)delete b.cashPaidSources[key];if(b.paymentComments)delete b.paymentComments[key];return}
 if(b.paid[key])return;
 const paymentDate=billScheduledDate(b,key),own=b.installment&&b.actual?.[key]!=null?Number(b.actual[key]):billAmount(b,key),full=b.installment?own:billFullAmount(b,key);
 // Manual confirmation uses the date set on the bill, not the day the status was entered. Preserve explicit transaction dates.
 const explicit=cashDate!=null;if(cashDate==null)cashDate=paymentDate;
 if(!billDateValid(cashDate))throw Error('Enter a valid actual payment date.');
 if(cashDate>billISO(new Date()))throw Error('A payment cannot be marked paid before its actual payment date.');
 b.actual??={};b.actual[key]=own;if(billIsShared(b,key)||b.fullActual?.[key]!=null){b.fullActual??={};b.fullActual[key]=full}
 b.paymentDates??={};if(paymentDate!==key)b.paymentDates[key]=paymentDate;
 b.paid[key]=true;b.paidDates??={};b.paidDates[key]=paymentDate;b.cashPaidDates??={};b.cashPaidDates[key]=cashDate;b.cashPaidAmounts??={};b.cashPaidAmounts[key]=billCarrierCashTarget(b,key,full);b.cashPaidSources??={};b.cashPaidSources[key]=explicit?'explicit':'manual';
}
function saveBillOccurrence(b,key,values){
 const original=b;b=JSON.parse(JSON.stringify(original));
 if(b.deletedOccurrences?.[key])throw Error('This occurrence was deleted. Refresh the bill list.');
 const roundMoney=n=>Math.round(Number(n)*100)/100;
 if(!Number.isFinite(Number(values.amount))||!Number.isFinite(Number(values.full))||!billDateValid(values.paymentDate))throw Error('Enter a valid payment date and amount.');
 const amount=roundMoney(values.amount),full=roundMoney(values.full),shared=billIsShared(b,key);
 const phoneLinked=!!b.phoneMonths?.[key];
 const cashTarget=billCarrierCashTarget(b,key,full);
 if(values.carrierCashAmount!=null&&(!phoneLinked||!Number.isFinite(Number(values.carrierCashAmount))||roundMoney(values.carrierCashAmount)!==cashTarget))throw Error('The carrier payment must match the statement amount.');
 if(phoneLinked&&(Math.round(amount*100)!==Math.round(billAmount(b,key)*100)||Math.round(full*100)!==Math.round(billFullAmount(b,key)*100)||values.paymentDate!==billScheduledDate(b,key)||values.futureAmount||values.futureDate))throw Error('Correct linked phone bill responsibilities in Phone Lines.');
 if(amount<0||full<amount||!phoneLinked&&full-amount+.005<billReimbursementTotal(b,key))throw Error('Full amount must cover your share and reimbursements already received.');
 const recurring=b.frequency!=='once';
 if(recurring&&values.futureDate&&billOccurrenceIndex(b,key)<0)throw Error('This payment no longer belongs to the recurring schedule. Change only this payment.');
 if(b.installment&&values.futureAmount){
  if(amount<=0)throw Error('Future installment payments must be greater than zero.');
  if(b.installment.interestType==='apr'){const days=b.frequency==='daily'?1:b.frequency==='weekly'?7:b.frequency==='yearly'?366:31;if(amount<=billPlanBalance(b)*b.installment.apr/100*days/365)throw Error('Future installment amount must exceed estimated interest.');}
 }
 const oldDate=billScheduledDate(b,key),oldFull=billFullAmount(b,key),wasPaid=!!b.paid?.[key];
 billFreezeCashHistory(b,original);
 // A date adjustment never changes the original history keys or cash payment date.
 if(recurring&&values.futureDate)billSetRecurringDate(b,key,values.paymentDate);
 if(values.paymentDate!==oldDate||values.futureDate){b.paymentDates??={};b.paymentDates[key]=values.paymentDate;if(b.paid?.[key]){b.paidDates??={};if(!b.cashPaidDates?.[key]){b.cashPaidDates??={};b.cashPaidDates[key]=b.paidDates[key]||key}b.paidDates[key]=values.paymentDate}}
 if(recurring&&values.futureAmount){if(billOccurrenceIndex(b,key)<0)throw Error('This payment no longer belongs to the recurring schedule. Edit this amount only.');billSetRecurringRate(b,key,amount,full,shared,key,true);}
 b.actual??={};b.actual[key]=amount;
 if(shared||b.fullActual?.[key]!=null){b.fullActual??={};b.fullActual[key]=full}
 if(wasPaid&&Math.round(oldFull*100)!==Math.round(full*100))b.cashPaidAmounts[key]=full;
 if(values.markPaid)billSetPaid(b,key,true,values.cashDate);
 // Comments belong to the individual paid occurrence, never to future bills.
 if(b.paid?.[key]&&values.comment!==undefined){
  const comment=String(values.comment??'').trim();
  if(comment.length>500)throw Error('Payment comments are limited to 500 characters.');
  if(comment){b.paymentComments??={};b.paymentComments[key]=comment}
  else if(b.paymentComments)delete b.paymentComments[key];
 }

 // A plan edit may not debit a single cent from unrelated paid history.
 // Saving a paid occurrence with the visible actual date explicitly confirms
 // both values, even when they are unchanged. Never confirm other occurrences.
 const confirmsPayment=wasPaid&&values.actualPaymentDate!=null;
 if(confirmsPayment){
  if(!billDateValid(values.actualPaymentDate)||values.actualPaymentDate>billISO(new Date()))throw Error('Enter a valid actual payment date on or before today.');
  b.cashPaidDates[key]=values.actualPaymentDate;b.cashPaidAmounts[key]=billCarrierCashTarget(b,key,full);b.cashPaidSources??={};b.cashPaidSources[key]='explicit';
 }
 const cashChanged=wasPaid&&(billCashDate(original,key)!==billCashDate(b,key)||Math.round(billCashAmount(original,key)*100)!==Math.round(billCashAmount(b,key)*100));
 const allowsCashChange=confirmsPayment||wasPaid&&Math.round(oldFull*100)!==Math.round(full*100);
 const except=cashChanged&&allowsCashChange||values.markPaid&&!wasPaid?key:undefined;
 if(billCashSignature(original,except)!==billCashSignature(b,except))throw Error('Payment history would change unexpectedly. Nothing was saved.');
 Object.assign(original,b);
}
// Convert a pre-manual balance exactly once using the former calculation.
function phoneAccountReceipts(state){return (state.phoneLines?.paymentRecords||[]).filter(r=>r.phonePersonId!=='self')}
function legacyFundsLedger(state,asOf=billISO(new Date())){
 const dated=d=>typeof d==='string'&&d<=asOf&&/^\d{4}-\d{2}-\d{2}$/.test(d);
 const totals={income:0,reimbursements:0,billPayments:0,cardPayments:0,savings:0};
 const add=(key,v)=>{const n=Number(v);totals[key]+=Math.round((Number.isFinite(n)?n:0)*100)};
 for(const e of state.incomes||[])if(dated(e.date))add('income',e.amount);
 for(const b of state.bills||[]){
  for(const [d,paid] of Object.entries(b.paid||{}))if(paid&&dated(billCashDate(b,d)))add('billPayments',billCashAmount(b,d));
  for(const records of Object.values(b.reimbursements||{}))for(const r of records)if(dated(r.date))add('reimbursements',r.amount);
 }
 for(const r of phoneAccountReceipts(state))if(dated(r.date))add('reimbursements',r.amount);
 for(const c of state.cards||[])for(const t of c.transactions||[])if(t.type==='payment'&&dated(t.date))add('cardPayments',t.amount);
 for(const g of state.goals||[])for(const c of g.contributions||[])if(dated(c.date))add('savings',c.amount);
 const net=totals.income+totals.reimbursements-totals.billPayments-totals.cardPayments-totals.savings;
 return {...Object.fromEntries(Object.entries(totals).map(([key,v])=>[key,v/100])),net:net/100};
}
function manualFundsRecord(state,asOf=billISO(new Date())){
 const b=state.fundsBalance;
 if(!b)return null;
 const date=billDateValid(b.date)?b.date:'';
 if(Number.isFinite(b.manualAmount))return {manualAmount:Math.round(b.manualAmount*100)/100,date};
 if(Number.isFinite(b.offset))return {manualAmount:Math.round((b.offset+legacyFundsLedger(state,asOf).net)*100)/100,date};
 return null;
}
function billReimbursementTotal(b,date){return (b.reimbursements?.[date]||[]).reduce((s,r)=>s+Number(r.amount||0),0)}
function billSharedDetails(b,date){if(!billIsShared(b,date))return '';if(b.phoneMonths?.[date])return '<small class="shared-bill-detail">Shared · Member balances in Phone Lines</small>';const full=date?billFullAmount(b,date):Math.max(b.amount,Number(b.fullAmount)||0),own=date?billAmount(b,date):b.amount,received=date?billReimbursementTotal(b,date):0;return '<small class="shared-bill-detail">Shared · Full '+money(full)+' · '+(date?'Received '+money(received)+' · Outstanding '+money(Math.max(0,full-own-received)):'Others’ share '+money(full-own))+'</small>'}
function openBillReimbursements(x){if(x.b.phoneMonths?.[billKey(x)]){window.openPhonePayments?.();return}const b=x.b,date=billKey(x),d=document.getElementById('billReimbursementDialog'),f=d.querySelector('form'),today=billISO(new Date());let editing=-1;
 const records=()=>b.reimbursements?.[date]||[];
 const expected=()=>Math.max(0,billFullAmount(b,date)-billAmount(b,date));
 function refresh(){const received=billReimbursementTotal(b,date);d.querySelector('h3').textContent=billDisplayName(b)+' · '+x.date;d.querySelector('[data-reimbursement-summary]').textContent='Expected '+money(expected())+' · Received '+money(received)+' · Outstanding '+money(Math.max(0,expected()-received));d.querySelector('[data-reimbursement-history]').innerHTML=records().map((r,i)=>'<div class="bill-reimbursement-row"><span>'+esc(r.date)+' · '+money(r.amount)+'</span><button type="button" class="secondary" data-reimb-edit="'+i+'">Edit</button><button type="button" class="secondary" data-reimb-remove="'+i+'">Delete</button></div>').join('');f.elements.amount.value=editing>=0?records()[editing].amount:'';f.elements.date.value=editing>=0?records()[editing].date:today;f.elements.date.max=today;f.elements.amount.max=Math.max(0,Math.round((expected()-received+(editing>=0?Number(records()[editing].amount):0))*100)/100);f.querySelector('[type=submit]').disabled=Number(f.elements.amount.max)<=0;f.querySelector('[type=submit]').textContent=editing>=0?'Save changes':'Record reimbursement';}
 d.querySelector('[data-reimbursement-history]').onclick=e=>{const edit=e.target.closest('[data-reimb-edit]'),del=e.target.closest('[data-reimb-remove]');if(edit){editing=+edit.dataset.reimbEdit;refresh()}if(del&&confirm('Delete this reimbursement?')){records().splice(+del.dataset.reimbRemove,1);editing=-1;changed();refresh()}};
 f.onsubmit=e=>{e.preventDefault();const amount=Math.round(Number(f.elements.amount.value)*100)/100,receivedDate=f.elements.date.value;if(!(amount>0)||amount>Number(f.elements.amount.max)+.005||!receivedDate||receivedDate>today)return;b.fullActual??={};b.fullActual[date]=billFullAmount(b,date);b.reimbursements??={};b.reimbursements[date]??=[];const r={amount,date:receivedDate};if(editing>=0)b.reimbursements[date][editing]=r;else b.reimbursements[date].push(r);editing=-1;changed();refresh();toast('Reimbursement saved')};refresh();d.showModal();
}
function billRows(from,to,bills=data.bills||[]){
 if(from>to)return [];
 return bills.flatMap(b=>{
  // Recurring shifts may move an occurrence across the query window. Expand
  // the original-date range, then filter on the actual scheduled date.
  const shifts=Object.entries(b.recurringDates||{}).filter(([k,d])=>billDateValid(k)&&billDateValid(d)).map(([k,d])=>billDayDiff(k,d)),margin=shifts.length&&['monthly','yearly'].includes(b.frequency)?32:0;
  const lo=Math.min(0,...shifts),hi=Math.max(0,...shifts);
  const start=from==='0001-01-01'?from:billShiftDays(from,-hi-margin),end=billShiftDays(to,-lo+margin);
  // A confirmed amount alone is not a scheduled occurrence. Older schedules
  // can leave amount overrides on retired dates. Keep those records stored,
  // but count only active dates, explicit reschedules, payments and receipts.
  const keys=new Set([...billDates(b,start,end),...Object.keys(b.paymentDates||{}).filter(d=>billDateValid(b.paymentDates[d])),...Object.keys(b.paid||{}).filter(d=>b.paid[d]),...Object.keys(b.reimbursements||{}).filter(d=>b.reimbursements[d]?.length)]);
  const plan=b.installment?billPlanProjection(b,to):null;
  return [...keys].filter(key=>!b.deletedOccurrences?.[key]&&(!plan||b.paid?.[key]||plan.has(key))).map(key=>({b,occurrenceDate:key,date:billScheduledDate(b,key),amount:plan&&!b.paid?.[key]?plan.get(key):billAmount(b,key),estimated:!b.paid?.[key]&&(b.amountType==='variable'&&b.actual?.[key]==null||b.installment?.interestType==='apr'),paid:!!b.paid?.[key]})).filter(x=>x.date>=from&&x.date<=to);
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.occurrenceDate.localeCompare(b.occurrenceDate))
}
// Definition edits use the next upcoming unpaid occurrence, not the original
// recurrence key. Overdue occurrences can still be edited individually.
function billDefinitionDue(b,today=billISO(new Date())){
 if(b.frequency==='once')return {key:b.start,date:billScheduledDate(b,b.start),editable:!b.paid?.[b.start]};
 const horizon=[today,b.start,...Object.keys(b.paid||{}),...Object.values(b.recurringDates||{}),...Object.values(b.paymentDates||{})].filter(billDateValid).sort().pop();
 const next=billRows(today,billShiftDays(horizon,370),[b]).find(x=>!x.paid&&billOccurrenceIndex(b,billKey(x))>=0);
 return next?{key:billKey(next),date:next.date,editable:true}:{key:b.start,date:billScheduledDate(b,b.start),editable:false};
}
function billSetDefinitionDue(b,selection,newDue){
 if(newDue===selection.date)return;
 if(!selection.editable||b.paid?.[selection.key]||!billDateValid(newDue))throw Error('Choose a valid unpaid due date. Paid occurrences must be corrected individually.');
 if(b.frequency==='once'){b.paymentDates={...(b.paymentDates||{}),[selection.key]:newDue};return}
 billSetRecurringDate(b,selection.key,newDue);
}
// Schedule filters are view-only; the selected months are never written to data.
let billSelectedMonths=[];
function billMonthLabel(month,short=false){return new Date(month+'-01T12:00:00').toLocaleDateString('en-US',{month:short?'short':'long',year:'numeric'})}
function billMonths(months){return [...new Set(months.filter(m=>/^\d{4}-\d{2}$/.test(m)&&billDateValid(m+'-01')))].sort()}
// null means all bills, including newly added bills. A Set is an explicit subset.
let billSelectedIds=null;
const VERIZON_BILL_NAME='Verizon Phone Family Plan', VERIZON_BILL_FILTER='bill:group:verizon-phone';
function isVerizonPhoneBill(b){
 // Compare names by their visible letters, including old imports with invisible Unicode formatting,
 // nonbreaking spaces, punctuation or compatibility characters. Do not match home internet.
 const key=String(b.name||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
 return /^verizon(?:wireless)?(?:phone(?:bill|famil{1,2}yplan|plan)?|famil{1,2}yplan|mobile(?:bill|plan)?)?$/.test(key);
}
// Keep the existing account filter ID stable even when its display name changes.
function isPhoneAccountBill(b){return !!b.phoneCreated||Object.keys(b.phoneMonths||{}).length>0||isVerizonPhoneBill(b)}
function phoneAccountBillName(state=data){
 const st=state?.phoneLines?.settings,custom=String(st?.billName||'').trim(),carrier=String(st?.carrier||'Verizon').trim();
 return custom||(isVerizonPhoneBill({name:carrier+' phone bill'})?VERIZON_BILL_NAME:carrier+' phone bill');
}
function billFilterId(b){return isPhoneAccountBill(b)?VERIZON_BILL_FILTER:'bill:'+b.id}
function billDisplayName(b,state=data){return isPhoneAccountBill(b)?phoneAccountBillName(state):String(b.name||'Unnamed bill')}
function billFilterGroups(scope='all'){
 const bills=[...(data.bills||[])].filter(b=>!['personal','business'].includes(scope)||(b.category||'personal')===scope).sort((a,b)=>billDisplayName(a).localeCompare(billDisplayName(b)));
 const phoneBills=bills.filter(isPhoneAccountBill),categories=new Set(phoneBills.map(b=>b.category||'personal'));
 // Mixed-category phone records get their own single account option, without reclassifying any bill.
 const phoneGroup=categories.size>1?'phone':categories.values().next().value;
 const groups=[['personal','Personal bills'],['business','Business bills'],['phone','Phone bills']].map(([id,label])=>{
  const members=bills.filter(b=>!isPhoneAccountBill(b)&&(b.category||'personal')===id);
  const options=members.map(b=>{
   const duplicates=members.filter(other=>other.name===b.name),sameDate=duplicates.filter(other=>other.start===b.start);
   return {id:'bill:'+b.id,label:b.name+(duplicates.length>1?' · '+b.start+(sameDate.length>1?' ('+(sameDate.indexOf(b)+1)+')':''):'')};
  });
  if(phoneGroup===id)options.push({id:VERIZON_BILL_FILTER,label:phoneAccountBillName()});
  options.sort((a,b)=>a.label.localeCompare(b.label));
  return {id,label,options};
 }).filter(g=>g.options.length);
 if(!['personal','business'].includes(scope))groups.push({id:'debt',label:'Credit card payments',options:[{id:'debt',label:'Credit card payments'}]});
 return groups;
}
function billScheduleRows(months,selection=null){
 const includes=id=>selection===null||selection.has(id);
 return billMonths(months).flatMap(month=>{
  const start=month+'-01',end=billISO(new Date(+month.slice(0,4),+month.slice(5),0,12));
  const rows=selection===null||[...selection].some(id=>id.startsWith('bill:'))?billRows(start,end).filter(x=>includes(billFilterId(x.b))||includes('bill:'+x.b.id)):[];
  const debt=includes('debt')?(window.debtBills?.(start,end)||[]):[];
  return [...rows,...debt];
 }).sort((a,b)=>a.date.localeCompare(b.date));
}
function creditCardFilterGroups(){
 return [{id:'cards',label:'Credit cards',options:[...(data.cards||[])].sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(c=>({id:String(c.id),label:String(c.name||'Card')}))}].filter(g=>g.options.length);
}
function filterButton(button,options,selection,allLabel,noun){
 const selected=options.filter(o=>selection===null||selection.has(o.id));
 button.textContent=selection===null?allLabel:selected.length===1?selected[0].label:selected.length+' '+noun+' selected';
 button.title=selected.map(o=>o.label).join(', ');
}
function monthFilterButton(button,months,allLabel='All months'){
 button.textContent=months===null?allLabel:months.length===1?billMonthLabel(months[0]):months.length+' months selected';
 button.title=months===null?allLabel:months.map(m=>billMonthLabel(m,true)).join(', ');
}
function openTransactionCards(){openBillFilter({groups:creditCardFilterGroups,selection:txSelectedCards,noun:'cards',onApply:selection=>{txSelectedCards=selection;renderTransactions()}})}
function openTransactionMonths(){
 const recorded=()=>billMonths((data.cards||[]).flatMap(c=>(c.transactions||[]).map(t=>t.date.slice(0,7))));
 openBillMonths({months:txSelectedMonths??recorded(),allowAll:true,onApply:months=>{txSelectedMonths=months;renderTransactions()}});
}
function openBillFilter(config={}){
 const d=$('#billFilterDialog'),host=$('#billFilterGroups'),allControl=$('#billFilterAll'),status=$('#billFilterStatus'),apply=$('#billFilterApply');
 const getGroups=config.groups||billFilterGroups,noun=config.noun||'bills',selection=config.onApply?config.selection:billSelectedIds;
 const groups=getGroups(),options=groups.flatMap(g=>g.options),ids=options.map(o=>o.id);
 const draft=new Set(ids.filter(id=>selection===null||selection?.has(id)));
 const heading=$('#billFilterTitle'),allLabel=$('#billFilterAllLabel');if(heading)heading.textContent='Select '+noun;if(allLabel)allLabel.textContent='All '+noun;
 const toggle=(items,checked)=>{for(const id of items)if(checked)draft.add(id);else draft.delete(id)};
 const setCheck=(input,items)=>{const count=items.filter(id=>draft.has(id)).length;input.checked=count===items.length&&count>0;input.indeterminate=count>0&&count<items.length};
 host.innerHTML=groups.map(g=>'<div class="bill-filter-group"><label class="bill-filter-heading"><input type="checkbox" data-bill-group="'+g.id+'"><strong>'+esc(g.label)+'</strong></label>'+(g.id==='debt'?'':'<div class="bill-filter-members">'+g.options.map(o=>'<label><input type="checkbox" data-bill-option="'+esc(o.id)+'"><span>'+esc(o.label)+'</span></label>').join('')+'</div>')+'</div>').join('');
 const groupInputs=[...host.querySelectorAll('[data-bill-group]')],memberInputs=[...host.querySelectorAll('[data-bill-option]')];
 const refresh=()=>{
  setCheck(allControl,ids);
  for(const input of groupInputs)setCheck(input,groups.find(g=>g.id===input.dataset.billGroup).options.map(o=>o.id));
  for(const input of memberInputs)input.checked=draft.has(input.dataset.billOption);
  status.textContent=draft.size?draft.size+' of '+ids.length+' selected':'Select at least one '+noun.slice(0,-1)+'.';
  apply.disabled=!draft.size;
 };
 allControl.onchange=()=>{toggle(ids,allControl.checked);refresh()};
 for(const input of groupInputs)input.onchange=()=>{toggle(groups.find(g=>g.id===input.dataset.billGroup).options.map(o=>o.id),input.checked);refresh()};
 for(const input of memberInputs)input.onchange=()=>{toggle([input.dataset.billOption],input.checked);refresh()};
 $('#billFilterClear').onclick=()=>{draft.clear();refresh()};
 $('#billFilterCancel').onclick=()=>d.close();
 apply.onclick=()=>{
  const current=getGroups().flatMap(g=>g.options).map(o=>o.id),selected=current.filter(id=>draft.has(id));
  if(!selected.length){status.textContent='No selected '+noun+' are available. Close and reopen this filter.';return}
  const result=selected.length===current.length?null:new Set(selected);
  d.close();if(config.onApply)config.onApply(result);else{billSelectedIds=result;renderBills(true)}
 };
 refresh();d.showModal();
}
function openBillMonths(config={}){
 const current=billISO(new Date()).slice(0,7),d=$('#billMonthsDialog'),grid=$('#billMonthsGrid'),yearInput=$('#billMonthsYear'),status=$('#billMonthsStatus'),apply=$('#billMonthsApply');
 const initial=config.onApply?config.months:billSelectedMonths;
 const draft=new Set(initial?.length?initial:[current]);let year=Number([...draft].sort().at(-1).slice(0,4));
 const all=$('#billMonthsEvery');if(all){all.hidden=!config.allowAll;all.textContent=config.allLabel||'All months';all.onclick=()=>{d.close();config.onApply(null)}}
 const rangeToggle=$('#billMonthsRangeToggle'),range=$('#billMonthsRange'),from=$('#billMonthsFrom'),to=$('#billMonthsTo'),yearRow=$('#billMonthsYearRow'),actions=$('#billMonthsActions');
 let rangeMode=!!config.onRange&&!!config.rangeMode;
 if(rangeToggle){rangeToggle.hidden=!config.onRange;rangeToggle.onclick=()=>{rangeMode=!rangeMode;refresh()}}
 if(from&&to){from.value=config.range?.from??current+'-01';to.value=config.range?.to??billISO(new Date(+current.slice(0,4),+current.slice(5),0,12));from.oninput=to.oninput=from.onchange=to.onchange=()=>refreshStatus()}
 const validRange=()=>{const start=from.value||config.rangeBounds?.from,end=to.value||config.rangeBounds?.to;return billDateValid(start)&&billDateValid(end)&&start<=end};

 const heading=$('#billMonthsTitle');if(heading)heading.textContent=config.onRange?'Statement period':config.onApply?'Select months':'Billing months';
 const yearMonths=()=>Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'));
 const refreshStatus=()=>{if(rangeMode){const valid=validRange();status.textContent=valid?'':'Choose a valid start and end date.';apply.disabled=!valid;return}const selected=billMonths([...draft]);status.textContent=selected.length?selected.map(m=>billMonthLabel(m,true)).join(', '):'Select at least one month.';apply.disabled=!selected.length;$('#billMonthsAll').textContent=yearMonths().every(m=>draft.has(m))?'Deselect year':'Select year'};
 const refresh=()=>{
  if(range)range.hidden=!rangeMode;if(yearRow)yearRow.hidden=rangeMode;grid.hidden=rangeMode;if(actions)actions.hidden=rangeMode;if(rangeToggle)rangeToggle.textContent=rangeMode?'Select months':'Date range';
  yearInput.value=year;$('#billMonthsPrev').disabled=year<=1000;$('#billMonthsNext').disabled=year>=9999;
  grid.innerHTML=yearMonths().map(m=>'<label><input type="checkbox" value="'+m+'"'+(draft.has(m)?' checked':'')+'> '+new Date(m+'-01T12:00:00').toLocaleDateString('en-US',{month:'short'})+'</label>').join('');refreshStatus();
 };
 grid.onchange=e=>{const input=e.target;if(!yearMonths().includes(input.value))return;if(input.checked)draft.add(input.value);else draft.delete(input.value);refreshStatus()};
 $('#billMonthsPrev').onclick=()=>{if(year>1000){year--;refresh()}};
 $('#billMonthsNext').onclick=()=>{if(year<9999){year++;refresh()}};
 yearInput.onchange=()=>{const n=Number(yearInput.value);if(Number.isInteger(n)&&n>=1000&&n<=9999)year=n;refresh()};
 $('#billMonthsAll').onclick=()=>{const all=yearMonths(),remove=all.every(m=>draft.has(m));for(const m of all)if(remove)draft.delete(m);else draft.add(m);refresh()};
 $('#billMonthsCurrent').onclick=()=>{draft.clear();draft.add(current);year=Number(current.slice(0,4));refresh()};
 $('#billMonthsClear').onclick=()=>{draft.clear();refresh()};
 $('#billMonthsCancel').onclick=()=>d.close();
 apply.onclick=()=>{if(rangeMode){if(!validRange())return;const result={from:from.value,to:to.value};d.close();config.onRange(result);return}const selected=billMonths([...draft]);if(!selected.length)return;d.close();if(config.onApply)config.onApply(selected);else{billSelectedMonths=selected;renderBills(true)}};
 refresh();d.showModal();
}
function billTile(x,i,today){
 const b=x.b,key=billKey(x),debt=b.category==='debt',category=debt?'Debt payment':b.category==='business'?'Business':'Personal';
 const shared=!debt&&billIsShared(b,key),full=debt?x.amount:billFullAmount(b,key),carrierCash=billCarrierCashTarget(b,key,full),separateCash=carrierCash!==full;
 const badge=(label,tone='')=>'<span class="bill-chip '+tone+'">'+esc(label)+'</span>';
 const recurrence=billIsExtra(b,key)?'Extra payment':b.frequency&&b.frequency!=='once'?'Repeats '+b.frequency:b.frequency==='once'?'One time':'';
 const field=(label,name,value,type='number',extra='')=>'<label class="bill-inline-field">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(type==='number'?Number(value).toFixed(2):value)+'" '+(type==='number'?'min="0" step="0.01" ':'')+extra+' required></label>';
 const header='<div class="bill-tile-header"><div class="bill-tile-title"><strong>'+esc(billDisplayName(b))+'</strong>'+badge(category)+(x.estimated?badge('Estimated'):b.amountType==='variable'&&!x.paid?badge('Confirmed'):'')+(!x.paid&&x.date<today?badge('Overdue','overdue'):'')+(shared?badge('Shared'):'')+(recurrence?'<span class="bill-recurrence">'+esc(recurrence)+'</span>':'')+(x.paid?'<span class="finance-paid-sign">✓ Paid</span>':'')+(!debt&&x.paid&&(b.cashPaidSources?.[key]==='inferred'||!billDateValid(b.cashPaidDates?.[key])||b.cashPaidAmounts?.[key]==null||separateCash&&billCashAmount(b,key)!==carrierCash)?badge('Payment details to confirm'):'')+'</div>';
 if(debt)return '<article class="bill-schedule-tile">'+header+'<button class="secondary" data-debt-view="'+(x.paid?'transactions':'payoff')+'">View '+(x.paid?'payments':'plan')+'</button></div><div class="bill-debt-summary"><span>'+esc(x.date)+'</span><strong>'+money(x.amount)+'</strong></div></article>';
 const menu='<details class="bill-tile-menu"><summary aria-label="Options for '+esc(billDisplayName(b))+'">⋯</summary><div class="bill-tile-menu-items"><button type="button" data-settings="'+i+'">Bill settings</button>'+(billHistoryAllowed(b)?'<button type="button" data-past-payments="'+i+'">Add past payments</button>':'')+(billExtraAllowed(b)?'<button type="button" data-extra-payment="'+i+'">Add extra payment</button>':'')+(x.paid?'<button type="button" data-actual="'+i+'">Correct payment</button><button type="button" data-undo="'+i+'">'+(billIsExtra(b,key)?'Remove extra payment':'Undo payment')+'</button>':'')+(billOccurrenceDeletionAllowed(b)?'<button type="button" data-delete-occurrences="'+i+'" class="danger">Delete bill occurrences</button>':'')+'<button type="button" data-delete-bill="'+i+'" class="danger">Delete entire bill</button></div></details>';
 const extra=(separateCash?'<div class="bill-tile-extra"><small>Carrier statement payment: '+money(carrierCash)+' · Net credit: no new scheduled expense. Prior months remain separate.</small></div>':'')+(shared?'<div class="bill-tile-extra">'+billSharedDetails(b,key)+'<button type="button" class="secondary" data-reimburse="'+i+'">Reimbursements</button></div>':'')+(b.installment?'<div class="bill-tile-extra"><small>'+ (b.installment.interestType==='apr'?'Estimated remaining balance: ':'Remaining balance: ')+money(billPlanBalance(b))+'</small></div>':'');
 const comment=billPaymentComment(b,key);
 if(x.paid)return '<article class="bill-schedule-tile">'+header+menu+'</div><div class="bill-inline-layout paid">'+
 '<div class="bill-paid-group"><div><small>'+(billIsExtra(b,key)?'Payment date':'Due date')+'</small><strong>'+esc(x.date)+'</strong></div></div>'+
 '<div class="bill-paid-group"><div><small>Paid on</small><strong>'+esc(billCashDate(b,key))+'</strong></div><div><small>Amount paid</small><strong>'+money(billCashAmount(b,key))+'</strong></div>'+(shared?'<div><small>My share paid</small><strong>'+money(x.amount)+'</strong></div>':'')+'</div></div>'+(comment?'<div class="bill-payment-comment"><small>Comment</small><span>'+esc(comment)+'</span></div>':'')+extra+'</article>';
 const linked=!!b.phoneMonths?.[key];
 const canFuture=!linked&&b.frequency!=='once'&&billOccurrenceIndex(b,key)>=0;
 const scopes=canFuture?'<div class="bill-inline-scopes"><label><input type="checkbox" name="futureDate"> Shift future due dates</label><label><input type="checkbox" name="futureAmount"> Update future amounts</label></div>':'';
 return '<article class="bill-schedule-tile'+(shared?' shared':'')+'">'+header+menu+'</div><div class="bill-inline-layout">'+
 '<form class="bill-inline-group" data-schedule-form="'+i+'"><div class="bill-inline-fields">'+field('Due date','due',x.date,'date',linked?'readonly':'')+field(separateCash?'New scheduled charges':shared?'Amount':'Scheduled amount','full',full,'number',linked?'readonly':'')+(shared?field('My share','own',x.amount,'number',linked?'readonly':''):'')+'<button type="submit" class="secondary">Save changes</button></div>'+scopes+'</form>'+
 '<form class="bill-inline-group" data-payment-form="'+i+'"><div class="bill-inline-fields">'+field('Paid on','cashDate','','date','max="'+esc(today)+'"')+field('Amount paid','full',carrierCash,'number',linked?'readonly':'')+(shared?field('My share paid','own',x.amount,'number',linked?'readonly':''):'')+'<button type="submit" class="primary">Mark paid</button></div><details class="bill-add-comment"><summary>Add comment</summary><label class="bill-inline-field">Payment comment (optional)<textarea name="comment" rows="2" maxlength="500" placeholder="Add a note about this payment"></textarea></label></details></form></div><p class="bill-inline-error" role="alert" hidden></p>'+extra+'</article>';
}
// Reuse the existing occurrence engine, including its paid-history and shared-bill protection.
function commitInlineBill(x,values,markPaid=false){
 const b=x.b,key=billKey(x);
 if(!data.bills.includes(b)||b.paid?.[key])throw Error('This payment has changed. Refresh the list and try again.');
 const readMoney=v=>{if(v==null||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0)throw Error('Enter a valid non-negative amount.');return Number(v)};
 if(markPaid&&(!billDateValid(values.cashDate)||values.cashDate>billISO(new Date())))throw Error('Enter the actual payment date on or before today.');
 const enteredFull=readMoney(values.full),scheduledFull=billFullAmount(b,key),separateCash=markPaid&&billCarrierCashTarget(b,key)!==scheduledFull;
 const full=separateCash?scheduledFull:enteredFull,amount=separateCash?billAmount(b,key):billIsShared(b,key)?readMoney(values.own):full;
 const previous=structuredClone(b);
 try{
  saveBillOccurrence(b,key,{amount,full,carrierCashAmount:separateCash?enteredFull:undefined,paymentDate:markPaid?billScheduledDate(b,key):values.due,futureAmount:!markPaid&&!!values.futureAmount,futureDate:!markPaid&&!!values.futureDate,markPaid,cashDate:markPaid?values.cashDate:undefined,comment:markPaid?values.comment:undefined});
  if(!autoSaveDatabase())throw Error('Could not save on this device. No changes were saved.');
 }catch(error){for(const k of Object.keys(b))delete b[k];Object.assign(b,previous);throw error}
}
function deleteBillDefinition(b){
 if(Object.keys(b.phoneMonths||{}).length){alert('Remove linked monthly bills in Phone Lines first.');return}
 const i=data.bills.indexOf(b);if(i<0)return;
 if(!confirm('Delete '+billDisplayName(b)+' and all its payment history?'))return;
 data.bills.splice(i,1);
 if(!autoSaveDatabase()){data.bills.splice(i,0,b);alert('Could not save. The bill was not deleted.');return}
 render();toast('Bill deleted');
}

function billOccurrenceDeletionAllowed(b){return billHistoryAllowed(b)&&b.frequency!=='once'}
function billOccurrenceDeletionPreview(b,from,to){
 if(!billOccurrenceDeletionAllowed(b))throw Error('This bill is managed by another payment editor or is not recurring.');
 if(!billDateValid(from)||!billDateValid(to)||from>to)throw Error('Choose a valid start and end date.');
 if(billDayDiff(from,to)>3660)throw Error('Select a range of ten years or less.');
 const rows=billRows(from,to,[b]);
 if(rows.length>500)throw Error('Select no more than 500 occurrences at a time.');
 return rows.map(x=>{const key=billKey(x);return {key,date:x.date,paid:!!x.paid,amount:x.paid?billCashAmount(b,key):x.amount,blocked:!!b.reimbursements?.[key]?.length||!!b.phoneMonths?.[key]}});
}
function billOccurrenceDeletionBuild(b,from,to){
 const rows=billOccurrenceDeletionPreview(b,from,to);
 if(!rows.length)throw Error('No occurrences within this date range.');
 if(rows.some(r=>r.blocked))throw Error('This range includes linked reimbursements or phone records. Remove those links or select a smaller range.');
 const next=structuredClone(b),keys=new Set(rows.map(r=>r.key));
 next.deletedOccurrences={...(next.deletedOccurrences||{})};
 for(const key of keys){
  next.deletedOccurrences[key]=true;
  for(const field of ['paid','actual','fullActual','paymentDates','paidDates','cashPaidDates','cashPaidAmounts','cashPaidSources','paymentComments','historyOnly','extraPayments','reimbursements']){
   if(next[field])delete next[field][key];
  }
 }
 // Preserve original recurrence, rate/date anchors, and all payments outside the range.
 for(const key of Object.keys(b.paid||{}).filter(k=>b.paid[k]&&!keys.has(k))){
  if(billCashDate(b,key)!==billCashDate(next,key)||billCashAmount(b,key)!==billCashAmount(next,key)||billScheduledDate(b,key)!==billScheduledDate(next,key))throw Error('Another payment would change. No occurrences deleted.');
 }
 return next;
}
function openBillOccurrenceDeletion(x){
 const b=x.b;if(!billOccurrenceDeletionAllowed(b))return;
 const d=$('#billDeleteDialog'),f=d.querySelector('form'),fields=f.elements,host=$('#billDeleteRows'),status=$('#billDeleteStatus'),summary=$('#billDeleteSummary'),save=$('#billDeleteSave'),owner=data,snapshot=JSON.stringify(b);
 let preview=null;
 $('#billDeleteName').textContent=billDisplayName(b);
 fields.from.value=fields.to.value=x.date;
 const invalidate=()=>{preview=null;host.replaceChildren();summary.textContent='Choose a date range and preview the entries.';status.textContent='';save.disabled=true};
 const generate=()=>{
  invalidate();
  try{
   if(owner!==data||!data.bills.includes(b)||JSON.stringify(b)!==snapshot)throw Error('This bill changed. Close and reopen this editor.');
   preview=billOccurrenceDeletionPreview(b,fields.from.value,fields.to.value);
   host.innerHTML=preview.map(r=>'<div class="bill-past-skipped"><strong>'+esc(r.date)+'</strong><span>'+esc(r.blocked?'Linked record — cannot delete':(r.paid?'Paid':'Scheduled')+' · '+money(r.amount))+'</span></div>').join('');
   const paid=preview.filter(r=>r.paid),total=paid.reduce((n,r)=>n+r.amount,0);
   summary.textContent=preview.length+' occurrence'+(preview.length===1?'':'s')+' · '+paid.length+' paid · '+money(total)+' in recorded payments';
   if(preview.some(r=>r.blocked))status.textContent='Linked records must be removed separately or excluded from this range.';
   save.disabled=!preview.length||preview.some(r=>r.blocked);
  }catch(e){status.textContent=e.message;summary.textContent='No occurrences selected.'}
 };
 fields.from.oninput=fields.to.oninput=invalidate;
 $('#billDeleteGenerate').onclick=generate;
 $('#billDeleteCancel').onclick=()=>d.close();
 const lockObserver=new MutationObserver(()=>{if(document.documentElement.dataset.appAccess!=='open'&&d.open)d.close()});lockObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 d.onclose=()=>{lockObserver.disconnect();invalidate()};
 f.onsubmit=e=>{
  e.preventDefault();status.textContent='';
  try{
   if(owner!==data||!data.bills.includes(b)||JSON.stringify(b)!==snapshot)throw Error('This bill changed. Close and reopen this editor.');
   if(document.documentElement.dataset.appAccess!=='open')throw Error('Unlock the app first.');
   const fresh=billOccurrenceDeletionPreview(b,fields.from.value,fields.to.value);
   if(!preview||JSON.stringify(preview)!==JSON.stringify(fresh)||!fresh.length)throw Error('Generate a new preview first.');
   const next=billOccurrenceDeletionBuild(b,fields.from.value,fields.to.value);
   if(!confirm('Permanently delete '+fresh.length+' selected occurrence'+(fresh.length===1?'':'s')+' and their payment records? The recurring bill and all other dates will remain.'))return;
   const index=data.bills.indexOf(b);data.bills[index]=next;
   let ok=false;try{ok=autoSaveDatabase()}catch{}if(!ok){data.bills[index]=b;throw Error('Could not save. No occurrences were deleted.')}
   d.close();render();toast(fresh.length+' bill occurrence'+(fresh.length===1?'':'s')+' deleted');
  }catch(err){status.textContent=err.message}
 };
 invalidate();d.showModal();generate();
}

// Past payments are additional settled occurrences, not a change to the recurring start date.
function billHistoryAllowed(b){return !!b&&!b.installment&&b.amountType!=='installment'&&!isPhoneAccountBill(b)&&b.category!=='debt'}
function billHistoryPeriod(f,date){
 if(f==='monthly')return date.slice(0,7);
 if(f==='yearly')return date.slice(0,4);
 if(f==='weekly'){const d=new Date(date+'T12:00:00');return billShiftDays(date,-((d.getDay()+6)%7))}
 return date;
}
function billHistoryPreview(b,from,to,multiple,today=billISO(new Date())){
 if(!billHistoryAllowed(b))throw Error('Use Phone Lines or the payment-plan editor for this bill.');
 if(!billDateValid(from)||!billDateValid(to)||from>to||to>today)throw Error('Choose valid past due dates on or before today.');
 if(multiple&&b.frequency==='once')throw Error('A one-time bill can only have a single historical payment added at a time.');
 const dates=[];
 for(let i=0;i<501;i++){
  const due=billNthDate(from,b.frequency,i);if(due>to)break;
  if(i===500)throw Error('Add up to 500 payments at a time.');
  dates.push(due);if(!multiple)break;
 }
 // Inspect nearby active dates plus every stored paid/rescheduled occurrence, so shifted,
 // already-paid or conflicting periods are never silently duplicated.
 const start=billShiftDays(from,-(b.frequency==='yearly'?366:b.frequency==='monthly'?32:7));
 const end=billShiftDays(to,b.frequency==='yearly'?366:b.frequency==='monthly'?32:7);
 const occurrences=billRows(start,end,[b]).filter(x=>!billIsExtra(b,billKey(x))),paid=Object.keys(b.paid||{}).filter(k=>b.paid[k]&&!billIsExtra(b,k));
 const exact=new Map();for(const r of occurrences){if(!exact.has(r.date))exact.set(r.date,[]);exact.get(r.date).push(r)}
 const reserved=new Set([...paid,...Object.keys(b.paymentDates||{}),...Object.keys(b.reimbursements||{}).filter(k=>b.reimbursements[k]?.length)]);
 const periods=new Map();
 const register=(date,key)=>{const p=billHistoryPeriod(b.frequency,date);if(!periods.has(p))periods.set(p,new Set());periods.get(p).add(key)};
 for(const r of occurrences){register(r.date,billKey(r));if(r.paid)register(billKey(r),billKey(r))}
 for(const k of paid){register(k,k);register(billScheduledDate(b,k),k)}
 return dates.map(due=>{
  const matches=exact.get(due)||[];
  if(matches.length>1)return {due,skip:'Multiple existing occurrences on this date'};
  const match=matches[0],key=match?billKey(match):due;
  if(b.deletedOccurrences?.[key]||b.deletedOccurrences?.[due])return {due,skip:'Previously deleted occurrence'};
  if(b.paid?.[key]||b.paid?.[due])return {due,skip:'Already recorded'};
  if(b.phoneMonths?.[key])return {due,skip:'Managed in Phone Lines'};
  if(!match&&reserved.has(key))return {due,skip:'Existing or rescheduled bill — review in Bills'};
  // A different day inside an existing monthly/weekly/yearly period is not
  // a new bill. For dates before the first schedule, only a vacant period is allowed.
  const conflicts=periods.get(billHistoryPeriod(b.frequency,due));
  if(conflicts&&[...conflicts].some(k=>k!==key))return {due,skip:'Another occurrence exists in this period'};
  if(!match&&due>=b.start&&b.frequency!=='once')return {due,skip:'Not an existing due date'};
  if(!match&&b.frequency==='once'&&due>=b.start)return {due,skip:'Use the existing one-time bill'};
  return {due,key};
 });
}
function billHistoryMoney(value){
 if(value==null||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>999999999)throw Error('Enter a valid non-negative payment amount.');
 return Math.round(Number(value)*100)/100;
}
function billHistoryBuild(b,preview,entries,today=billISO(new Date())){
 if(!billHistoryAllowed(b))throw Error('This bill cannot use the past-payment editor.');
 if(!entries.length||entries.length>500)throw Error('Select at least one new payment.');
 const expected=new Map(preview.filter(r=>!r.skip).map(r=>[r.key,r.due])),seen=new Set(),next=structuredClone(b),originalPaid=Object.keys(b.paid||{}).filter(k=>b.paid[k]);
 for(const r of entries){
  if(!expected.has(r.key)||expected.get(r.key)!==r.due||seen.has(r.key)||b.paid?.[r.key]||b.deletedOccurrences?.[r.key])throw Error('A payment has changed or was already recorded. Generate the preview again.');
  seen.add(r.key);
  if(!billDateValid(r.cashDate)||r.cashDate>today||r.due>today)throw Error('Enter an actual payment date on or before today for every payment.');
  const full=billHistoryMoney(r.full),own=billHistoryMoney(r.own),comment=String(r.comment||'').trim();
  if(own>full||billReimbursementTotal(b,r.key)>full-own+.005)throw Error('The full amount must cover your share and existing reimbursements.');
  if(comment.length>500)throw Error('Payment comments are limited to 500 characters.');
  next.actual??={};next.fullActual??={};next.actual[r.key]=own;next.fullActual[r.key]=full;
  // No schedule overrides for detached historical keys: undoing one does not
  // create a new unpaid occurrence before the original recurring start.
  if(billOccurrenceIndex(b,r.key)<0){next.historyOnly??={};next.historyOnly[r.key]=true}
  next.paid??={};next.paid[r.key]=true;
  next.paidDates??={};next.paidDates[r.key]=r.due;
  next.cashPaidDates??={};next.cashPaidDates[r.key]=r.cashDate;
  next.cashPaidAmounts??={};next.cashPaidAmounts[r.key]=full;
  next.cashPaidSources??={};next.cashPaidSources[r.key]='explicit';
  if(comment){next.paymentComments??={};next.paymentComments[r.key]=comment}
 }
 for(const key of originalPaid)if(billCashDate(b,key)!==billCashDate(next,key)||billCashAmount(b,key)!==billCashAmount(next,key)||billScheduledDate(b,key)!==billScheduledDate(next,key))throw Error('Existing paid history would change. Nothing was saved.');
 return next;
}
function billExtraPaymentBuild(b,values,today=billISO(new Date())){
 if(!billExtraAllowed(b))throw Error('Extra payments are not available for this bill.');
 const date=values.date,full=billHistoryMoney(values.full),own=billHistoryMoney(values.own),comment=String(values.comment||'').trim();
 if(!billDateValid(date)||date>today)throw Error('Enter an actual payment date on or before today.');
 if(full<=0||own>full)throw Error('Enter a positive payment amount and a share no greater than the full amount.');
 if(comment.length>500)throw Error('Payment comments are limited to 500 characters.');
 const next=structuredClone(b);
 let n=1,key=date+'~extra-'+n;
 while(['paid','actual','fullActual','historyOnly','extraPayments','deletedOccurrences','paymentDates'].some(f=>Object.hasOwn(next[f]||{},key))){key=date+'~extra-'+(++n)}
 const fields={extraPayments:true,historyOnly:true,paid:true,actual:own,fullActual:full,paidDates:date,cashPaidDates:date,cashPaidAmounts:full,cashPaidSources:'explicit',paymentComments:comment};
 for(const [field,value] of Object.entries(fields)){next[field]??={};next[field][key]=value}
 if(billCashSignature(b)!==billCashSignature(next,key))throw Error('Existing payment history would change. Nothing was saved.');
 return {next,key};
}
function openBillExtraPayment(x){
 const b=x.b;if(!billExtraAllowed(b))return;
 const d=$('#billExtraDialog'),f=d.querySelector('form'),fields=f.elements,status=$('#billExtraStatus'),save=$('#billExtraSave'),owner=data,snapshot=JSON.stringify(b),today=billISO(new Date()),shared=billIsShared(b,billKey(x));
 $('#billExtraName').textContent=billDisplayName(b);
 fields.date.max=today;fields.date.value=x.date<=today?x.date:today;
 fields.full.value='';fields.own.value='';fields.own.disabled=!shared;$('#billExtraOwnWrap').hidden=!shared;fields.comment.value='';status.textContent='';save.disabled=false;
 $('#billExtraCancel').onclick=()=>d.close();
 const lockObserver=new MutationObserver(()=>{if(document.documentElement.dataset.appAccess!=='open'&&d.open)d.close()});lockObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 d.onclose=()=>{lockObserver.disconnect();if(!d.open)f.reset()};
 f.onsubmit=e=>{
  e.preventDefault();if(save.disabled)return;status.textContent='';save.disabled=true;
  try{
   if(owner!==data||!data.bills.includes(b)||JSON.stringify(b)!==snapshot)throw Error('This bill changed. Close and reopen this editor.');
   if(document.documentElement.dataset.appAccess!=='open')throw Error('Unlock the app first.');
   const {next}=billExtraPaymentBuild(b,{date:fields.date.value,full:fields.full.value,own:shared?fields.own.value:fields.full.value,comment:fields.comment.value});
   const date=fields.date.value,index=data.bills.indexOf(b);data.bills[index]=next;
   let ok=false;try{ok=autoSaveDatabase()}catch{}if(!ok){data.bills[index]=b;throw Error('Could not save. No extra payment was added.')}
   if(!billSelectedMonths.includes(date.slice(0,7)))billSelectedMonths=[date.slice(0,7)];
   d.close();render();const paid=document.querySelector('[data-bill-group-section="paid"]');if(paid)paid.open=true;toast('Extra payment saved on this device');
  }catch(err){status.textContent=err.message}finally{save.disabled=false}
 };
 d.showModal();
}
function openBillHistory(b){
 if(!billHistoryAllowed(b))return;
 const d=$('#billPastDialog'),f=d.querySelector('form'),fields=f.elements,host=$('#billPastRows'),status=$('#billPastStatus'),summary=$('#billPastSummary'),save=$('#billPastSave');
 const today=billISO(new Date()),snapshot=JSON.stringify(b),rate=billCurrentRate(b),shared=!!(rate.shared||b.shared||Object.keys(b.fullActual||{}).some(k=>Number(b.fullActual[k])>Number(b.actual?.[k]??b.amount)));
 let preview=[],owner=data;
 $('#billPastName').textContent=billDisplayName(b)+' · '+(b.frequency==='once'?'One time':b.frequency[0].toUpperCase()+b.frequency.slice(1));
 fields.mode.value=b.frequency==='once'?'single':'multiple';fields.mode.querySelector('option[value=multiple]').disabled=b.frequency==='once';
 const last=billNthDate(b.start,b.frequency,-1),first=b.frequency==='once'?billShiftDays(b.start,-1):last;
 fields.from.max=fields.to.max=today;fields.from.value=first<=today?first:today;fields.to.value=fields.from.value;
 fields.full.value=Number(rate.shared?rate.fullAmount:rate.amount).toFixed(2);fields.own.value=Number(rate.amount).toFixed(2);
 fields.own.disabled=!shared;$('#billPastOwnWrap').hidden=!shared;fields.comment.value='';fields.useDue.checked=true;
 const invalidate=()=>{preview=[];host.replaceChildren();summary.textContent='Generate a preview to review the payments.';save.disabled=true;status.textContent='';$('#billPastEndWrap').hidden=fields.mode.value!=='multiple';fields.to.disabled=fields.mode.value!=='multiple'};
 const totals=()=>{const rows=[...host.querySelectorAll('[data-past-index]')],included=rows.filter(r=>r.querySelector('[data-past-include]').checked),sum=included.reduce((n,r)=>n+Math.round((Number(r.querySelector('[data-past-full]').value)||0)*100),0);summary.textContent=included.length+' payment'+(included.length===1?'':'s')+' to add · '+money(sum/100)+(preview.some(r=>r.skip)?' · '+preview.filter(r=>r.skip).length+' skipped':'');save.disabled=!included.length};
 for(const key of ['mode','from','to','full','own','useDue'])fields[key].onchange=invalidate;
 $('#billPastGenerate').onclick=()=>{
  status.textContent='';host.replaceChildren();save.disabled=true;preview=[];
  try{
   if(owner!==data||!data.bills.includes(b)||JSON.stringify(b)!==snapshot)throw Error('This bill changed. Close and reopen this editor.');
   const multiple=fields.mode.value==='multiple',full=billHistoryMoney(fields.full.value),own=shared?billHistoryMoney(fields.own.value):full;
   if(own>full)throw Error('Your share cannot exceed the full payment amount.');
   preview=billHistoryPreview(b,fields.from.value,multiple?fields.to.value:fields.from.value,multiple,today);
   host.innerHTML=preview.map((r,i)=>r.skip?'<div class="bill-past-skipped"><strong>'+esc(r.due)+'</strong><span>'+esc(r.skip)+'</span></div>':'<div class="bill-past-row" data-past-index="'+i+'"><label class="bill-past-check"><input type="checkbox" data-past-include checked><strong>'+esc(r.due)+'</strong></label><div class="bill-past-row-fields"><label>Paid on<input type="date" data-past-date max="'+esc(today)+'" value="'+(fields.useDue.checked?esc(r.due):'')+'"></label><label>'+ (shared?'Full amount':'Amount')+'<input type="number" min="0" step=".01" data-past-full value="'+full.toFixed(2)+'"></label>'+(shared?'<label>My share<input type="number" min="0" step=".01" data-past-own value="'+own.toFixed(2)+'"></label>':'')+'</div></div>').join('');
   host.oninput=totals;host.onchange=totals;totals();
  }catch(e){status.textContent=e.message;summary.textContent='No payments generated.'}
 };
 $('#billPastCancel').onclick=()=>d.close();
 const lockObserver=new MutationObserver(()=>{if(document.documentElement.dataset.appAccess!=='open'&&d.open)d.close()});lockObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 d.onclose=()=>{lockObserver.disconnect();if(d.open)return;preview=[];host.replaceChildren();fields.comment.value='';status.textContent='';save.disabled=true};
 f.onsubmit=e=>{
  e.preventDefault();status.textContent='';
  try{
   if(owner!==data||!data.bills.includes(b)||JSON.stringify(b)!==snapshot)throw Error('This bill changed. Close and reopen this editor.');
   if(document.documentElement.dataset.appAccess!=='open')throw Error('Unlock the app first.');
   const rows=[...host.querySelectorAll('[data-past-index]')].filter(r=>r.querySelector('[data-past-include]').checked);
   const entries=rows.map(el=>{const r=preview[Number(el.dataset.pastIndex)],full=el.querySelector('[data-past-full]').value;return {...r,full,own:shared?el.querySelector('[data-past-own]').value:full,cashDate:el.querySelector('[data-past-date]').value,comment:fields.comment.value}});
   const multiple=fields.mode.value==='multiple',fresh=billHistoryPreview(b,fields.from.value,multiple?fields.to.value:fields.from.value,multiple,billISO(new Date()));
   if(JSON.stringify(preview)!==JSON.stringify(fresh))throw Error('The preview changed. Generate it again.');
   const next=billHistoryBuild(b,fresh,entries),index=data.bills.indexOf(b);data.bills[index]=next;
   let ok=false;try{ok=autoSaveDatabase()}catch{}if(!ok){data.bills[index]=b;throw Error('Could not save. No past payments were added.')}
   d.close();render();toast(entries.length+' past payment'+(entries.length===1?'':'s')+' saved on this device');
  }catch(err){status.textContent=err.message}
 };
 invalidate();d.showModal();
}
function renderBills(scheduleOnly=false){
 const host=document.getElementById('billList');if(!host)return;
 const today=billISO(new Date()),m=document.getElementById('billMonth'),filter=$('#billFilter');
 if(!billSelectedMonths.length)billSelectedMonths=[today.slice(0,7)];
 const months=billSelectedMonths,summary=months.map(month=>billMonthLabel(month,true)).join(', ');
 m.textContent=months.length===1?billMonthLabel(months[0]):months.length+' months selected';
 m.title=summary;
 const selectedMonths=$('#billSelectedMonths');selectedMonths.hidden=months.length===1;selectedMonths.textContent=summary;
 const options=billFilterGroups().flatMap(g=>g.options),selected=options.filter(o=>billSelectedIds===null||billSelectedIds.has(o.id));
 filter.textContent=billSelectedIds===null?'All bills':selected.length===1?selected[0].label:selected.length+' bills selected';
 filter.title=selected.map(o=>o.label).join(', ');
 const rows=billScheduleRows(months,billSelectedIds);
 const total=rows.reduce((s,x)=>s+x.amount,0),paid=rows.filter(x=>x.paid).reduce((s,x)=>s+x.amount,0);
 const totals=[['Scheduled (your share)',total],['Paid (your share)',paid],['Full unpaid cash',rows.filter(x=>!x.paid).reduce((s,x)=>s+(x.b.category==='debt'?x.amount:billFullAmount(x.b,billKey(x))),0)]];
 document.getElementById('billTotals').innerHTML=totals.map(([k,v])=>'<div class="bill-tile"><small>'+k+'</small><strong>'+money(v)+'</strong></div>').join('');
 // Preserve collapsible state across schedule edits, filter changes and re-renders.
 const expanded=new Map([...host.querySelectorAll('[data-bill-group-section]')].map(el=>[el.dataset.billGroupSection,el.open]));
 const group=(key,label,isPaid)=>{
  const entries=rows.map((x,i)=>({x,i})).filter(({x})=>!!x.paid===isPaid);
  const content=entries.map(({x,i})=>billTile(x,i,today)).join('')||'<p class="bill-group-empty">No '+(isPaid?'paid':'scheduled')+' bills match the selected filters.</p>';
  return '<details class="bill-group-section" data-bill-group-section="'+key+'"'+(expanded.get(key)===true?' open':'')+'><summary><strong>'+label+'</strong><span class="bill-group-count">'+entries.length+'</span></summary><div class="bill-group-body">'+content+'</div></details>';
 };
 host.innerHTML=group('scheduled','Scheduled Bills',false)+group('paid','Paid Bills',true);
 host.querySelectorAll('[data-debt-view]').forEach(e=>e.onclick=()=>document.querySelector('[data-tab="'+e.dataset.debtView+'"]').click());
 const closeMenu=e=>{const menu=e.closest('details');if(menu)menu.open=false};
 host.querySelectorAll('[data-settings]').forEach(e=>e.onclick=()=>{closeMenu(e);const x=rows[+e.dataset.settings];if(x.b.phoneMonths?.[billKey(x)]){window.openPhoneMonth?.(x.b,billKey(x));return}const index=data.bills.indexOf(x.b);if(index>=0)openBill(index)});
 host.querySelectorAll('[data-past-payments]').forEach(e=>e.onclick=()=>{closeMenu(e);openBillHistory(rows[+e.dataset.pastPayments].b)});
 host.querySelectorAll('[data-extra-payment]').forEach(e=>e.onclick=()=>{closeMenu(e);openBillExtraPayment(rows[+e.dataset.extraPayment])});
 host.querySelectorAll('[data-delete-occurrences]').forEach(e=>e.onclick=()=>{closeMenu(e);openBillOccurrenceDeletion(rows[+e.dataset.deleteOccurrences])});
 host.querySelectorAll('[data-delete-bill]').forEach(e=>e.onclick=()=>{closeMenu(e);deleteBillDefinition(rows[+e.dataset.deleteBill].b)});
 host.querySelectorAll('[data-actual]').forEach(e=>e.onclick=()=>{closeMenu(e);editBillAmount(rows[+e.dataset.actual])});
 host.querySelectorAll('[data-reimburse]').forEach(e=>e.onclick=()=>openBillReimbursements(rows[+e.dataset.reimburse]));
 host.querySelectorAll('[data-undo]').forEach(e=>e.onclick=()=>{closeMenu(e);const x=rows[+e.dataset.undo];if(!confirm(billIsExtra(x.b,billKey(x))?'Remove this extra payment only? The regular bill and all other payments will remain.':'Undo this payment? Its recorded payment date, amount and comment will be removed. Marking it paid again requires a new payment date.'))return;const previous=structuredClone(x.b);try{billSetPaid(x.b,billKey(x),false);if(!autoSaveDatabase())throw Error('Could not save. No changes were saved.');render();toast('Bill status saved')}catch(error){for(const k of Object.keys(x.b))delete x.b[k];Object.assign(x.b,previous);alert(error.message)}});
 const bind=(f,markPaid)=>{f.onsubmit=e=>{
  e.preventDefault();const tile=f.closest('article'),status=tile.querySelector('.bill-inline-error'),x=rows[Number(markPaid?f.dataset.paymentForm:f.dataset.scheduleForm)],fields=f.elements;
  status.hidden=true;status.textContent='';
  if(!f.reportValidity())return;
  const button=f.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
  try{
   if(markPaid){
    const schedule=tile.querySelector('[data-schedule-form]'),s=schedule.elements,full=billFullAmount(x.b,billKey(x));
    if(s.due.value!==x.date||s.full.value===''||Number(s.full.value)!==full||s.own&&(s.own.value===''||Number(s.own.value)!==x.amount)||s.futureDate?.checked||s.futureAmount?.checked)throw Error('Save the scheduled changes, or restore the original values before recording payment.');
   }
   commitInlineBill(x,{full:fields.full.value,own:fields.own?.value,due:fields.due?.value,cashDate:fields.cashDate?.value,comment:fields.comment?.value,futureDate:fields.futureDate?.checked,futureAmount:fields.futureAmount?.checked},markPaid);
   render();toast(markPaid?'Payment recorded on this device':'Schedule saved on this device');
  }catch(error){status.textContent=error.message;status.hidden=false}finally{button.disabled=false}
 }};
 host.querySelectorAll('[data-schedule-form]').forEach(f=>bind(f,false));
 host.querySelectorAll('[data-payment-form]').forEach(f=>bind(f,true));
}
function openBill(i=-1,preset={}){
 if(Object.keys(data.bills?.[i]?.phoneMonths||{}).length){alert('This bill has linked phone months. Change its name in Phone Lines → Billing settings, or edit monthly amounts in Phone Lines.');return}
 let b=(data.bills||[])[i],d=document.getElementById('billDialog'),f=d.querySelector('form');
 const rate=b?billCurrentRate(b):null,selection=b?billDefinitionDue(b):null;
 const currentPlan=b?.installment,currentBalance=currentPlan?billPlanBalance(b):null;
 f.elements.planBalance.value=currentBalance??'';f.elements.planInterest.value=currentPlan?.interestType||'none';f.elements.planApr.value=currentPlan?.apr??'';
 const accountName=!!b&&isPhoneAccountBill(b),nameField=f.elements.namedItem('name');
 nameField.value=accountName?billDisplayName(b):b?.name||preset.name||'';nameField.readOnly=accountName;
 const nameHelp=f.querySelector('[data-bill-name-help]');if(nameHelp)nameHelp.hidden=!accountName;
 f.elements.amount.value=rate?.amount??preset.amount??'';
 f.elements.shared.checked=rate?.shared===true;f.elements.fullAmount.value=rate?.shared?rate.fullAmount??rate.amount:'';
 f.elements.amountType.value=b?.amountType||preset.amountType||'fixed';
 const sharedFields=()=>{const plan=f.elements.amountType.value==='installment';f.elements.shared.disabled=plan;if(plan)f.elements.shared.checked=false;const shared=f.elements.shared.checked;f.querySelector('[data-full-amount]').hidden=!shared;f.elements.fullAmount.disabled=!shared;f.elements.fullAmount.required=shared;f.elements.amount.required=shared||f.elements.amountType.value!=='variable';f.querySelector('[data-own-label]').textContent=plan?'Payment amount':shared?'My share / estimate':'Amount / estimate';f.querySelector('[data-bill-shared-toggle]').hidden=plan;f.querySelector('[data-installment]').hidden=!plan;f.elements.planBalance.disabled=!plan;f.elements.planBalance.required=plan;f.elements.planInterest.disabled=!plan;const apr=plan&&f.elements.planInterest.value==='apr';f.querySelector('[data-plan-apr]').hidden=!apr;f.elements.planApr.disabled=!apr;f.elements.planApr.required=apr;};
 f.elements.planInterest.onchange=sharedFields;
 f.elements.shared.onchange=sharedFields;f.elements.amountType.onchange=sharedFields;sharedFields();
 f.elements.category.value=b?.category||preset.category||'personal';
 // The segmented controls mirror the existing native form values, so the
 // definition editor and its validation continue using the same data.
 const choices=[...f.querySelectorAll('[data-bill-choice]')];
 const refreshChoices=()=>choices.forEach(button=>button.setAttribute('aria-pressed',String(f.elements[button.dataset.billChoice].value===button.dataset.billValue)));
 choices.forEach(button=>button.onclick=()=>{
  const input=f.elements[button.dataset.billChoice];input.value=button.dataset.billValue;
  if(button.dataset.billChoice==='amountType')sharedFields();
  refreshChoices();
 });
 refreshChoices();
 f.elements.amountType.onchange=()=>{sharedFields();refreshChoices()};
 f.elements.category.onchange=refreshChoices;
 f.elements.start.value=selection?.date||preset.start||billISO(new Date());f.elements.start.readOnly=!!selection&&!selection.editable;
 f.elements.frequency.value=b?.frequency||preset.frequency||'monthly';
 const dueHelp=f.querySelector('[data-bill-definition-due-help]');dueHelp.hidden=!b;dueHelp.textContent=selection?.editable?(b.frequency==='once'?'Changes this unpaid bill’s due date.':'The next unpaid upcoming due date. Changing it shifts this and future unpaid occurrences.'):'Paid due dates can be corrected from the scheduled payment editor.';
 const status=f.querySelector('[data-bill-definition-status]');status.hidden=true;status.textContent='';
 const error=message=>{status.textContent=message;status.hidden=false};
 f.onsubmit=e=>{
  e.preventDefault();status.hidden=true;status.textContent='';
  const v=new FormData(f),name=accountName?b.name:String(v.get('name')).trim(),amountType=String(v.get('amountType')),raw=String(v.get('amount')??'').trim(),amount=Number(raw),newDue=String(v.get('start')),frequency=String(v.get('frequency'));
  if(!name||!Number.isFinite(amount)||amount<0||(!raw&&(amountType!=='variable'||f.elements.shared.checked))||!billDateValid(newDue)){error('Enter a bill name, valid due date and amount. A variable bill estimate may be blank.');return}
  const shared=f.elements.shared.checked,fullAmount=shared?Number(v.get('fullAmount')):amount;
  if(!Number.isFinite(fullAmount)||fullAmount<amount){error('Full bill amount must be at least your share.');return}
  data.bills??=[];
  const item={...(b?structuredClone(b):{}),id:b?.id||uid('bill'),category:String(v.get('category')),name,amount,shared,fullAmount:Math.round(fullAmount*100)/100,start:b?.start||newDue,frequency,paid:{...(b?.paid||{})},actual:{...(b?.actual||{})},fullActual:{...(b?.fullActual||{})},amountType};
  delete item.includePlanner;
  try{
   if(amountType==='installment'){
    if(frequency==='once'||amount<=0)throw Error('Choose a recurring frequency and a payment amount greater than zero.');
    if(b&&(billIsShared(b)||Object.values(b.reimbursements||{}).some(r=>r?.length)))throw Error('A shared bill cannot be converted to a payment plan. Keep its existing shared records.');
    const rawBalance=String(v.get('planBalance')??'').trim(),mode=String(v.get('planInterest')),apr=mode==='apr'?Number(v.get('planApr')):0;
    if(!rawBalance||!Number.isFinite(Number(rawBalance))||Number(rawBalance)<0||mode==='apr'&&!String(v.get('planApr')??'').trim())throw Error('Enter the remaining balance and interest rate.');
    // A fixed-interest installment may include financing charges; APR mode is an estimate.
    if(mode==='apr'&&Number(rawBalance)>0){const days=frequency==='daily'?1:frequency==='weekly'?7:frequency==='yearly'?366:31;if(amount<=Number(rawBalance)*apr/100*days/365)throw Error('Payment amount must be greater than estimated interest for one payment period.');}
   }else if(currentPlan)throw Error('Payment plans cannot be converted into unlimited recurring bills. Edit the remaining balance or payment amount instead.');
   if(b){
    billValidateDefinitionEdit(b,item);
    billFreezeCashHistory(item,b);
    for(const k of new Set([...Object.keys(item.paid).filter(k=>item.paid[k]),...Object.keys(b.reimbursements||{}).filter(k=>b.reimbursements[k]?.length)])){if(item.actual[k]==null)item.actual[k]=billAmount(b,k);if(item.fullActual[k]==null)item.fullActual[k]=billFullAmount(b,k)}
    // Preserve the original recurrence identity. Frequency changes remain
    // allowed only for bills without paid/receipt history.
    if(b.frequency!==frequency){
     if((Object.keys(b.recurringDates||{}).length||Object.keys(b.paymentDates||{}).length)&&!confirm('Changing frequency resets recurring date shifts; existing one-time date changes stay saved. Continue?'))return;
     item.start=newDue;item.recurringDates={};item.paymentDates={...(b.paymentDates||{})};
    }else billSetDefinitionDue(item,selection,newDue);
    if(b.recurringRateBase||billHasHistory(b)||Object.keys(b.actual||{}).length||Object.keys(b.recurringRates||{}).length){
     item.amount=b.amount;item.fullAmount=b.fullAmount??b.amount;item.shared=!!b.shared;
     if(Number(rate.amount)!==amount||Number(rate.fullAmount)!==fullAmount||!!rate.shared!==shared){
      const anchor=selection?.editable&&b.frequency!=='once'&&b.frequency===frequency?selection.key:billISO(new Date());
      billSetRecurringRate(item,anchor,amount,Math.round(fullAmount*100)/100,shared,undefined,true);
      if(b.frequency==='once'&&!b.paid?.[b.start]&&!b.reimbursements?.[b.start]?.length){item.actual[b.start]=amount;item.fullActual[b.start]=Math.round(fullAmount*100)/100}
     }
    }
    if(billCashSignature(b)!==billCashSignature(item))throw Error('Payment history would change unexpectedly. Nothing was saved.');
   }
   if(amountType==='installment'){
    const value=Number(v.get('planBalance')),mode=String(v.get('planInterest')),apr=mode==='apr'?Number(v.get('planApr')):0;
    if(!currentPlan||Math.round(value*100)!==Math.round(currentBalance*100)||mode!==currentPlan.interestType||apr!==Number(currentPlan.apr))item.installment=billPlanConfiguration(item,value,mode,apr);
   }
  }catch(ex){error(ex.message);return}
  const previous=structuredClone(data);if(b)data.bills[i]=item;else data.bills.push(item);if(preset.onSave)preset.onSave(item);
  if(!autoSaveDatabase()){data=previous;b=data.bills?.[i];error('Could not save on this device. No bill changes were saved. Try again.');return}
  if(!b&&preset.reveal){billSelectedMonths=billMonths([...billSelectedMonths,item.start.slice(0,7)]);if(billSelectedIds!==null)billSelectedIds.add(billFilterId(item));}
  d.close();render();toast('Bill saved on this device');
 };d.showModal();
}

function editBillAmount(x,markPaid=false){
 const b=x.b,key=billKey(x),d=document.getElementById('billAmountDialog'),f=d.querySelector('form');
 d.querySelector('h3').textContent=billDisplayName(b)+' · '+x.date;
 const recurring=b.frequency!=='once',shared=billIsShared(b,key),separateCash=billCarrierCashTarget(b,key)!==billFullAmount(b,key);
 f.elements.paymentDate.readOnly=billIsExtra(b,key);
 f.elements.actual.value=separateCash?billCarrierCashTarget(b,key):x.amount;f.elements.paymentDate.value=x.date;
 const paidField=f.querySelector('[data-actual-payment-date]'),cash=f.elements.actualPaymentDate;paidField.hidden=!(x.paid||markPaid);cash.disabled=paidField.hidden;cash.required=!paidField.hidden;cash.max=billISO(new Date());cash.value=x.paid?billCashDate(b,key):'';cash.oninput=null;f.elements.paymentDate.onchange=null;
 const comment=f.elements.comment;comment.value=x.paid?billPaymentComment(b,key):'';comment.disabled=!(x.paid||markPaid);f.querySelector('[data-payment-comment]').hidden=comment.disabled;
 f.querySelector('[data-actual-own]').textContent=separateCash?'Carrier payment':shared?'My actual share':'Actual amount';
 f.elements.actual.readOnly=separateCash;
 f.querySelector('[data-actual-full]').hidden=!shared||separateCash;f.elements.fullActual.disabled=!shared||separateCash;f.elements.fullActual.required=shared&&!separateCash;
 f.elements.fullActual.value=shared?billFullAmount(b,key):'';
 f.querySelector('[data-future-amount]').hidden=!(recurring&&billOccurrenceIndex(b,key)>=0);f.elements.futureAmount.disabled=!(recurring&&billOccurrenceIndex(b,key)>=0);f.elements.futureAmount.checked=false;
 const canShift=recurring&&billOccurrenceIndex(b,key)>=0;
 f.querySelector('[data-future-date]').hidden=!canShift;f.elements.futureDate.disabled=!canShift;f.elements.futureDate.checked=false;
 const save=f.querySelector('[data-save-bill-occurrence]'),status=f.querySelector('[data-bill-save-status]'),help=f.querySelector('[data-bill-schedule-help]');
 status.hidden=true;status.textContent='';help.hidden=!canShift;save.disabled=false;save.textContent=markPaid?'Save & mark paid':'Save payment';
 function submitBill(e){e.preventDefault();if(save.disabled)return;status.hidden=false;status.textContent='';
  if(!f.reportValidity()){status.textContent='Please complete the required amount and date fields.';return}
  save.disabled=true;
  try{
   const amount=separateCash?billAmount(b,key):Number(f.elements.actual.value),full=separateCash?billFullAmount(b,key):shared?Number(f.elements.fullActual.value):amount,paidAmount=separateCash?billCarrierCashTarget(b,key):full;
   if(b.paid?.[key]&&(Math.round(amount*100)!==Math.round(x.amount*100)||Math.round(full*100)!==Math.round(billFullAmount(b,key)*100)||Math.round(paidAmount*100)!==Math.round(billCashAmount(b,key)*100))&&!confirm('Confirm the paid amount of '+money(paidAmount)+'? The stored cash payment is '+money(billCashAmount(b,key))+'.'))return;
   if(x.paid&&cash.value!==billCashDate(b,key)&&!confirm('Change this one recorded payment date from '+billCashDate(b,key)+' to '+cash.value+'?'))return;
   const previous=structuredClone(b);
   saveBillOccurrence(b,key,{amount,full,carrierCashAmount:separateCash?paidAmount:undefined,actualPaymentDate:x.paid?cash.value:undefined,cashDate:markPaid?cash.value:undefined,paymentDate:billIsExtra(b,key)?cash.value:f.elements.paymentDate.value,futureAmount:f.elements.futureAmount.checked,futureDate:f.elements.futureDate.checked,markPaid,comment:comment.disabled?undefined:comment.value});
   if(!autoSaveDatabase()){for(const k of Object.keys(b))delete b[k];Object.assign(b,previous);throw Error('Could not save on this device. No bill payment changes were saved. Try again.')}
   d.close();render();toast('Bill payment saved on this device');
  }catch(error){status.textContent=error.message||'Could not save the bill payment.';console.error(error)}
  finally{save.disabled=false}
 }
 save.onclick=submitBill;f.onsubmit=submitBill;
 d.showModal();
}

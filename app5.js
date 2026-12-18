(()=>{
const q=s=>document.querySelector(s), today=()=>billISO(new Date()), num=x=>Number(x)||0, sum=(a,f=x=>x.amount)=>a.reduce((s,x)=>s+num(f(x)),0);
const date=s=>new Date(s+'T12:00:00'), add=(s,n)=>{let d=date(s);d.setDate(d.getDate()+n);return billISO(d)}, inRange=(d,a,z)=>d>=a&&d<=z;
const monday=s=>add(s,-((date(s).getDay()+6)%7));
function bounds(type,s=today()){if(type==='daily')return [s,s];if(type==='weekly'){const a=monday(s);return [a,add(a,6)]}const y=+s.slice(0,4),m=+s.slice(5,7);return type==='yearly'?[y+'-01-01',y+'-12-31']:[s.slice(0,7)+'-01',billISO(new Date(y,m,0,12))]}
const category=b=>b.category==='business'?'business':'personal';
function paymentRows(){return (data.cards||[]).flatMap(c=>(c.transactions||[]).filter(t=>t.type==='payment'&&t.date<=today()&&num(t.amount)>0).map(t=>({b:{name:c.name+' payment',category:'debt'},date:t.date,amount:num(t.amount),paid:true})))}
function weeklyPaymentRows(actual,from,to){
 const groups=new Map();
 for(const x of actual){if(!inRange(x.date,from,to))continue;const week=monday(x.date);let group=groups.get(week);if(!group){const start=week<from?from:week, end=add(week,6)>to?to:add(week,6);group={b:{name:'Credit Card Payment',category:'debt'},date:start,displayDate:start===end?start:start+' – '+end,amount:0,paid:true};groups.set(week,group)}group.amount+=Math.round(x.amount*100)}
 return [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({...x,amount:x.amount/100}));
}
function debtBills(from,to){
 const actual=paymentRows(), out=weeklyPaymentRows(actual,from,to), now=today(), frequency=q('#payoffFrequency').value, cards=(data.cards||[]).filter(c=>balance(c)>0.005);
 if(!cards.length||to<now)return out;
 if(window.dashboardPlan?.key===dashboardPlanKey()&&Array.isArray(window.payoffMinimumSchedule)){const byDate=new Map();for(const r of window.payoffMinimumSchedule){if(inRange(r.date,from,to))byDate.set(r.date,(byDate.get(r.date)||0)+num(r.payment))}for(const [date,amount] of byDate)if(amount>.005)out.push({b:{name:'Credit card payment plan',category:'debt'},date,amount,paid:false,estimated:true});return out}
 const min=sum(cards,c=>cardMinimum(c)), base=num(q('#customPayment').value)||(frequency==='weekly'?min*12/52:min);
 if(base<=0)return out;
 let start=q('#firstPaymentDate').value;
 if(!start){const days=cards.map(c=>+c.dueDay).filter(d=>d>=1&&d<=31);const day=days.length?Math.min(...days):date(now).getDate();const d=date(now);const due=(m)=>billISO(new Date(d.getFullYear(),d.getMonth()+m,Math.min(day,new Date(d.getFullYear(),d.getMonth()+m+1,0).getDate()),12));start=due(0)>=now?due(0):due(1)}
 let cursor=start, n=1, remaining=sum(cards,c=>balance(c));
 const next=(s,i)=>{if(frequency==='weekly')return add(s,7);const d=date(start),m=new Date(d.getFullYear(),d.getMonth()+i,1,12);m.setDate(Math.min(d.getDate(),new Date(m.getFullYear(),m.getMonth()+1,0).getDate()));return billISO(m)};
 while(cursor<=to&&n<5200&&remaining>0.005){const end=next(cursor,n);if(end>now){const paid=sum(actual.filter(x=>x.date>=cursor&&x.date<end));const planned=Math.max(0,num(payoffBudget(frequency,n,base))-paid), amount=Math.min(remaining,planned);const due=cursor<now?now:cursor;if(amount>0.005&&inRange(due,from,to))out.push({b:{name:'Credit card payment budget',category:'debt'},date:due,amount,paid:false,estimated:true});remaining-=amount}cursor=end;n++}
 return out;
}
window.debtBills=debtBills;
function allBillRows(a,z){return [...billRows(a,z),...debtBills(a,z)]}
function legacy(){return [...(data.expenses||[]).map(e=>({e,kind:'recurring'})),...(data.oneTimeExpenses||[]).map(e=>({e,kind:'once'}))]}
function match({e,kind}){return (data.bills||[]).find(b=>b.includePlanner!==false&&String(b.name).trim().toLowerCase()===String(e.name).trim().toLowerCase()&&Math.abs(num(b.amount)-num(e.amount))<.005&&b.frequency===(kind==='once'?'once':e.frequency)&&(kind!=='once'||b.start===e.date))}
function periodDays(a,z){return Math.round((date(z)-date(a))/86400000)+1}
function legacyAmount(a,z){const days=periodDays(a,z);return sum(legacy().filter(x=>!match(x)),({e,kind})=>kind==='once'?(inRange(e.date,a,z)?e.amount:0):num(e.amount)*(e.frequency==='daily'?days:e.frequency==='weekly'?days/7:days/30.4375))}
function periodModel(type){
 const now=today(),[a,z]=bounds(type),included=(data.bills||[]).filter(b=>b.includePlanner!==false);
 const due=billRows(a,z).filter(x=>x.b.includePlanner!==false),debt=debtBills(a,z);
 const rows=[...due,...debt].sort((x,y)=>x.date.localeCompare(y.date));
 const overdue=included.flatMap(b=>b.start<a?billDates(b,b.start,add(a,-1)).filter(d=>!b.paid?.[d]).map(d=>({b,date:d,amount:billAmount(b,d),paid:false})):[]).sort((x,y)=>x.date.localeCompare(y.date));
 const legacyTotal=legacyAmount(a,z),income=sum((data.incomes||[]).filter(x=>inRange(x.date,a,z)));
 const daysInPeriod=type==='monthly'?periodDays(now,z):periodDays(a,z);
 const goal=sum(data.goals||[],g=>{const contributed=sum((g.contributions||[]).filter(c=>inRange(c.date,a,z)));const left=Math.max(0,num(g.target)-num(g.current));const days=Math.max(1,Math.round((date(g.deadline||now)-date(now))/86400000)+1)||1;return contributed+Math.min(left,left*Math.min(daysInPeriod,days)/days)});
 const categories={personal:sum(rows.filter(x=>category(x.b)==='personal'&&x.b.category!=='debt')),business:sum(rows.filter(x=>category(x.b)==='business')),debt:sum(debt)};
 return {a,z,rows,overdue,legacyTotal,goal,income,categories};
}
function weekModel(){
 const p=periodModel('weekly'),now=today();
 const work=regularWorkdays().length,remainingDays=remainingWorkdays(now,p.z);
 const categories={...p.categories,personal:p.categories.personal+sum(p.overdue.filter(x=>category(x.b)==='personal')),business:p.categories.business+sum(p.overdue.filter(x=>category(x.b)==='business'))};
 const total=categories.personal+categories.business+categories.debt+p.legacyTotal+p.goal,remaining=Math.max(0,total-p.income);
 return {...p,rows:[...p.rows,...p.overdue],categories,work,remainingDays,total,remaining};
}
const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const weekdayIndex=d=>(date(d).getDay()+6)%7;
function regularWorkdays(){
 const saved=Array.isArray(data.workWeek)?[...new Set(data.workWeek.filter(d=>Number.isInteger(d)&&d>=0&&d<=6))]:[];
 return saved.length?saved.sort((a,b)=>a-b):Array.from({length:Math.max(1,Math.min(7,Math.floor(num(data.workDaysPerWeek)||6)))},(_,i)=>i);
}
function regularWorkdayLabel(regular=regularWorkdays()){
 return regular.length===1?weekdays[regular[0]]:regular.every((day,i)=>day===regular[0]+i)?weekdays[regular[0]]+' – '+weekdays[regular[regular.length-1]]:regular.map(day=>weekdays[day].slice(0,3)).join(', ');
}
function isWorkday(d,regular=regularWorkdays(),overrides=data.workDateOverrides||{}){
 return typeof overrides[d]==='boolean'?overrides[d]:regular.includes(weekdayIndex(d));
}
function remainingWorkdays(from,to,regular=regularWorkdays(),overrides=data.workDateOverrides||{}){
 let count=0;for(let d=from;d<=to;d=add(d,1))if(isWorkday(d,regular,overrides))count++;return count;
}
function openWorkSchedule(){
 const dialog=q('#workScheduleDialog'),regular=[...regularWorkdays()],overrides={...(data.workDateOverrides||{})};
 let month=today().slice(0,7);const weekdaysHost=dialog.querySelector('[data-schedule-weekdays]'),calendar=dialog.querySelector('[data-schedule-calendar]'),monthLabel=dialog.querySelector('[data-schedule-month]'),error=dialog.querySelector('[data-schedule-error]'),countSelect=dialog.querySelector('[data-schedule-regular-count]');
 function render(){
  countSelect.value=String(regular.length);dialog.querySelector('[data-schedule-regular-label]').textContent=regular.length+(regular.length===1?' day / week':' days / week');
  weekdaysHost.innerHTML=weekdays.map((name,i)=>'<button type="button" class="schedule-day '+(regular.includes(i)?'is-working':'is-off')+'" data-regular-day="'+i+'" aria-pressed="'+regular.includes(i)+'" aria-label="'+name+'">'+name.slice(0,3)+'</button>').join('');
  const first=month+'-01',d=date(first),last=billISO(new Date(d.getFullYear(),d.getMonth()+1,0,12));
  monthLabel.textContent=d.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  let cells=Array.from({length:weekdayIndex(first)},()=>'<span aria-hidden="true"></span>');
  for(let day=first;day<=last;day=add(day,1)){
   const work=isWorkday(day,regular,overrides),override=typeof overrides[day]==='boolean',label=date(day).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' — '+(work?'Working':'Day off')+(override?' (date override)':'');
   cells.push('<button type="button" class="schedule-day '+(work?'is-working':'is-off')+(override?' is-override':'')+(day===today()?' is-today':'')+'" data-schedule-date="'+day+'" aria-pressed="'+work+'" aria-label="'+esc(label)+'" title="'+esc(label)+'"'+(day===today()?' aria-current="date"':'')+'>'+Number(day.slice(-2))+'</button>');
  }
  calendar.innerHTML=cells.join('');
  dialog.querySelector('[data-schedule-count]').textContent=remainingWorkdays(first,last,regular,overrides)+' / '+Number(last.slice(-2));
 }
 function move(step){const d=date(month+'-01');d.setMonth(d.getMonth()+step);month=billISO(d).slice(0,7);render()}
 countSelect.onchange=()=>{const count=Math.max(1,Math.min(7,Number(countSelect.value)||regular.length));regular.sort((x,y)=>x-y);while(regular.length>count)regular.pop();for(let i=0;regular.length<count&&i<7;i++)if(!regular.includes(i))regular.push(i);error.textContent='';render()};
 dialog.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-schedule-prev'))move(-1);
  else if(b.hasAttribute('data-schedule-next'))move(1);
  else if(b.hasAttribute('data-schedule-today')){month=today().slice(0,7);render()}
  else if(b.hasAttribute('data-regular-day')){const i=+b.dataset.regularDay,idx=regular.indexOf(i);if(idx>=0&&regular.length===1){error.textContent='Select at least one regular working day. You can mark individual dates off below.';return}if(idx>=0)regular.splice(idx,1);else regular.push(i);error.textContent='';render()}
  else if(b.hasAttribute('data-schedule-date')){const day=b.dataset.scheduleDate,next=!isWorkday(day,regular,overrides);if(next===regular.includes(weekdayIndex(day)))delete overrides[day];else overrides[day]=next;render()}
  else if(b.hasAttribute('data-schedule-clear')){for(const day of Object.keys(overrides))if(day.startsWith(month+'-'))delete overrides[day];render()}
 };
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();data.workWeek=[...regular].sort((a,b)=>a-b);data.workDaysPerWeek=regular.length;data.workDateOverrides=overrides;dialog.close();changed();toast('Work schedule saved')};
 dialog.querySelector('details').open=false;error.textContent='';render();dialog.showModal();
}
// A balance adjustment establishes the actual cash on hand, without replaying past spending twice.
function cashLedger(asOf=today()){
 const dated=(d)=>typeof d==='string'&&d<=asOf&&/^\d{4}-\d{2}-\d{2}$/.test(d);
 let cents=0;const addCash=(v)=>{cents+=Math.round(num(v)*100)};
 for(const e of data.incomes||[])if(dated(e.date))addCash(e.amount);
 for(const b of data.bills||[]){
  for(const [d,paid] of Object.entries(b.paid||{}))if(paid&&dated(d))addCash(-billFullAmount(b,d));
  for(const records of Object.values(b.reimbursements||{}))for(const r of records)if(dated(r.date))addCash(r.amount);
 }
 for(const c of data.cards||[])for(const t of c.transactions||[])if(t.type==='payment'&&dated(t.date))addCash(-t.amount);
 for(const g of data.goals||[])for(const c of g.contributions||[])if(dated(c.date))addCash(-c.amount);
 return cents/100;
}
function availableFunds(){return data.fundsBalance&&Number.isFinite(data.fundsBalance.offset)?Math.round((data.fundsBalance.offset+cashLedger())*100)/100:null}
function monthTarget(p=periodModel('monthly')){
 const now=today(),work=regularWorkdays().length, weekEnd=add(monday(now),6), until=weekEnd<p.z?weekEnd:p.z;
 const monthDays=remainingWorkdays(now,p.z),weekDays=remainingWorkdays(now,until);
 const contributions=sum((data.goals||[]).flatMap(g=>g.contributions||[]).filter(c=>inRange(c.date,p.a,p.z)));
 const paidBills=sum(p.rows.filter(x=>x.paid)),unpaidBills=sum(p.rows.filter(x=>!x.paid))+sum(p.overdue),savingsLeft=Math.max(0,p.goal-contributions);
 const round=n=>Math.round(n*100)/100,remaining=round(unpaidBills+savingsLeft+p.legacyTotal),required=round(paidBills+contributions+remaining);
 const sharedAdvance=round(sum([...p.rows,...p.overdue].filter(x=>!x.paid&&x.b.category!=='debt'),x=>Math.max(0,billFullAmount(x.b,x.date)-x.amount)));
 const available=availableFunds(),incomeNeeded=round(Math.max(0,remaining+sharedAdvance-(available??0)));
 const daily=monthDays?Math.ceil(incomeNeeded/monthDays*100-1e-8)/100:null,weekNeeded=daily===null?null:round(Math.min(incomeNeeded,daily*weekDays));
 return {required,remaining,sharedAdvance,available,incomeNeeded,monthDays,weekDays,daily,weekNeeded,work};
}
const tile=(name,amount)=>'<div class="bill-tile"><small>'+name+'</small><strong>'+money(amount)+'</strong></div>';
const line=(name,amount,cls='')=>'<div class="finance-report-row"><span>'+name+'</span><strong class="'+cls+'">'+money(amount)+'</strong></div>';
const button=(label,action,index)=>'<button type="button" class="secondary" data-action="'+action+'" data-index="'+index+'">'+label+'</button>';
const item=(title,meta,actions='',cls='')=>'<div class="planner-item '+cls+'"><div><div class="planner-item-title">'+esc(title)+'</div><div class="planner-item-meta">'+meta+'</div></div><div class="planner-item-actions">'+actions+'</div></div>';
function renderLegacy(){const host=q('#financeLegacy'), list=legacy();if(!host)return;host.hidden=!list.length;if(!list.length){host.innerHTML='';return}host.innerHTML='<h3>Review existing planner expenses</h3><p class="finance-note">Move old entries to Bills. Exact name, amount and frequency matches are counted only once until reviewed. Nothing is deleted automatically.</p>'+list.map((x,i)=>{const b=match(x);return item(x.e.name,money(x.e.amount)+' · '+esc(x.kind==='once'?x.e.date:x.e.frequency)+(b?' · Possible duplicate (not added to target)':' · Still included in target'),'<div class="finance-legacy-actions">'+(b?button('Use matching bill','link',i):'')+button(b?'Keep separate bill':x.kind==='once'?'Move as paid bill':'Move to Bills','convert',i)+(!b?button('Already covered','archive',i):'')+'</div>')}).join('')}
let requestedPlanKey='',planTimer;
function refreshPlan(){const key=dashboardPlanKey();if(key===requestedPlanKey||window.dashboardPlan?.key===key||!(data.cards||[]).some(c=>balance(c)>.005))return;requestedPlanKey=key;clearTimeout(planTimer);planTimer=setTimeout(()=>{try{if(window.dashboardPlan?.key!==dashboardPlanKey())calculatePayoff()}catch(e){console.warn('Linked plan unavailable',e)}},80)}
function plannerRender(){
 if(!q('#plannerSummary'))return;
 refreshPlan();const w=weekModel(),selected=q('#plannerPeriod').value,p=periodModel(selected),m=monthTarget(selected==='monthly'?p:undefined);
 const stat=(label,value,detail='',extra='')=>'<div class="planner-stat planner-stat-compact"><small>'+label+'</small><strong>'+value+'</strong>'+(detail?'<span class="planner-target-detail">'+detail+'</span>':'')+extra+'</div>';
 q('#plannerSummary').innerHTML='<button type="button" class="planner-stat planner-stat-work" id="manageWorkSchedule" aria-label="Manage work schedule" title="Manage work schedule"><small>Work schedule</small><span class="schedule-card-main"><svg class="schedule-card-icon" width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg><strong>'+m.work+(m.work===1?' day':' days')+'</strong></span><span class="planner-target-detail schedule-card-caption">'+esc(regularWorkdayLabel())+'</span></button>'+stat('Monthly required',money(m.required))+stat('Remaining to cover',money(m.remaining))+stat('Available funds',m.available===null?'Not set':money(m.available),'','<button type="button" class="secondary" id="adjustFunds">'+(m.available===null?'Set balance':'Adjust balance')+'</button>')+stat('Income still needed',money(m.incomeNeeded),m.sharedAdvance?'Includes '+money(m.sharedAdvance)+' shared bill advances':'')+stat('Daily required income',m.daily===null?(m.incomeNeeded?'No workdays left':money(0)):money(m.daily),m.monthDays+' workdays left this month')+stat('Remaining this week',m.weekNeeded===null?(m.incomeNeeded?'—':money(0)):money(m.weekNeeded),m.weekDays+' workdays left this week');
 q('#adjustFunds').onclick=adjustFunds;q('#manageWorkSchedule').onclick=openWorkSchedule;const note=q('.planner-target-note');if(note)note.textContent=m.available===null?'Set your current available funds to track earnings and payments automatically. Until then, targets assume no available funds.':'Income targets use unpaid obligations plus shared bill advances, minus available funds. Only received reimbursements count as funds.';
 const range=p.a===p.z?p.a:p.a+' to '+p.z;
 q('#plannerPeriodRange').textContent=range;
 const billItem=x=>item(x.b.name,esc(x.displayDate||x.date)+' · '+(x.b.category==='debt'?'Debt':category(x.b)==='business'?'Business':'Personal')+' · '+money(x.amount)+(x.paid?'':x.date<today()?' · Overdue':x.estimated?' · Estimate':'')+billSharedDetails(x.b,x.date),x.paid?'<span class="finance-paid-sign">✓ Paid</span>':'');
 q('#expensesList').innerHTML='<div class="finance-summary">'+tile('Personal',p.categories.personal)+tile('Business',p.categories.business)+tile('Credit cards',p.categories.debt)+tile('Savings goal target',p.goal)+'</div>'+(p.legacyTotal?'<p class="finance-note">Existing planner expenses: '+money(p.legacyTotal)+'</p>':'')+(p.rows.map(billItem).join('')||'<div class="planner-empty">No linked bills in this period.</div>')+'<button class="secondary" type="button" id="plannerViewBills">View all bills</button>';
 q('#plannerViewBills').onclick=()=>document.querySelector('[data-tab="bills"]').click();
 const incomeRows=(data.incomes||[]).map((e,i)=>({e,i})).filter(({e})=>inRange(e.date,p.a,p.z)).sort((x,y)=>y.e.date.localeCompare(x.e.date));
 q('#oneTimeExpensesList').innerHTML=(incomeRows.map(({e,i})=>item(e.source,esc(e.date)+' · '+money(e.amount)+(e.note?' · '+esc(e.note):''),button('Edit','incomeEdit',i)+button('Delete','incomeDelete',i))).join('')||'<div class="planner-empty">No income recorded in this period.</div>')+'<div class="planner-income-total"><span>Total income received</span><strong>'+money(p.income)+'</strong></div>';
 q('#goalsList').innerHTML=(data.goals||[]).map((g,i)=>{const pct=num(g.target)?Math.min(100,num(g.current)/num(g.target)*100):0;return item(g.name,money(g.current)+' of '+money(g.target)+' · '+esc(g.deadline||'')+'<div class="goal-progress"><span style="width:'+pct+'%"></span></div>'+((g.contributions||[]).length?'<details class="finance-goal-history"><summary>Contribution history</summary>'+g.contributions.map((c,j)=>line(esc(c.date),c.amount)+button('Undo','contrib:'+i,j)).join('')+'</details>':''),button('Add savings','contribute',i)+button('Edit','goalEdit',i)+button('Delete','goalDelete',i))}).join('')||'<div class="planner-empty">No goals yet.</div>';
 renderLegacy();
 const dash=q('#dashboardFinance');if(dash)dash.innerHTML='<h3>Income &amp; bills · This week</h3><div class="finance-summary">'+tile('Income received',w.income)+tile('Personal bills',w.categories.personal)+tile('Business bills',w.categories.business)+tile('Debt payments',w.categories.debt)+(m.weekNeeded===null&&m.incomeNeeded>0?'<div class="bill-tile"><small>Remaining income target this week</small><strong>—</strong></div>':tile('Remaining income target this week',m.weekNeeded??0))+'</div><button class="secondary" type="button" id="dashboardPlannerLink">Income Planner</button>';
 q('#dashboardPlannerLink')?.addEventListener('click',()=>document.querySelector('[data-tab="planner"]').click());
}
window.renderPlanner=plannerRender;
function modal(title,html,save){q('#modalTitle').textContent=title;q('#modalForm').innerHTML=html+'<div class="form-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button class="primary">Save</button></div>';q('#modal').classList.remove('hidden');q('#modalForm').onsubmit=e=>{e.preventDefault();save(new FormData(e.target));closeModal();changed()}}
const field=(label,name,value='',type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(String(value))+'" '+extra+'></label>';
function adjustFunds(){const available=availableFunds();modal(available===null?'Set available funds':'Adjust available funds','<p class="muted">Enter the money you have available right now to cover bills, including any reimbursements already received. Existing income and payments are already reflected in this starting point. Future edits and new records will adjust it automatically.</p>'+field('Available funds now','amount',available??'','number','step=".01" required'),f=>{const value=Number(f.get('amount'));if(Number.isFinite(value))data.fundsBalance={offset:Math.round((value-cashLedger())*100)/100,date:today()}})}
function income(i=-1){const e=data.incomes?.[i]||{};modal(i<0?'Add income':'Edit income','<label>Source<select name="source">'+['Uber','Lyft','Limousine','Other'].map(x=>'<option '+(e.source===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('Amount','amount',e.amount??'','number','min="0.01" step=".01" required')+field('Date received','date',e.date||today(),'date','required')+field('Note','note',e.note||''),f=>{const v={source:String(f.get('source')),amount:num(f.get('amount')),date:String(f.get('date')),note:String(f.get('note'))};data.incomes??=[];if(i<0)data.incomes.push(v);else data.incomes[i]=v})}
function goal(i=-1){const g=data.goals?.[i]||{};modal(i<0?'Add savings goal':'Edit savings goal',field('Name','name',g.name||'','text','required')+field('Target amount','target',g.target??'','number','min="0.01" step=".01" required')+field('Already saved','current',g.current??0,'number','min="0" step=".01" required')+field('Target date','deadline',g.deadline||today(),'date','required'),f=>{const v={...g,id:g.id||uid('goal'),name:String(f.get('name')),target:num(f.get('target')),current:num(f.get('current')),deadline:String(f.get('deadline'))};data.goals??=[];if(i<0)data.goals.push(v);else data.goals[i]=v})}
function contribute(i){const g=data.goals[i];modal('Add savings to '+g.name,field('Contribution','amount','','number','min=".01" step=".01" required')+field('Date','date',today(),'date','required'),f=>{const amount=num(f.get('amount'));g.current=Math.round((num(g.current)+amount)*100)/100;g.contributions??=[];g.contributions.push({amount,date:String(f.get('date'))})})}
function archive(x,b){data.legacyExpenseArchive??=[];data.legacyExpenseArchive.push({kind:x.kind,entry:{...x.e},billId:b?.id||null,reason:b?'linked bill':'confirmed already covered'});const k=x.kind==='once'?'oneTimeExpenses':'expenses';data[k]=data[k].filter(e=>e!==x.e)}
function action(e){const b=e.target.closest('[data-action]');if(!b)return;const i=+b.dataset.index,a=b.dataset.action;
 if(a==='incomeEdit')income(i);else if(a==='incomeDelete'){if(confirm('Delete this income record?')){data.incomes.splice(i,1);changed()}}
 else if(a==='goalEdit')goal(i);else if(a==='goalDelete'){if(confirm('Delete this goal and contribution history?')){data.goals.splice(i,1);changed()}}
 else if(a==='contribute')contribute(i);else if(a.startsWith('contrib:')){const g=data.goals[+a.split(':')[1]],c=g.contributions[i];if(confirm('Undo this savings contribution?')){g.current=Math.max(0,num(g.current)-num(c.amount));g.contributions.splice(i,1);changed()}}
 else if(a==='archive'){const x=legacy()[i];if(x&&confirm('Archive this legacy expense only if it is already covered by another bill or the credit card payoff plan. It will no longer count toward the target. Continue?')){archive(x,null);changed()}}
 else if(a==='link'){const x=legacy()[i],m=match(x);if(m&&confirm('Use the existing matching bill? The old entry will be archived.')){archive(x,m);changed()}}
 else if(a==='convert'){const x=legacy()[i];if(!x)return;openBill(-1,{name:x.e.name,amount:x.e.amount,start:x.kind==='once'?x.e.date:today(),frequency:x.kind==='once'?'once':x.e.frequency,onSave(b){if(x.kind==='once'&&b.start===x.e.date&&b.frequency==='once'){b.paid[b.start]=true;b.actual[b.start]=b.amount;b.paidDates={[b.start]:b.start}}archive(x,b)}})}
}
function init(){q('#addExpenseBtn').onclick=()=>openBill();q('#addGoalBtn').onclick=()=>goal();q('#addOneTimeBtn').onclick=()=>income();q('#billCategoryFilter').onchange=renderBills;q('#plannerPeriod').onchange=plannerRender;q('#planner').addEventListener('click',action);renderBills();plannerRender()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.addEventListener('plannerrefresh',plannerRender);
})();
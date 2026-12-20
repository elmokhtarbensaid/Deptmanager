(()=>{
const q=s=>document.querySelector(s), today=()=>billISO(new Date()), num=x=>Number.isFinite(Number(x))?Number(x):0, cents=x=>Math.round((num(x)+Number.EPSILON)*100), dollars=x=>x/100, round=x=>dollars(cents(x)), sum=(a,f=x=>x.amount)=>dollars(a.reduce((s,x)=>s+cents(f(x)),0));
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
// When the detailed projection is unavailable, the aggregate budget is
// provisional. Still cover any current-cycle minimum that falls before it.
function addFallbackMinimums(out,cards,from,to,now){
 const cycles=cards.map(c=>payoffCurrentCycle(c)).filter(c=>c&&!c.satisfied&&c.remaining>0).sort((a,b)=>a.due-b.due);
 let required=0;
 for(const cycle of cycles){
  const d=billISO(cycle.due),due=d<now?now:d;required=round(required+cycle.remaining);
  const covered=sum(out.filter(x=>!x.paid&&x.date<=due));
  const gap=round(Math.max(0,required-covered));
  if(gap>0&&inRange(due,from,to))out.push({b:{name:'Additional minimum payment needed',category:'debt'},date:due,amount:gap,paid:false,estimated:true});
 }
 return out;
}
function debtBills(from,to){
 const actual=paymentRows(), out=weeklyPaymentRows(actual,from,to), now=today(), frequency=q('#payoffFrequency').value, cards=(data.cards||[]).filter(c=>balance(c)>0.005);
 if(!cards.length||to<now)return out;
 if(window.dashboardPlan?.key===dashboardPlanKey()&&Array.isArray(window.payoffMinimumSchedule)){const byDate=new Map();for(const r of window.payoffMinimumSchedule){const due=r.date<now?now:r.date;if(inRange(due,from,to))byDate.set(due,round((byDate.get(due)||0)+num(r.payment)))}for(const [date,amount] of byDate)if(amount>.005)out.push({b:{name:'Credit card payment plan',category:'debt'},date,amount,paid:false,estimated:true});for(const c of cards){const cycle=payoffCurrentCycle(c);if(!cycle||cycle.satisfied)continue;const due=billISO(cycle.due),covered=sum(window.payoffMinimumSchedule.filter(r=>String(r.cardId)===String(c.id)&&r.date<=due),r=>r.payment),extra=round(Math.max(0,cycle.remaining-covered)),date=due<now?now:due;if(extra>0&&inRange(date,from,to))out.push({b:{name:c.name+' additional minimum',category:'debt'},date,amount:extra,paid:false,estimated:true})}return out}
 const min=sum(cards,c=>cardMinimum(c)), base=num(q('#customPayment').value)||(frequency==='weekly'?min*12/52:min);
 if(base<=0)return addFallbackMinimums(out,cards,from,to,now);
 let start=q('#firstPaymentDate').value;
 if(!start){const days=cards.map(c=>+c.dueDay).filter(d=>d>=1&&d<=31);const day=days.length?Math.min(...days):date(now).getDate();const d=date(now);const due=(m)=>billISO(new Date(d.getFullYear(),d.getMonth()+m,Math.min(day,new Date(d.getFullYear(),d.getMonth()+m+1,0).getDate()),12));start=due(0)>=now?due(0):due(1)}
 let cursor=start, n=1, remaining=sum(cards,c=>balance(c));
 const next=(s,i)=>{if(frequency==='weekly')return add(s,7);const d=date(start),m=new Date(d.getFullYear(),d.getMonth()+i,1,12);m.setDate(Math.min(d.getDate(),new Date(m.getFullYear(),m.getMonth()+1,0).getDate()));return billISO(m)};
 while(cursor<=to&&n<5200&&remaining>0.005){const end=next(cursor,n);if(end>now){const paid=sum(actual.filter(x=>x.date>=cursor&&x.date<end));const planned=Math.max(0,num(payoffBudget(frequency,n,base))-paid), amount=Math.min(remaining,planned);const due=cursor<now?now:cursor;if(amount>0.005&&inRange(due,from,to))out.push({b:{name:'Credit card payment budget',category:'debt'},date:due,amount,paid:false,estimated:true});remaining-=amount}cursor=end;n++}
 return addFallbackMinimums(out,cards,from,to,now);
}
window.debtBills=debtBills;
function legacy(){return [...(data.expenses||[]).map(e=>({e,kind:'recurring'})),...(data.oneTimeExpenses||[]).map(e=>({e,kind:'once'}))]}
function match({e,kind}){return (data.bills||[]).find(b=>String(b.name).trim().toLowerCase()===String(e.name).trim().toLowerCase()&&[b.amount,b.recurringRateBase?.amount,...Object.values(b.recurringRates||{}).map(r=>r.amount)].some(v=>v!=null&&Math.abs(num(v)-num(e.amount))<.005)&&b.frequency===(kind==='once'?'once':e.frequency)&&(kind!=='once'||b.start===e.date))}
function periodDays(a,z){return Math.round((date(z)-date(a))/86400000)+1}
function legacyAmount(a,z){const start=a>today()?a:today();const days=Math.max(0,periodDays(start,z));return sum(legacy().filter(x=>!match(x)),({e,kind})=>kind==='once'?(inRange(e.date,a,z)?e.amount:0):num(e.amount)*(e.frequency==='daily'?days:e.frequency==='weekly'?days/7:days/30.4375))}
// All views share these date, cash and obligation rules. A bill's own share
// is a budget expense; its full amount is the cash leaving the account.
function paidOn(b,d){return billCashDate(b,d)}
function isCashPaid(x,now=today()){return x.paid&&(x.b.category==='debt'||paidOn(x.b,billKey(x))<=now)}
function paidRow(x,now=today()){return {...x,paid:isCashPaid(x,now)}}
function receipts(b,d,asOf=today()){return sum((b.reimbursements?.[d]||[]).filter(r=>r.date<=asOf))}
function goalSaved(g,now=today()){return Math.max(0,round(num(g.current)-sum((g.contributions||[]).filter(c=>c.date>now))))}
// Reconstruct the amount that was due before this period's first contribution.
// Contributions then fulfill that target dollar-for-dollar, instead of
// recalculating a fresh target against the smaller savings balance.
function goalPeriodRemaining(g,a,z,now=today()){
 const saved=cents(goalSaved(g,now)),target=Math.max(0,cents(g.target)),left=Math.max(0,target-saved);
 if(!left||z<now)return 0;
 const records=(g.contributions||[]).filter(c=>inRange(c.date,a,z)&&c.date<=now&&num(c.amount)>0).sort((x,y)=>x.date.localeCompare(y.date));
 const credited=Math.min(saved,cents(sum(records)));
 const anchor=records.length?records[0].date:now, start=a>anchor?a:anchor;
 const deadline=g.deadline&&g.deadline>anchor?g.deadline:anchor, end=z<deadline?z:deadline;
 if(start>end)return 0;
 const baseline=Math.max(0,target-(saved-credited));
 const planned=Math.ceil(baseline*periodDays(start,end)/periodDays(anchor,deadline));
 return dollars(Math.min(left,Math.max(0,planned-credited)));
}
function goalWeekRemaining(g,now=today()){
 const [a,z]=bounds('weekly',now);
 const records=(g.contributions||[]).filter(c=>inRange(c.date,a,z)&&c.date<=now&&num(c.amount)>0).sort((x,y)=>x.date.localeCompare(y.date));
 const saved=cents(goalSaved(g,now)),credited=Math.min(saved,cents(sum(records))),anchor=records.length?records[0].date:now;
 // Calculate the weekly and month-end limits before the week's first
 // contribution, so the limit itself cannot reset after paying it.
 const base={...g,current:dollars(saved-credited),contributions:(g.contributions||[]).filter(c=>c.date<anchor)};
 const [ma,mz]=bounds('monthly',anchor),week=goalPeriodRemaining(base,a,z,anchor),month=goalPeriodRemaining(base,ma,mz,anchor);
 const next=z>mz?goalPeriodRemaining(base,add(mz,1),z,anchor):0;
 const withinMonth=Math.min(week,round(month+next));
 const planned=z>=mz?Math.max(month,withinMonth):withinMonth;
 return dollars(Math.min(Math.max(0,cents(g.target)-saved),Math.max(0,cents(planned)-credited)));
}
function goalPortion(g,a,z,now=today()){
 const [wa,wz]=bounds('weekly',now);
 if(a===wa&&z===wz)return goalWeekRemaining(g,now);
 if(a===now&&z===now){
  const [,mz]=bounds('monthly',now),deadline=g.deadline&&g.deadline>now?g.deadline:now;
  const end=[wz,mz,deadline].sort()[0],week=goalWeekRemaining(g,now);
  const throughMonth=Math.min(week,goalPeriodRemaining(g,bounds('monthly',now)[0],mz,now));
  return dollars(Math.ceil(cents(throughMonth)/Math.max(1,periodDays(now,end))));
 }
 return goalPeriodRemaining(g,a,z,now);
}
function periodModel(type){
 const now=today(),[a,z]=bounds(type);
 const due=billRows(a,z).map(x=>paidRow(x,now)),debt=debtBills(a,z);
 const rows=[...due,...debt].sort((x,y)=>x.date.localeCompare(y.date));
 const overdue=billRows('0001-01-01',add(a,-1)).map(x=>paidRow(x,now)).filter(x=>!x.paid);
 const legacyTotal=legacyAmount(a,z),income=sum((data.incomes||[]).filter(x=>inRange(x.date,a,z)&&x.date<=now));
 const contributed=sum((data.goals||[]).flatMap(g=>g.contributions||[]).filter(c=>inRange(c.date,a,z)&&c.date<=now));
 const savingsLeft=sum(data.goals||[],g=>goalPortion(g,a,z,now)),goal=round(contributed+savingsLeft);
 const categories={personal:sum(rows.filter(x=>category(x.b)==='personal'&&x.b.category!=='debt')),business:sum(rows.filter(x=>category(x.b)==='business')),debt:sum(debt)};
 return {a,z,rows,overdue,legacyTotal,goal,contributed,savingsLeft,income,categories};
}
function weekModel(){
 const p=periodModel('weekly'),now=today();
 return {...p,work:regularWorkdays().length,remainingDays:remainingWorkdays(now,p.z)};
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
// Manual cash is independent of payment, reimbursement, income and savings records.
function cashLedgerBreakdown(asOf=today()){return legacyFundsLedger(data,asOf)}
function cashLedger(asOf=today()){return cashLedgerBreakdown(asOf).net}
function availableFunds(){const amount=data.fundsBalance?.manualAmount;return Number.isFinite(amount)?round(amount):null}
function setManualFunds(value,asOf=today()){
 if(typeof value==='string'&&!value.trim()||!Number.isFinite(Number(value))||value==null)return false;
 data.fundsBalance={manualAmount:round(Number(value)),date:asOf};return true;
}
function reservedReimbursements(now=today()){
 return sum(data.bills||[],b=>sum(Object.keys(b.reimbursements||{}),d=>{
  if(b.paid?.[d]&&paidOn(b,d)<=now)return 0;
  return Math.max(0,Math.min(receipts(b,d,now),round(billFullAmount(b,d)-billAmount(b,d))));
 }));
}
function periodCoverage(p,available=availableFunds(),reserved=reservedReimbursements()){
 const unpaid=[...p.rows.filter(x=>!x.paid),...p.overdue], normal=unpaid.filter(x=>x.b.category!=='debt');
 const unpaidBills=sum(unpaid),paidBills=sum(p.rows.filter(x=>x.paid));
 const sharedAdvance=sum(normal,x=>Math.max(0,round(billFullAmount(x.b,billKey(x))-x.amount)));
 // Received reimbursements are already in cash. Reserve receipts for bills
 // outside this horizon, not again for the bills whose full cost is included.
 const allocated=sum(normal,x=>Math.max(0,Math.min(receipts(x.b,billKey(x)),round(billFullAmount(x.b,billKey(x))-x.amount))));
 const outside=Math.max(0,round(reserved-allocated)),cash=available??0;
 const usable=round(cash-Math.min(Math.max(cash,0),outside));
 const remaining=round(unpaidBills+p.savingsLeft+p.legacyTotal);
 const required=round(paidBills+p.contributed+remaining);
 const billsGross=round(unpaidBills+sharedAdvance+p.legacyTotal);
 const billsGap=round(Math.max(0,billsGross-usable));
 const incomeNeeded=round(Math.max(0,billsGross+p.savingsLeft-usable));
 return {required,remaining,sharedAdvance,reserved,allocated,available,usable,billsGross,billsGap,incomeNeeded,savingsLeft:p.savingsLeft};
}
// Funding deadlines are one calendar day before due dates. Include at least
// the coming seven days and the next month's first day, even at week/month end.
function fundingDeadlines(p,w,available,reserved,now=today()){
 const end=[add(now,7),add(p.z,1),add(w.z,1)].sort().pop();
 const unpaid=[...billRows('0001-01-01',end).map(x=>paidRow(x,now)),...debtBills(now,end)].filter(x=>!x.paid);
 const missed=add(now,-1),dates=[...new Set(unpaid.map(x=>{const d=add(x.date,-1);return d<missed?missed:d}))].sort();
 const max=maximumDailyIncome(),points=[];
 for(const deadline of dates){
  const due=add(deadline,1),rows=unpaid.filter(x=>x.date<=due);
  const coverage=periodCoverage({rows,overdue:[],savingsLeft:0,legacyTotal:0},available,reserved);
  const workdays=deadline<now?0:remainingWorkdays(now,deadline),need=coverage.billsGap;
  const earnings=max===null?null:round(max*workdays);
  points.push({deadline,due,workdays,need,gross:coverage.billsGross,usable:coverage.usable,earnings,shortage:earnings===null?null:round(Math.max(0,need-earnings)),bills:unpaid.filter(x=>deadline===missed?x.date<=due:x.date===due).map(x=>x.b.name)});
 }
 return points;
}
function maximumDailyIncome(){const v=data.maximumDailyIncome;return Number.isFinite(v)&&v>=0?round(v):null}
function setMaximumDailyIncome(value){if(value==null||String(value).trim()===''){delete data.maximumDailyIncome;return true}const v=Number(value);if(!Number.isFinite(v)||v<0)return false;data.maximumDailyIncome=round(v);return true}
function monthTarget(p=periodModel('monthly'),w=weekModel()){
 const now=today(),work=regularWorkdays().length,weekEnd=w.z,until=weekEnd<p.z?weekEnd:p.z;
 const monthDays=remainingWorkdays(now,p.z),weekDays=remainingWorkdays(now,weekEnd),monthWeekDays=remainingWorkdays(now,until);
 const available=availableFunds(),reserved=reservedReimbursements(),monthly=periodCoverage(p,available,reserved),weekly=periodCoverage(w,available,reserved);
 const pace=monthDays?Math.ceil(cents(monthly.incomeNeeded)/monthDays):null;
 const paceWeek=pace===null?(weekEnd>=p.z?monthly.incomeNeeded:0):dollars(Math.min(cents(monthly.incomeNeeded),pace*monthWeekDays));
 const baseWeek=Math.max(paceWeek,weekly.incomeNeeded),points=fundingDeadlines(p,w,available,reserved,now);
 let weekNeeded=baseWeek,rate=weekDays?Math.ceil(cents(baseWeek)/weekDays):(pace??0);
 for(const x of points){
  if(x.need<=0)continue;
  const r=Math.ceil(cents(x.need)/Math.max(1,x.workdays));
  rate=Math.max(rate,r);
  // If the deadline falls this week, its entire gap must be funded.
  // Later deadlines contribute only the portion needed during this week.
  const allocation=x.deadline<=weekEnd?cents(x.need):Math.min(cents(x.need),r*weekDays);
  weekNeeded=Math.max(weekNeeded,dollars(allocation));
 }
 const daily=weekDays||rate>0?dollars(Math.max(rate,weekDays?Math.ceil(cents(weekNeeded)/weekDays):0)):pace===null?null:dollars(pace);
 const baselineDaily=weekDays?dollars(Math.ceil(cents(baseWeek)/weekDays)):pace===null?0:dollars(pace);
 const firstGap=points.find(x=>x.need>round(baselineDaily*x.workdays)+.005);
 const timingGap=firstGap?{due:firstGap.due,deadline:firstGap.deadline,amount:round(firstGap.need-baselineDaily*firstGap.workdays)}:null;
 const maxDaily=maximumDailyIncome(),expectedShortage=points.find(x=>x.shortage>.005)||null;
 return {...monthly,timingGap,monthlyDaily:pace===null?null:dollars(pace),weekDays,monthDays,daily,weekNeeded,weekCoverage:weekly,paceWeek,work,maxDaily,expectedShortage};

}
const tile=(name,amount)=>'<div class="bill-tile"><small>'+name+'</small><strong>'+money(amount)+'</strong></div>';
const line=(name,amount,cls='')=>'<div class="finance-report-row"><span>'+name+'</span><strong class="'+cls+'">'+money(amount)+'</strong></div>';
const button=(label,action,index)=>'<button type="button" class="secondary" data-action="'+action+'" data-index="'+index+'">'+label+'</button>';
const item=(title,meta,actions='',cls='')=>'<div class="planner-item '+cls+'"><div><div class="planner-item-title">'+esc(title)+'</div><div class="planner-item-meta">'+meta+'</div></div><div class="planner-item-actions">'+actions+'</div></div>';
function renderLegacy(){const host=q('#financeLegacy'), list=legacy();if(!host)return;host.hidden=!list.length;if(!list.length){host.innerHTML='';return}host.innerHTML='<h3>Review existing planner expenses</h3><p class="finance-note">Move old entries to Bills. Exact name, amount and frequency matches are counted only once until reviewed. Nothing is deleted automatically.</p>'+list.map((x,i)=>{const b=match(x);return item(x.e.name,money(x.e.amount)+' · '+esc(x.kind==='once'?x.e.date:x.e.frequency)+(b?' · Possible duplicate (not added to target)':' · Still included in target'),'<div class="finance-legacy-actions">'+(b?button('Use matching bill','link',i):'')+button(b?'Keep separate bill':x.kind==='once'?'Move as paid bill':'Move to Bills','convert',i)+(!b?button('Already covered','archive',i):'')+'</div>')}).join('')}
let requestedPlanKey='',planTimer;
function refreshPlan(){const key=dashboardPlanKey();if(key===requestedPlanKey||window.dashboardPlan?.key===key||!(data.cards||[]).some(c=>balance(c)>.005))return;requestedPlanKey=key;clearTimeout(planTimer);planTimer=setTimeout(()=>{try{if(window.dashboardPlan?.key!==dashboardPlanKey())calculatePayoff()}catch(e){console.warn('Linked plan unavailable',e)}},80)}
function plannerExplanations(m){
 const days=(n,period)=>n+' workday'+(n===1?'':'s')+' left this '+period+'.';
 const week=days(m.weekDays,'week'),month=days(m.monthDays,'month');
 const cash=m.available===null?'No balance entered; targets use $0.':'Balance: '+money(m.available)+(m.reserved>0?' · Reserved: '+money(m.reserved)+' · Usable: '+money(m.usable):'')+'.'+(data.fundsBalance?.date?' Last updated '+data.fundsBalance.date+'.':'');
 const timing=m.timingGap?'\nFunds needed by '+m.timingGap.deadline+' for bills due '+m.timingGap.due+'.':'';
 const daily=m.weekDays?'Income needed per remaining workday, adjusted for upcoming funding deadlines.':m.monthDays?'No workdays left this week; showing the required income pace.':'No scheduled workdays remain this month.';
 return {
  work:['Work schedule','Regular schedule: '+regularWorkdayLabel()+' · '+m.work+' workday'+(m.work===1?'':'s')+' per week.\n'+week+' '+month],
  monthly:['Monthly required','Total bills and savings for this month, including overdue bills.\nCovered: '+money(round(m.required-m.remaining))+' · Remaining: '+money(m.remaining)+'.'],
  remaining:['Remaining to cover','Unpaid bills (your share), planned card payments and remaining savings before using available funds.'],
  funds:['Available funds','Your manually entered bank balance. Recording income, bills, reimbursements or savings does not change it.\n'+cash],
  income:['Income still needed','Additional income needed after usable funds, including the full cost of unpaid shared bills.\n'+month+(m.sharedAdvance>0?'\nOthers’ share: '+money(m.sharedAdvance)+'.':'')],
  daily:['Daily required income',daily+'\n'+week+(!m.weekDays&&m.monthDays?' '+month:'')],
  weekly:['Remaining this week','Income needed this week, including bills that must be funded before their due date.\n'+week+'\nBills gap: '+money(m.weekCoverage.billsGap)+' · Savings left: '+money(m.weekCoverage.savingsLeft)+'.'+timing],
  maximum:['Maximum daily income','Your realistic income limit per scheduled workday. Tap the card to edit or leave it blank to disable shortage forecasts.'],
  shortage:['Expected shortage',m.maxDaily===null?'Set maximum daily income to forecast payment shortages.':!m.expectedShortage?'No projected payment shortage within the forecast period.':(()=>{const x=m.expectedShortage;return 'Funds needed by '+x.deadline+' (bills due '+x.due+').\n'+x.bills.slice(0,3).join(', ')+(x.bills.length>3?' and '+(x.bills.length-3)+' more':'')+'\nTotal bills through deadline: '+money(x.gross)+'\nUsable funds: '+money(x.usable)+'\nExpected earnings: '+money(x.earnings)+' ('+x.workdays+' workdays)\nExpected shortage: '+money(x.shortage)})()]
 };
}
function openPlannerInfo(key,m){
 const content=plannerExplanations(m)[key],dialog=q('#plannerInfoDialog');if(!content||!dialog)return;
 q('#plannerInfoTitle').textContent=content[0];q('#plannerInfoText').textContent=content[1];dialog.showModal();
}
// Dashboard is a read-only view of existing planner, bill and payoff records.
function dashboardMonthlyActivity(now=today()){
 const [from]=bounds('monthly',now),within=d=>billDateValid(d)&&inRange(d,from,now);
 const out={income:sum((data.incomes||[]).filter(e=>within(e.date))),reimbursements:0,personal:0,business:0,debt:sum(paymentRows().filter(x=>within(x.date))),savings:sum((data.goals||[]).flatMap(g=>g.contributions||[]).filter(c=>within(c.date))),inferred:0};
 for(const b of data.bills||[]){
  for(const [key,paid] of Object.entries(b.paid||{})){
   if(!paid||!within(billCashDate(b,key)))continue;
   const cat=b.category==='business'?'business':'personal';
   out[cat]=round(out[cat]+billCashAmount(b,key));
   if(b.cashPaidSources?.[key]==='inferred'||!billDateValid(b.cashPaidDates?.[key])||b.cashPaidAmounts?.[key]==null)out.inferred++;
  }
  for(const records of Object.values(b.reimbursements||{}))out.reimbursements=round(out.reimbursements+sum(records.filter(r=>within(r.date))));
 }
 out.total=round(out.personal+out.business+out.debt+out.savings);
 out.net=round(out.income+out.reimbursements-out.total);
 return out;
}
function dashboardUpcoming(w,now=today()){
 const end=add(now,6),overdue=[...w.overdue,...w.rows.filter(x=>x.b.category!=='debt'&&!x.paid&&x.date<now)];
 const full=x=>x.b.category==='debt'?x.amount:billFullAmount(x.b,billKey(x));
 const dueThisWeek=sum(w.rows.filter(x=>!x.paid&&x.date>=now),full);
 const outstanding=[...billRows(now,end).map(x=>paidRow(x,now)),...debtBills(now,end)].filter(x=>!x.paid);
 const schedule=window.dashboardPlan?.key===dashboardPlanKey()?window.payoffMinimumSchedule:null;
 // debtBills already reconciles planned payments against minimums.
 // Expand its aggregate plan rows into cards, without adding another obligation.
 const rows=[...overdue,...outstanding].flatMap(x=>{
  if(x.b.category==='debt'&&x.b.name==='Credit card payment plan'&&Array.isArray(schedule)){
   const split=schedule.filter(r=>(r.date<now?now:r.date)===x.date&&num(r.payment)>0);
   if(split.length&&cents(sum(split,r=>r.payment))===cents(x.amount))return split.map(r=>({...x,b:{name:((data.cards||[]).find(c=>String(c.id)===String(r.cardId))?.name||'Credit card')+' payment',category:'debt'},amount:num(r.payment)}));
  }
  return [x];
 }).sort((a,b)=>a.date.localeCompare(b.date));
 return {dueThisWeek,overdue:sum(overdue,full),rows:rows.map(x=>({name:x.b.name,date:x.date,category:x.b.category==='debt'?'Debt':x.b.category==='business'?'Business':'Personal',amount:full(x),estimated:x.estimated,overdue:x.date<now}))};
}
function renderFinanceDashboard(m,w){
 const host=q('#dashboardFinance');if(!host)return;
 const now=today(),cards=data.cards||[],up=dashboardUpcoming(w,now),activity=dashboardMonthlyActivity(now);
 const collapsed=new Set(Array.from(host.querySelectorAll?.('details[data-dash-section]:not([open])')||[],el=>el.dataset.dashSection));
 const section=(key,title,body)=>'<details class="finance-dash-section" data-dash-section="'+key+'"'+(collapsed.has(key)?'':' open')+'><summary>'+title+'</summary><div class="finance-dash-body">'+body+'</div></details>';
 const metric=(label,value,cls='')=>'<div class="finance-dash-metric"><small>'+label+'</small><strong class="'+cls+'">'+value+'</strong></div>';
 const moneyMetric=(label,value,cls='')=>metric(label,money(value),cls);
 const row=(label,value,meta='',cls='')=>'<div class="finance-dash-row"><div><strong>'+esc(label)+'</strong>'+(meta?'<small>'+esc(meta)+'</small>':'')+'</div><strong class="'+cls+'">'+money(value)+'</strong></div>';
 const dateLabel=d=>date(d).toLocaleDateString('en-US',{month:'short',day:'numeric'});
 const link=(tab,label)=>'<button type="button" class="secondary finance-dash-link" data-dash-tab="'+tab+'">'+label+'</button>';
 const progress=(value,cls='')=>'<div class="finance-dash-track"><span class="'+cls+'" style="width:'+Math.max(0,Math.min(100,value))+'%"></span></div>';
 const limit=sum(cards,c=>c.creditLimit),debt=sum(cards,c=>balance(c)),util=limit?debt/limit*100:0,credit=sum(cards,c=>Math.max(0,num(c.creditLimit)-balance(c)));
 const creditBody='<div class="finance-dash-metrics four">'+moneyMetric('Credit limit',limit)+moneyMetric('Total debt',debt,'finance-dash-red')+moneyMetric('Available credit',credit,'finance-dash-green')+moneyMetric('Monthly minimums',sum(cards,c=>cardMinimum(c)))+'</div><div class="finance-dash-util"><span>Credit utilization</span><strong>'+ (limit?util.toFixed(1)+'%':'—')+'</strong></div>'+progress(util,util>=70?'danger':util>=30?'warn':'')+link('cards','View credit cards');
 const paymentMeta=r=>r.category+(r.overdue?' · Overdue':'')+(r.estimated?' · Estimated':'');
 const paymentList=up.rows.length?'<table class="finance-dash-payments"><thead><tr><th scope="col">Bill</th><th scope="col">Due date</th><th scope="col">Category</th><th scope="col">Amount</th></tr></thead><tbody>'+up.rows.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong></td><td>'+esc(dateLabel(r.date))+'</td><td>'+esc(paymentMeta(r))+'</td><td class="'+(r.overdue?'finance-dash-red':'')+'"><strong>'+money(r.amount)+'</strong></td></tr>').join('')+'</tbody></table><div class="finance-dash-payment-list">'+up.rows.map(r=>row(r.name,r.amount,dateLabel(r.date)+' · '+paymentMeta(r),r.overdue?'finance-dash-red':'')).join('')+'</div>':'<p>No unpaid payments due in the next 7 days.</p>';
 const upcomingBody='<div class="finance-dash-metrics two">'+moneyMetric('Due this week',up.dueThisWeek)+moneyMetric('Overdue bills',up.overdue,up.overdue>0?'finance-dash-red':'')+'</div><h4>Upcoming payments · Next 7 days</h4>'+paymentList+link('bills','View bills');
 const current=window.dashboardPlan?.key===dashboardPlanKey()?window.dashboardPlan.current:null;
 const planBody=current?(()=>{
  const pct=current.budget>0?100*current.actual/current.budget:null,frequency=current.frequency||q('#payoffFrequency').value;
  const dateText=current.start?dateLabel(current.start)+' · '+(frequency==='weekly'?'Weekly':'Monthly')+' plan':(frequency==='weekly'?'Weekly':'Monthly')+' plan';
  const entries=[...(current.recorded||[]).map(r=>({...r,recorded:true})),...current.rows.map(r=>({...r,recorded:false,amount:r.payment}))].sort((a,b)=>a.date.localeCompare(b.date));
  return '<p class="finance-dash-period">'+esc(dateText)+'</p><div class="finance-dash-metrics three">'+moneyMetric('Budget',current.budget)+moneyMetric('Paid',current.actual,'finance-dash-green')+moneyMetric('Remaining',Math.max(0,round(current.budget-current.actual)),'finance-dash-blue')+'</div>'+(pct===null?'':progress(pct)+'<small class="finance-dash-note">'+pct.toFixed(1)+'% of budget paid</small>')+'<h4>Payments</h4>'+(entries.length?entries.map(r=>row(r.card,r.amount,dateLabel(r.date)+' · '+(r.recorded?'Paid':'Planned'),r.recorded?'finance-dash-green':'')).join(''):'<p>No payments in this plan.</p>');
 })():debt<=.005?'<p>No outstanding credit card debt.</p>':'<p>Open the payoff calculator to view your current payment plan.</p>';
 const monthlyRows=[['Income received',activity.income,'green'],...(activity.reimbursements?[['Reimbursements received',activity.reimbursements,'green']]:[]),['Personal bills paid',activity.personal,'personal'],['Business bills paid',activity.business,'business'],['Debt payments',activity.debt,'warn'],['Savings contributions',activity.savings,'green']];
 const max=Math.max(1,...monthlyRows.map(r=>r[1]));
 const activityBody='<p class="finance-dash-period">'+esc(date(now).toLocaleDateString('en-US',{month:'long',year:'numeric'}))+'</p>'+monthlyRows.map(([label,value,cls])=>'<div class="finance-dash-activity"><span class="finance-dash-activity-label">'+esc(label)+'</span>'+progress(value/max*100,cls)+'<strong class="finance-dash-activity-value">'+money(value)+'</strong></div>').join('')+'<div class="finance-dash-totals">'+row('Total paid',activity.total)+'<div class="finance-dash-row"><strong>Income minus payments</strong><strong class="'+(activity.net>=0?'finance-dash-green':'finance-dash-red')+'">'+(activity.net>0?'+':'')+money(activity.net)+'</strong></div></div>'+(activity.reimbursements?'<small class="finance-dash-note">Includes reimbursements received.</small>':'')+(activity.inferred?'<small class="finance-dash-note">Some older marked-paid bills use estimated dates or amounts.</small>':'')+'<small class="finance-dash-note">Recorded activity, not your bank balance.</small>';
 host.innerHTML='<div class="finance-dash-hero">'+metric('Available funds',m.available===null?'Not set':money(m.available),'finance-dash-green')+moneyMetric('Income still needed',m.incomeNeeded,'finance-dash-blue')+moneyMetric('Remaining this week',m.weekNeeded,'finance-dash-green')+link('planner','Income Planner')+'</div><div class="finance-dash-grid">'+section('bills','Bills',upcomingBody)+section('credit','Credit overview',creditBody)+section('plan','Current debt payment plan',planBody+link('payoff','Open payoff calculator'))+section('activity','Monthly financial activity',activityBody)+'</div>';
 host.onclick=e=>{const button=e.target.closest('[data-dash-tab]');if(button)q('[data-tab="'+button.dataset.dashTab+'"]')?.click()};
}
function plannerRender(){
 if(!q('#plannerSummary'))return;
 refreshPlan();const w=weekModel(),selected=q('#plannerPeriod').value,p=periodModel(selected),m=monthTarget(selected==='monthly'?p:undefined,w);
 const info=(key,label)=>'<button type="button" class="planner-metric-info" data-planner-info="'+key+'" aria-label="About '+label+'" title="About '+label+'"><span aria-hidden="true">i</span></button>';
 const editIcon='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-.8L20 7l-4-4L4.8 15.2 4 20Z"/></svg>';
 const metric=(key,label,value,actionId='',actionLabel='')=>{
  const amount='<strong>'+esc(value)+'</strong>';
  const body=actionId?'<button type="button" class="planner-metric-edit" id="'+actionId+'" aria-label="'+actionLabel+'" title="'+actionLabel+'">'+amount+editIcon+'</button>':amount;
  return '<div class="planner-metric planner-metric-'+key+(key==='shortage'&&m.expectedShortage?' planner-shortage-positive':'')+'"><div class="planner-metric-label"><small>'+label+'</small>'+info(key,label)+'</div>'+body+'</div>';
 };
 const group=(key,label,body)=>'<section class="planner-column planner-overview-group planner-overview-'+key+'" aria-label="'+label+'"><h3>'+label+'</h3>'+body+'</section>';
 q('#plannerSummary').innerHTML=
  group('monthly','Monthly overview',
   metric('monthly','Monthly required',money(m.required))+
   metric('remaining','Remaining to cover',money(m.remaining))+
   metric('funds','Available funds',m.available===null?'Not set':money(m.available),'adjustFunds',m.available===null?'Set available funds':'Adjust available funds')+
   metric('income','Income still needed',money(m.incomeNeeded)))+
  group('targets','Income targets','<div class="planner-target-pair">'+
   metric('daily','Daily required income',m.daily===null?(m.incomeNeeded?'No workdays left':money(0)):money(m.daily))+
   metric('weekly','Remaining this week',money(m.weekNeeded))+'</div>'+
   metric('work','Work schedule',m.work+(m.work===1?' day':' days'),'manageWorkSchedule','Manage work schedule'))+
  group('forecast','Income forecast',
   metric('maximum','Maximum daily income',m.maxDaily===null?'Not set':money(m.maxDaily),'adjustMaximumIncome','Edit maximum daily income')+
   metric('shortage','Expected shortage',m.maxDaily===null?'Not set':money(m.expectedShortage?.shortage??0)));
 q('#adjustFunds').onclick=adjustFunds;q('#manageWorkSchedule').onclick=openWorkSchedule;q('#adjustMaximumIncome').onclick=adjustMaximumIncome;
 q('#plannerSummary').onclick=e=>{const b=e.target.closest('[data-planner-info]');if(b)openPlannerInfo(b.dataset.plannerInfo,m)};
 const note=q('.planner-target-note');if(note){note.textContent='';note.hidden=true}
 const range=p.a===p.z?p.a:p.a+' to '+p.z;
 q('#plannerPeriodRange').textContent=range;
 const billItem=x=>item(x.b.name,esc(x.displayDate||x.date)+' · '+(x.b.category==='debt'?'Debt':category(x.b)==='business'?'Business':'Personal')+' · '+money(x.amount)+(x.paid?'':x.date<today()?' · Overdue':x.estimated?' · Estimate':x.b.paid?.[billKey(x)]?' · Recorded, cash date pending':'')+billSharedDetails(x.b,billKey(x)),x.paid?'<span class="finance-paid-sign">✓ Paid</span>':'');
 q('#expensesList').innerHTML='<div class="finance-summary">'+tile('Personal',p.categories.personal)+tile('Business',p.categories.business)+tile('Credit cards',p.categories.debt)+tile('Savings goal remaining',p.savingsLeft)+'</div>'+(p.legacyTotal?'<p class="finance-note">Existing planner expenses: '+money(p.legacyTotal)+'</p>':'')+(p.rows.map(billItem).join('')||'<div class="planner-empty">No linked bills in this period.</div>')+(p.overdue.length?'<h4>Overdue before this period · '+money(sum(p.overdue))+'</h4>'+p.overdue.map(billItem).join(''):'')+'<button class="secondary" type="button" id="plannerViewBills">View all bills</button>';
 q('#plannerViewBills').onclick=()=>document.querySelector('[data-tab="bills"]').click();
 const incomeRows=(data.incomes||[]).map((e,i)=>({e,i})).filter(({e})=>inRange(e.date,p.a,p.z)&&e.date<=today()).sort((x,y)=>y.e.date.localeCompare(x.e.date));
 q('#oneTimeExpensesList').innerHTML=(incomeRows.map(({e,i})=>item(e.source,esc(e.date)+' · '+money(e.amount)+(e.note?' · '+esc(e.note):''),button('Edit','incomeEdit',i)+button('Delete','incomeDelete',i))).join('')||'<div class="planner-empty">No income recorded in this period.</div>')+'<div class="planner-income-total"><span>Total income received</span><strong>'+money(p.income)+'</strong></div>';
 q('#goalsList').innerHTML=(data.goals||[]).map((g,i)=>{const pct=num(g.target)?Math.min(100,goalSaved(g)/num(g.target)*100):0;return item(g.name,money(goalSaved(g))+' of '+money(g.target)+' · '+esc(g.deadline||'')+'<div class="goal-progress"><span style="width:'+pct+'%"></span></div>'+((g.contributions||[]).length?'<details class="finance-goal-history"><summary>Contribution history</summary>'+g.contributions.map((c,j)=>line(esc(c.date),c.amount)+button('Undo','contrib:'+i,j)).join('')+'</details>':''),button('Add savings','contribute',i)+button('Edit','goalEdit',i)+button('Delete','goalDelete',i))}).join('')||'<div class="planner-empty">No goals yet.</div>';
 renderLegacy();
 renderFinanceDashboard(m,w);
}
window.renderPlanner=plannerRender;
function modal(title,html,save,saveHandled=false){q('#modalTitle').textContent=title;q('#modalForm').innerHTML=html+'<div class="form-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button class="primary">Save</button></div>';q('#modal').classList.remove('hidden');q('#modalForm').onsubmit=e=>{e.preventDefault();const result=save(new FormData(e.target));if(result===false&&saveHandled)return;closeModal();if(!saveHandled)changed()}}
const field=(label,name,value='',type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(String(value))+'" '+extra+'></label>';
function adjustFunds(){
 const available=availableFunds();
 modal(available===null?'Set available funds':'Adjust available funds','<p class="muted">Enter your actual available bank balance, including reimbursements already received. This amount changes only when you save it here. Recorded payments, income and savings do not change it automatically.</p>'+field('Available funds now','amount',available??'','number','step=".01" required'),f=>setManualFunds(f.get('amount')))
}
function adjustMaximumIncome(){
 modal('Maximum daily income',field('Maximum daily income','amount',maximumDailyIncome()??'','number','min="0" step=".01"')+'<p class="muted">Leave blank to turn off shortage forecasts.</p><p data-maximum-income-error role="alert" style="color:#f1ae89" hidden></p>',f=>{
  const error=q('[data-maximum-income-error]');
  const fail=message=>{error.textContent=message;error.hidden=false;return false};
  const previous=maximumDailyIncome();
  if(!f.has('amount')||!setMaximumDailyIncome(f.get('amount')))return fail('Enter a valid non-negative amount, or leave it blank to turn off forecasts.');
  if(!autoSaveDatabase()){setMaximumDailyIncome(previous);return fail('Unable to save the setting. Please try again.');}
  render();return true;
 },true)
}
function income(i=-1){const e=data.incomes?.[i]||{};modal(i<0?'Add income':'Edit income','<label>Source<select name="source">'+['Uber','Lyft','Limousine','Other'].map(x=>'<option '+(e.source===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('Amount','amount',e.amount??'','number','min="0.01" step=".01" required')+field('Date received','date',e.date||today(),'date','required max="'+today()+'"')+field('Note','note',e.note||''),f=>{const v={source:String(f.get('source')),amount:num(f.get('amount')),date:String(f.get('date')),note:String(f.get('note'))};data.incomes??=[];if(i<0)data.incomes.push(v);else data.incomes[i]=v})}
function goal(i=-1){const g=data.goals?.[i]||{};modal(i<0?'Add savings goal':'Edit savings goal',field('Name','name',g.name||'','text','required')+field('Target amount','target',g.target??'','number','min="0.01" step=".01" required')+field('Already saved','current',g.current??0,'number','min="0" step=".01" required')+field('Target date','deadline',g.deadline||today(),'date','required'),f=>{const v={...g,id:g.id||uid('goal'),name:String(f.get('name')),target:num(f.get('target')),current:num(f.get('current')),deadline:String(f.get('deadline'))};data.goals??=[];if(i<0)data.goals.push(v);else data.goals[i]=v})}
function contribute(i){const g=data.goals[i];modal('Add savings to '+g.name,field('Contribution','amount','','number','min=".01" step=".01" required')+field('Date','date',today(),'date','required max="'+today()+'"'),f=>{const amount=num(f.get('amount'));g.current=Math.round((num(g.current)+amount)*100)/100;g.contributions??=[];g.contributions.push({amount,date:String(f.get('date'))})})}
function archive(x,b){data.legacyExpenseArchive??=[];data.legacyExpenseArchive.push({kind:x.kind,entry:{...x.e},billId:b?.id||null,reason:b?'linked bill':'confirmed already covered'});const k=x.kind==='once'?'oneTimeExpenses':'expenses';data[k]=data[k].filter(e=>e!==x.e)}
function action(e){const b=e.target.closest('[data-action]');if(!b)return;const i=+b.dataset.index,a=b.dataset.action;
 if(a==='incomeEdit')income(i);else if(a==='incomeDelete'){if(confirm('Delete this income record?')){data.incomes.splice(i,1);changed()}}
 else if(a==='goalEdit')goal(i);else if(a==='goalDelete'){if(confirm('Delete this goal and contribution history?')){data.goals.splice(i,1);changed()}}
 else if(a==='contribute')contribute(i);else if(a.startsWith('contrib:')){const g=data.goals[+a.split(':')[1]],c=g.contributions[i];if(confirm('Undo this savings contribution?')){g.current=Math.max(0,num(g.current)-num(c.amount));g.contributions.splice(i,1);changed()}}
 else if(a==='archive'){const x=legacy()[i];if(x&&confirm('Archive this legacy expense only if it is already covered by another bill or the credit card payoff plan. It will no longer count toward the target. Continue?')){archive(x,null);changed()}}
 else if(a==='link'){const x=legacy()[i],m=match(x);if(m&&confirm('Use the existing matching bill? The old entry will be archived.')){archive(x,m);changed()}}
 else if(a==='convert'){const x=legacy()[i];if(!x)return;openBill(-1,{name:x.e.name,amount:x.e.amount,start:x.kind==='once'?x.e.date:today(),frequency:x.kind==='once'?'once':x.e.frequency,onSave(b){if(x.kind==='once'&&b.start===x.e.date&&b.frequency==='once'){b.paid[b.start]=true;b.actual[b.start]=b.amount;b.paidDates={[b.start]:b.start}}archive(x,b)}})}
}
function init(){q('#addExpenseBtn').onclick=()=>openBill();q('#addGoalBtn').onclick=()=>goal();q('#addOneTimeBtn').onclick=()=>income();q('#plannerPeriod').onchange=plannerRender;q('#planner').addEventListener('click',action);renderBills();plannerRender()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.addEventListener('plannerrefresh',plannerRender);
let lastRenderDate=today();function refreshDate(){if(today()!==lastRenderDate){lastRenderDate=today();renderBills();plannerRender()}}
window.addEventListener('focus',refreshDate);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});setInterval(refreshDate,60000);
})();

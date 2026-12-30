function localPayoffISO(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
// Payment overrides are keyed by frequency and schedule period and persist on this device.
function payoffOverrides(){return data?.payoffAdjustments||{weekly:[],monthly:[]}}
function payoffBudget(frequency,period,base){const entries=payoffOverrides()[frequency]||[];let amount=base;for(const a of entries.slice().sort((a,b)=>a.period-b.period)){if(a.period<=period&&(a.scope==='future'||a.period===period))amount=a.amount;else if(a.period>period)break;}return amount}
function payoffEdit(period,frequency,base){
 const current=payoffBudget(frequency,period,base);
 const amount=prompt('Payment amount for '+(frequency==='weekly'?'Week ':'Month ')+period,Number(current).toFixed(2));
 if(amount===null)return;
 const value=Number(amount);
 if(!amount.trim()||!Number.isFinite(value)||value<0){alert('Enter a valid payment amount.');return}
 const scope=confirm('Apply '+value.toLocaleString('en-US',{style:'currency',currency:'USD'})+' to this and ALL following periods?\\nOK = all following periods\\nCancel = only this period');
 const state=JSON.parse(JSON.stringify(payoffOverrides())),entries=state[frequency]||[];
 state[frequency]=entries.filter(a=>a.period!==period).concat([{period,amount:value,scope:scope?'future':'once'}]).sort((a,b)=>a.period-b.period);
 data.payoffAdjustments=state;autoSaveDatabase();calculatePayoff();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-payoff-edit]');if(!b)return;e.preventDefault();e.stopPropagation();payoffEdit(Number(b.dataset.payoffEdit),b.dataset.frequency,Number(b.dataset.base))});

// Card-specific payment overrides apply to one schedule period only.
// All other allocations are recomputed within that period's existing budget.
function payoffCardOverrides(){return data?.payoffCardAdjustments||{}}
function payoffCardEdit(period,frequency,cardId,cardName,amount,budget){
 const card=(data.cards||[]).find(c=>String(c.id)===String(cardId));
 if(!card)return;
 const cycle=payoffCurrentCycle(card);
 if(!cycle){alert('Set a due date for this card first.');return}
 const value=prompt('Bank-required minimum for '+cardName+' due '+cycle.due.toLocaleDateString('en-US')+' (blank to restore estimate):',cycle.minimum.toFixed(2));
 if(value===null)return;
 const next=value.trim()===''?null:Number(value);
 if(next!==null&&(!Number.isFinite(next)||next<0)){alert('Enter a valid minimum amount.');return}
 const overrides={...(data.minimumAmountOverrides||{})};
 if(next===null)delete overrides[cycle.key];else overrides[cycle.key]=Math.round(next*100)/100;
 data.minimumAmountOverrides=overrides;
 // Legacy per-period manual payment locks are not minimum requirements.
 // Remove the lock for this card so extra funds can flow to the avalanche.
 const key=frequency+':'+period, all={...payoffCardOverrides()}, entries={...(all[key]||{})};
 delete entries[cardId];
 if(Object.keys(entries).length)all[key]=entries;else delete all[key];
 data.payoffCardAdjustments=all;
 autoSaveDatabase();calculatePayoff();
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-payoff-card-edit]');if(!btn)return;
 e.preventDefault();e.stopPropagation();
 payoffCardEdit(Number(btn.dataset.period),btn.dataset.frequency,btn.dataset.payoffCardEdit,btn.dataset.cardName,Number(btn.dataset.amount),Number(btn.dataset.budget));
});

function payoffDueDate(year,month,day){return new Date(year,month,Math.min(day,new Date(year,month+1,0).getDate()),12)}
function payoffCurrentCycle(card,reference=new Date()){
 const day=Number(card.dueDay);if(day<1||day>31)return null;
 const now=new Date(reference);now.setHours(12,0,0,0);
 let due=payoffDueDate(now.getFullYear(),now.getMonth(),day);
 if(due<now)due=payoffDueDate(now.getFullYear(),now.getMonth()+1,day);
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const prefix=String(card.id)+'|',upcoming=iso(due),overrides=data?.minimumAmountOverrides||{};
 const events=(card.transactions||[]).filter(t=>t.type==='payment'&&t.date<=iso(now)&&Number(t.amount)>0).map(t=>({date:t.date,remaining:Number(t.amount)})).sort((a,b)=>a.date.localeCompare(b.date));
 const earlier=Object.keys(overrides).filter(k=>k.startsWith(prefix)&&k.slice(prefix.length)<upcoming&&/^\d{4}-\d{2}-\d{2}$/.test(k.slice(prefix.length))).sort();
 for(const k of earlier){
   const past=new Date(k.slice(prefix.length)+'T12:00:00'),previous=iso(payoffDueDate(past.getFullYear(),past.getMonth()-1,past.getDate())),minimum=Math.max(0,Number(overrides[k])||0);
   let amount=0;for(const e of events){if(e.date<=previous)continue;const used=Math.min(e.remaining,minimum-amount);e.remaining-=used;amount+=used;if(amount+.005>=minimum)break}
   if(data?.minimumCycleOverrides?.[k]!==true&&amount+.005<minimum){return {key:k,due:past,paid:amount,minimum,estimatedMinimum:minimum,scheduledOverrides:[],satisfied:false,manual:false,remaining:Math.max(0,minimum-amount),overdue:true}}
 }
 const previous=iso(payoffDueDate(due.getFullYear(),due.getMonth()-1,day));
 const paid=events.filter(e=>e.date>previous).reduce((sum,e)=>sum+e.remaining,0);
 const key=prefix+upcoming;
 const override=data?.minimumCycleOverrides?.[key];
 const estimatedMinimum=cardMinimum(card);
 // A manual schedule edit changes the planned payment, not the bank's required
 // minimum. Display it alongside the estimate to avoid contradictory amounts.
 const scheduledOverrides=Object.entries(payoffCardOverrides()).flatMap(([periodKey,values])=>{
   const [freq,indexText]=periodKey.split(':');
   const amount=values?.[card.id];
   if(amount===undefined||!Number.isFinite(Number(amount)))return [];
   const index=Number(indexText);
   return [{freq,index,amount:Number(amount)}];
 });
 const minimum=Number(data?.minimumAmountOverrides?.[key]??estimatedMinimum);
 return {key,due,paid,minimum,estimatedMinimum,scheduledOverrides,satisfied:override===true||(override!==false&&paid+0.005>=minimum),manual:override===true,remaining:Math.max(0,minimum-paid)};
}
function payoffMinimumAmountEdit(cardId){
 const card=(data.cards||[]).find(c=>String(c.id)===String(cardId));if(!card)return;
 const cycle=payoffCurrentCycle(card);if(!cycle)return;
 const value=prompt('Bank-confirmed minimum for '+card.name+' due '+cycle.due.toLocaleDateString()+' (blank to restore estimate):',String(cycle.minimum.toFixed(2)));
 if(value===null)return;
 const amount=value.trim()===''?null:Number(value);
 if(amount!==null&&(!Number.isFinite(amount)||amount<0)){alert('Enter a valid amount.');return}
 const overrides={...(data.minimumAmountOverrides||{})};
 if(amount===null)delete overrides[cycle.key];else overrides[cycle.key]=Math.round(amount*100)/100;
 data.minimumAmountOverrides=overrides;
 autoSaveDatabase();calculatePayoff();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-minimum-amount-edit]');if(!b)return;
 e.preventDefault();e.stopPropagation();payoffMinimumAmountEdit(b.dataset.minimumAmountEdit);
});
function payoffMinimumToggle(cardId){
 const card=(data.cards||[]).find(c=>String(c.id)===String(cardId));if(!card)return;
 const cycle=payoffCurrentCycle(card);if(!cycle){alert('Set the card due day first.');return}
 const overrides={...(data.minimumCycleOverrides||{})};
 if(overrides[cycle.key]===true)delete overrides[cycle.key];
 else overrides[cycle.key]=true;
 data.minimumCycleOverrides=overrides;
 autoSaveDatabase();calculatePayoff();if(typeof window.refreshCardMinimumButtons==='function')window.refreshCardMinimumButtons();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-minimum-toggle]');if(!b)return;
 e.preventDefault();e.stopPropagation();payoffMinimumToggle(b.dataset.minimumToggle);
});
function calculatePayoff(){
 window.dashboardPlan=null;
  const cards=sortedCards().filter(c=>balance(c)>0.005), frequency=$('#payoffFrequency').value||'monthly';
  const entered=Number($('#customPayment').value)||0, mins=cards.reduce((s,c)=>s+(cardMinimum(c)),0);
  const payment=entered>0?entered:(frequency==='weekly'?mins*12/52:mins), label=frequency==='weekly'?'week':'month';
  if(!cards.length){$('#payoffSummary').innerHTML='<div class="summary-box"><small>Status</small><strong>All cards are paid off</strong></div>';$('#amortizationTable').innerHTML='';return}
  if(payment<=0){$('#payoffSummary').innerHTML='<div class="summary-box"><small>Total payment</small><strong>Enter a payment</strong></div>';$('#amortizationTable').innerHTML='';return}
  // Historical periods use recorded transactions; future periods use today's balances.
  // This prevents already-recorded payments from being deducted a second time.
  const historyStartValue=$('#firstPaymentDate')?.value;
  const historyStart=historyStartValue?new Date(historyStartValue+'T12:00:00'):null;
  const now=new Date();now.setHours(12,0,0,0);
  const historical=[];let activeRecorded=null;
  const periodDays=frequency==='weekly'?7:null;
  if(historyStart&&Number.isFinite(historyStart.getTime())&&historyStart<=now){
    let cursor=new Date(historyStart),count=0;
    while(cursor<=now&&count<5200){
      const end=new Date(cursor);
      if(frequency==='weekly')end.setDate(end.getDate()+7);
      else end.setMonth(end.getMonth()+1);
      const endExclusive=end;
      const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
      const from=iso(cursor),until=iso(endExclusive);
      const entries=(data.cards||[]).flatMap(c=>(c.transactions||[]).filter(t=>t.type==='payment'&&t.date>=from&&t.date<until).map(t=>({card:c.name,amount:Math.max(0,Number(t.amount)||0),date:t.date,id:t.id})));
      const actual=entries.reduce((sum,t)=>sum+t.amount,0);
      if(end<=now){historical.push({period:++count,date:new Date(cursor),entries,actual,complete:end<=now});}else {activeRecorded={period:count+1,entries:entries.filter(t=>t.date<=iso(now)),date:new Date(cursor)};break;}
      cursor=end;
    }
  }
  const s=cards.map(c=>({card:c,bal:balance(c),rate:Math.pow(1+Number(c.apr||0)/100,1/12)-1,min:cardMinimum(c),paidMin:0}));
  const startDebt=s.reduce((a,x)=>a+x.bal,0);let totalInterest=0,totalPaid=0,period=0;const max=frequency==='weekly'?1560:360;const simulationStarted=performance.now();
  const today=new Date();
  today.setHours(12,0,0,0);
  const paydayInput=$('#firstPaymentDate');
  const selectedDate=paydayInput?.value;
  const manualStart=selectedDate?new Date(selectedDate+'T12:00:00'):null;
  const dueDays=s.map(x=>Number(x.card.dueDay)).filter(d=>d>=1&&d<=31);
  const anchorDay=dueDays.length?Math.min(...dueDays):today.getDate();
  function dueDateForMonth(year,month,day){
    const last=new Date(year,month+1,0).getDate();
    return new Date(year,month,Math.min(day,last),12,0,0,0);
  }
  function firstPaymentDate(){
    const currentDue=dueDateForMonth(today.getFullYear(),today.getMonth(),anchorDay);
    return currentDue>=today?currentDue:dueDateForMonth(today.getFullYear(),today.getMonth()+1,anchorDay);
  }
  let date=manualStart&&Number.isFinite(manualStart.getTime())?manualStart:firstPaymentDate();
  if(historical.length){
    date=new Date(historical[historical.length-1].date);
    if(frequency==='weekly')date.setDate(date.getDate()+7);
    else date.setMonth(date.getMonth()+1);
  }
  let lastMonth=date.getMonth(),lastYear=date.getFullYear(),display=[];
  const dueWarnings=[];
  const isoDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  for(const x of s){
    const day=Number(x.card.dueDay);
    if(!(day>=1&&day<=31)){dueWarnings.push(x.card.name+': missing due date');x.nextDue=null;continue}
    let due=dueDateForMonth(today.getFullYear(),today.getMonth(),day);
    if(due<today)due=dueDateForMonth(today.getFullYear(),today.getMonth()+1,day);
    x.nextDue=due;
    
    const cycle=payoffCurrentCycle(x.card,today);
    if(cycle?.overdue)x.nextDue=new Date(today);
    x.min=cycle?.minimum??x.min;
    x.paidMin=cycle?.satisfied?x.min:Math.min(x.min,cycle?.paid||0);
    if(!Object.prototype.hasOwnProperty.call(data?.minimumAmountOverrides||{},cycle?.key||''))dueWarnings.push(x.card.name+': bank minimum not confirmed for '+isoDate(due));
  }
  while(s.some(x=>x.bal>0.005)&&period<max&&performance.now()-simulationStarted<500){
    period++;
    if(period>1){
      if(frequency==='weekly'){
        const regular=new Date(date);
        regular.setDate(regular.getDate()+7);
        let nextDue=null;
        for(const x of s.filter(x=>x.bal>0.005)){
          const d=Number(x.card.dueDay);
          if(d<1||d>31)continue;
          let candidate=dueDateForMonth(regular.getFullYear(),regular.getMonth(),d);
          if(candidate<regular)candidate=dueDateForMonth(regular.getFullYear(),regular.getMonth()+1,d);
          if(!nextDue||candidate<nextDue)nextDue=candidate;
        }
        date=manualStart?regular:(nextDue&&nextDue<regular?nextDue:regular);
      }else{
        date=dueDateForMonth(date.getFullYear(),date.getMonth()+1,anchorDay);
      }
    }
    // Roll each card's billing cycle forward BEFORE applying today's payments.
    // A payment on or after the prior due date belongs to the next cycle.
    for(const x of s.filter(x=>x.nextDue)){
      while(x.nextDue<date){
        if(x.bal>0.005&&x.paidMin+0.005<x.min)dueWarnings.push(x.card.name+': '+money(x.min-x.paidMin)+' short by '+isoDate(x.nextDue));
        x.paidMin=0;
        x.nextDue=dueDateForMonth(x.nextDue.getFullYear(),x.nextDue.getMonth()+1,Number(x.card.dueDay));
        const nextKey=String(x.card.id)+'|'+isoDate(x.nextDue);
        x.min=Number(data?.minimumAmountOverrides?.[nextKey]??cardMinimum(x.card,x.bal));
        if(data?.minimumCycleOverrides?.[nextKey]===true)x.paidMin=x.min;
      }
    }
    const month=date.getMonth(),year=date.getFullYear(),newMonth=month!==lastMonth||year!==lastYear;
    const start=new Map(s.map(x=>[x.card.id,x.bal])), interest=new Map(s.map(x=>[x.card.id,0])), paid=new Map(s.map(x=>[x.card.id,0]));
    if(frequency==='monthly'||newMonth){
      // Minimum payments reset at each card's due date, not calendar month.
      for(const x of s.filter(x=>x.bal>0.005)){const v=x.bal*x.rate;x.bal+=v;interest.set(x.card.id,v);totalInterest+=v}
      // Interest accrual must NOT recalculate the minimum in the middle of
      // its due-date cycle. The obligation is fixed until the next statement.
      lastMonth=month;lastYear=year;
    }
    const minimumPaidAtPeriodStart=new Map(s.map(x=>[x.card.id,x.paidMin]));
    const activePeriodStart=new Date(date);const activePeriodEnd=new Date(date);if(frequency==='weekly')activePeriodEnd.setDate(activePeriodEnd.getDate()+7);else activePeriodEnd.setMonth(activePeriodEnd.getMonth()+1);
    const recordedThisPeriod=period===1?(data.cards||[]).reduce((sum,c)=>sum+(c.transactions||[]).filter(t=>t.type==='payment'&&t.date>=isoDate(activePeriodStart)&&t.date<isoDate(activePeriodEnd)&&t.date<=isoDate(today)).reduce((v,t)=>v+Math.max(0,Number(t.amount)||0),0),0):0;
    let rem=Math.max(0,payoffBudget(frequency,period+historical.length,payment)-recordedThisPeriod);
    // Keep the weekly schedule anchored to its original payment day.
    // Only the recommendation for an unpaid current period moves to today.
    if(frequency!=='weekly'&&date<today)date=new Date(today);
    const recommendedPaymentDate=date<today?new Date(today):new Date(date);
    const absolutePeriod=period+historical.length;
    const fixedPayments=payoffCardOverrides()[frequency+':'+absolutePeriod]||{};
    const fixedIds=new Set();
    const nextPayDate=new Date(date);
    if(frequency==='weekly')nextPayDate.setDate(nextPayDate.getDate()+7);
    else nextPayDate.setMonth(nextPayDate.getMonth()+1);
    // Consolidate minimum payments: pay a card when its deadline requires it,
    // or earlier only when future payment budgets cannot cover all due minimums.
    const obligations=s.filter(x=>x.bal>0.005&&x.nextDue).sort((a,b)=>a.nextDue-b.nextDue);
    const availableFutureBefore=deadline=>{
      let total=0,day=new Date(nextPayDate),step=1;
      while(day<=deadline&&step<=60){
        total+=payoffBudget(frequency,period+historical.length+step,payment);
        if(frequency==='weekly')day.setDate(day.getDate()+7);
        else day.setMonth(day.getMonth()+1);
        step++;
      }
      return total;
    };
    // Reserve only the amount that cannot safely wait for later paydays.
    // Use cumulative deadlines so several cards share the same future budget.
    const protectedPayments=new Map();
    let cumulativeDue=0,committedNow=0;
    for(const x of obligations){
      const outstanding=Math.max(0,Math.min(x.bal,x.min-x.paidMin));
      if(outstanding<=0.005)continue;
      cumulativeDue+=outstanding;
      const futureCapacity=availableFutureBefore(x.nextDue);
      const neededNow=Math.max(0,cumulativeDue-futureCapacity-committedNow);
      // Prefer consolidated payments of at least $25. A smaller payment is
      // allowed only when the due-date obligation cannot safely wait.
      
      let desired=Math.ceil(neededNow*100)/100;

      let v=Math.min(rem,x.bal,outstanding,desired);

      if(v>0.005){
        x.bal-=v;x.paidMin+=v;rem-=v;totalPaid+=v;committedNow+=v;
        paid.set(x.card.id,(paid.get(x.card.id)||0)+v);
        protectedPayments.set(x.card.id,(protectedPayments.get(x.card.id)||0)+v);
      }
      // Do not warn before all allocations for this period have been applied.
      // The final due-date check at cycle rollover is authoritative.
    }
    // Apply manual targets only after protected minimums.
    for(const x of s){
      if(!Object.prototype.hasOwnProperty.call(fixedPayments,x.card.id))continue;
      const requested=Math.max(0,Math.round((Number(fixedPayments[x.card.id])||0)*100)/100);
      const remainingTarget=Math.max(0,requested-(paid.get(x.card.id)||0));
      const v=Math.min(rem,x.bal,remainingTarget);
      fixedIds.add(x.card.id);
      if(v>0.005){
        x.bal-=v;x.paidMin+=v;rem=Math.max(0,rem-v);totalPaid+=v;
        paid.set(x.card.id,(paid.get(x.card.id)||0)+v);
      }

    }
    // Only use remaining funds to clear small balances.
    for(const x of s.filter(x=>x.bal>0.005&&x.bal<150&&!fixedIds.has(x.card.id)).sort((a,b)=>a.bal-b.bal)){
      if(rem+0.005<x.bal)continue;
      const v=x.bal;
      x.bal=0;rem=Math.max(0,rem-v);totalPaid+=v;
      paid.set(x.card.id,(paid.get(x.card.id)||0)+v);
      x.paidMin=Math.max(x.paidMin,x.min);
    }
    // Priority 3: avalanche. Avoid creating a separate optional payment
    // under $25. Add small leftovers to an already-paid card instead.
    const avalanche=s.filter(x=>x.bal>0.005&&!fixedIds.has(x.card.id)).sort((a,b)=>Number(b.card.apr||0)-Number(a.card.apr||0)||a.bal-b.bal);
    for(const x of avalanche){
      if(rem<=0.005)break;
      const v=Math.min(rem,x.bal);
      const existing=paid.get(x.card.id)||0;
      if(v<25&&existing<=0.005)continue;
      x.bal-=v;rem-=v;totalPaid+=v;
      x.paidMin=Math.min(x.min,x.paidMin+v);
      paid.set(x.card.id,existing+v);
    }
    if(rem>0.005){
      const alreadyPaid=s.filter(x=>x.bal>0.005&&!fixedIds.has(x.card.id)&&(paid.get(x.card.id)||0)>0.005)
        .sort((a,b)=>Number(b.card.apr||0)-Number(a.card.apr||0));
      for(const x of alreadyPaid){
        if(rem<=0.005)break;
        const v=Math.min(rem,x.bal);
        x.bal-=v;rem-=v;totalPaid+=v;
        x.paidMin=Math.min(x.min,x.paidMin+v);
        paid.set(x.card.id,(paid.get(x.card.id)||0)+v);
      }
    }
    // A donor may transfer only the amount above its own satisfied minimum.
    const minimumRequiredThisPeriod=x=>Math.max(0,x.min-(minimumPaidAtPeriodStart.get(x.card.id)||0));
    // Consolidate mandatory sub-$25 payments after avalanche allocation.
    // Move only optional extra money from another card, never a manual override
    // or a minimum reserved for its own deadline.
    for(const recipient of s.filter(x=>!fixedIds.has(x.card.id)&&(paid.get(x.card.id)||0)>0.005&&(paid.get(x.card.id)||0)<24.995)){
      let need=Math.min(25-(paid.get(recipient.card.id)||0),recipient.bal);
      if(need<=0.005)continue;
      const donors=s.filter(x=>x!==recipient&&!fixedIds.has(x.card.id)&&(paid.get(x.card.id)||0)>25.005)
        .sort((a,b)=>Number(a.card.apr||0)-Number(b.card.apr||0));
      for(const donor of donors){
        if(need<=0.005)break;
        const original=paid.get(donor.card.id)||0;
        const protectedAmount=protectedPayments.get(donor.card.id)||0;
        const minimumProtected=minimumRequiredThisPeriod(donor);
        const transferable=Math.max(0,original-Math.max(25,protectedAmount,minimumProtected));
        const move=Math.min(need,transferable);
        if(move<=0.005)continue;
        paid.set(donor.card.id,Math.round((original-move)*100)/100);
        donor.bal+=move;
        donor.paidMin=Math.min(donor.min,(minimumPaidAtPeriodStart.get(donor.card.id)||0)+original-move);
        paid.set(recipient.card.id,Math.round(((paid.get(recipient.card.id)||0)+move)*100)/100);
        recipient.bal-=move;
        recipient.paidMin=Math.min(recipient.min,recipient.paidMin+move);
        need-=move;
      }
    }
    for(const x of s.slice().sort((a,b)=>a.bal-b.bal)){const st=start.get(x.card.id)||0,v=interest.get(x.card.id)||0,p=paid.get(x.card.id)||0;if(st>0.005||p>0.005||x.bal>0.005){const d=Number(x.card.dueDay);let due=x.nextDue?new Date(x.nextDue):(d>=1&&d<=31?dueDateForMonth(year,month,d):new Date(date));let recommended=new Date(recommendedPaymentDate);display.push({period,date:new Date(date),recommendedDate:recommended,dueDate:due,card:x.card.name,cardId:x.card.id,start:st,interest:v,payment:p,end:x.bal})}}
    // Reconcile minimums with the FINAL payment total for this period.
    for(const x of s.filter(x=>x.nextDue&&x.nextDue<nextPayDate&&x.bal>0.005)){
      if(x.paidMin+0.005<x.min){
        const message=x.card.name+': '+money(x.min-x.paidMin)+' short by '+isoDate(x.nextDue);
        if(!dueWarnings.includes(message))dueWarnings.push(message);
      }
    }
    lastMonth=month;lastYear=year;
  }
  if(s.some(x=>x.bal>0.005)){
    window.payoffMinimumSchedule=[];
    $('#payoffSummary').textContent='No complete payoff projection within the calculation limit.';
    $('#amortizationTable').innerHTML='<div class="payoff-warning">This budget may be too low to repay the debt within 30 years, or the calculation reached its time limit. Increase the payment amount or review manual allocations. No complete payoff schedule is available.</div>';
    return;
  }
  // Read-only payment projections for the card status UI. Never mark planned
  // payments as recorded or as bank-confirmed.
  window.payoffMinimumSchedule=display.filter(row=>row.payment>0.005).map(row=>({
    cardId:String(row.cardId),date:localPayoffISO(row.recommendedDate),payment:row.payment
  }));
  if(typeof window.refreshCardMinimumButtons==='function')queueMicrotask(window.refreshCardMinimumButtons);
  const pastCount=historical.length;
  const complete=!s.some(x=>x.bal>0.005), fullPeriods=period+pastCount, payoff=complete?(frequency==='weekly'?fullPeriods+' weeks ('+(fullPeriods/52).toFixed(1)+' years)':fullPeriods+' months ('+(fullPeriods/12).toFixed(1)+' years)'):'>100 '+(frequency==='weekly'?'weeks':'years');
  $('#payoffSummary').innerHTML='<div class="compact-payoff-stat"><span class="compact-stat-icon"><svg class="payoff-metric-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 14h2M14 14h2M8 18h2"/></svg></span><small>Payoff time</small><strong>'+payoff+'</strong></div><div class="compact-payoff-stat"><span class="compact-stat-icon"><svg class="payoff-metric-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="m12 12 8-8"/></svg></span><small>Estimated payoff</small><strong>'+(complete?date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—')+'</strong></div><div class="compact-payoff-stat"><span class="compact-stat-icon"><svg class="payoff-metric-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M19 5 5 19"/></svg></span><small>Total interest</small><strong>'+money(totalInterest)+'</strong></div><div class="compact-payoff-stat"><span class="compact-stat-icon"><svg class="payoff-metric-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5"/></svg></span><small>Total cost</small><strong>'+money(totalPaid)+'</strong></div>';
  // Separate actionable upcoming warnings from distant projection estimates.
  // Keep future warnings accessible without presenting them as currently due.
  const uniqueWarnings=[...new Set(dueWarnings)];
  const horizon=new Date(today);horizon.setDate(horizon.getDate()+45);
  const nearWarnings=[],futureWarnings=[];
  for(const warning of uniqueWarnings){
    const match=warning.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    const due=match?new Date(match[1]+'T12:00:00'):null;
    (due&&due>horizon?futureWarnings:nearWarnings).push(warning);
  }
  const unconfirmed=nearWarnings.filter(w=>w.includes(': bank minimum not confirmed for '));
  const actionable=nearWarnings.filter(w=>!unconfirmed.includes(w));
  const shortagePattern=/^(.+): (\$[\d,.]+) short by (\d{4}-\d{2}-\d{2})$/;
  const warningRows=items=>items.map(w=>{const m=w.match(shortagePattern);if(!m)return '<div style="margin-top:5px">'+esc(w)+'</div>';const date=new Date(m[3]+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});return '<div style="padding:9px 0;border-bottom:1px solid #ffffff18"><strong>'+esc(m[1])+' — '+esc(m[2])+' short</strong><div>Allocate an additional '+esc(m[2])+' by '+esc(date)+', or increase the available budget before that deadline. Allow time for bank processing.</div></div>'}).join('');
  const shortages=actionable.map(w=>w.match(shortagePattern)).filter(Boolean).sort((a,b)=>a[3].localeCompare(b[3]));
  const totalShort=shortages.reduce((sum,m)=>sum+Number(m[2].replace(/[^0-9.]/g,'')),0);
  const recovery=new Map();
  for(const m of shortages){
    const candidates=display.filter(r=>isoDate(r.recommendedDate)<=m[3]).sort((a,b)=>b.recommendedDate-a.recommendedDate);
    const target=candidates[0];if(!target)continue;
    const period=target.period+pastCount,extra=Number(m[2].replace(/[^0-9.]/g,''));
    const item=recovery.get(period)||{period,date:target.recommendedDate,extra:0};item.extra+=extra;recovery.set(period,item);
  }
  const recoveryHtml=recovery.size?'<div style="margin:12px 0;padding:12px;border:1px solid #655743;border-radius:10px"><strong>One-time shortage recovery plan</strong><p>Keep your regular budget unchanged. Apply one period at a time, then review the recalculated shortages.</p>'+[...recovery.values()].sort((a,b)=>a.period-b.period).map(g=>{const base=payoffBudget(frequency,g.period,payment),next=Math.round((base+g.extra)*100)/100;return '<div style="padding:8px 0;border-top:1px solid #ffffff18"><strong>'+esc(new Date(g.date).toLocaleDateString('en-US'))+' — '+money(g.extra)+' extra</strong><div>One-time budget: '+money(next)+' (regular '+money(base)+')</div><button type="button" data-recovery-period="'+g.period+'" data-frequency="'+frequency+'" data-recovery-amount="'+next+'">Apply this period only</button></div>'}).join('')+'<small>Projected suggestions, not completed payments. Later amounts may change after recalculation.</small></div>':'';
  const warningsHtml=manualChangesHtml()+recoveryHtml+(actionable.length?'<div role="alert" style="margin:12px 0;padding:12px 14px;border:1px solid #655743;border-radius:10px;background:#302e29;color:#e1d2ba"><strong>Upcoming payment shortages (next 45 days)</strong>'+warningRows(actionable)+(shortages.length?'<div style="margin-top:10px"><strong>Total projected shortfalls: '+money(totalShort)+'</strong></div>':'')+'<small>Estimates based on the current plan. Confirm bank minimums and posted payments; recalculate after changing the budget. Do not record a payment until made.</small></div>':'')+
    (unconfirmed.length?'<details style="margin:12px 0;padding:12px 14px;border:1px solid #494b53;border-radius:10px;background:#292b31;color:#cbd0d8"><summary style="cursor:pointer;font-weight:700">Estimated minimum payments ('+unconfirmed.length+')</summary><p>Optional: enter the actual bank minimum for the due month in the card editor to improve accuracy. These notices do not mean a payment is late.</p>'+warningRows(unconfirmed)+'</details>':'')+
    (futureWarnings.length?'<details style="margin:12px 0;padding:12px 14px;border:1px solid #494b53;border-radius:10px;background:#292b31;color:#cbd0d8"><summary style="cursor:pointer;font-weight:700">Future projected warnings ('+futureWarnings.length+')</summary>'+warningRows(futureWarnings)+'</details>':'');
  const currentRows=display.filter(r=>r.period===1&&r.payment>.005);
  window.dashboardPlan={key:dashboardPlanKey(),warnings:shortages.map(m=>m[1]+' — '+m[2]+' projected short by '+m[3]),current:display.length?{budget:payoffBudget(frequency,pastCount+1,payment),actual:(activeRecorded?.entries||[]).reduce((s,t)=>s+t.amount,0),recorded:activeRecorded?.entries||[],start:localPayoffISO(activeRecorded?.date||display[0].date),frequency,rows:currentRows.map(r=>({card:r.card,payment:r.payment,date:localPayoffISO(r.recommendedDate)}))}:null};
  if(typeof renderDashboardExtras==='function')renderDashboardExtras();
  queueMicrotask(()=>{if(window.debtBills){renderBills();window.renderPlanner?.()}});
  const groups=new Map();display.forEach(r=>{const key=r.period+pastCount;if(!groups.has(key))groups.set(key,{period:key,date:r.date,rows:[]});groups.get(key).rows.push(r)});
  const word=frequency==='weekly'?'Week':'Month';
    const renderRecorded=entries=>entries.map(t=>{
      const paidDate=new Date(t.date+'T12:00:00');
      const dateText=Number.isFinite(paidDate.getTime())?paidDate.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):esc(t.date);
      const card=(data.cards||[]).find(c=>c.name===t.card&&(c.transactions||[]).some(tx=>tx.id===t.id));
      const ordered=card?(card.transactions||[]).map((tx,i)=>({tx,i})).sort((a,b)=>String(a.tx.date||'').localeCompare(String(b.tx.date||''))||a.i-b.i):[];
      let running=Number(card?.startingBalance||0),starting=null,ending=null;
      for(const item of ordered){
        const tx=item.tx;
        if(tx.id===t.id&&tx.type==='payment'){starting=Math.max(0,running);ending=Math.max(0,running+txSigned(tx));break;}
        running+=txSigned(tx);
      }
      const day=Number(card?.dueDay);
      const due=day>=1&&day<=31&&Number.isFinite(paidDate.getTime())?dueDateForMonth(paidDate.getFullYear(),paidDate.getMonth(),day):null;
      if(due&&due<paidDate)due.setTime(dueDateForMonth(paidDate.getFullYear(),paidDate.getMonth()+1,day).getTime());
      const fmt=d=>d?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Not set';
      return '<details class="payoff-payment payoff-recorded-payment" style="background:transparent !important;background-color:transparent !important"><summary style="background:transparent !important;background-color:transparent !important"><div class="payoff-main-row">'+
        '<div class="payoff-card-name"><strong>'+esc(t.card)+'</strong></div>'+
        '<div class="payoff-main-value"><span>Payment</span><strong style="color:#83e9ba">'+money(t.amount)+'</strong></div>'+
        '<div class="payoff-main-value"><span>Paid on</span><strong>'+dateText+'</strong></div>'+
        '<div class="payoff-details-label">Details <span>▾</span></div>'+
        '</div></summary><div class="payoff-details" style="background:transparent !important;background-color:transparent !important">'+
        '<div><span>Payment date</span><strong>'+dateText+'</strong></div>'+
        '<div><span>Amount paid</span><strong style="color:#83e9ba">'+money(t.amount)+'</strong></div>'+
        '<div><span>Ending balance</span><strong>'+(ending===null?'Unavailable':money(ending))+'</strong></div>'+
        '</div></details>';
    }).join('');

  const renderHistory=g=>{
    const endExclusive=new Date(g.date);
    if(frequency==='weekly')endExclusive.setDate(endExclusive.getDate()+7);
    else endExclusive.setMonth(endExclusive.getMonth()+1);
    const endISO=[endExclusive.getFullYear(),String(endExclusive.getMonth()+1).padStart(2,'0'),String(endExclusive.getDate()).padStart(2,'0')].join('-');
    // Reconstruct the ledger balance at period end from current balances and later transactions.
    const historicalRemaining=(data.cards||[]).reduce((sum,c)=>{
      const futureDelta=(c.transactions||[]).filter(t=>t.date>=endISO).reduce((v,t)=>v+txSigned(t),0);
      return sum+Math.max(0,balance(c)-futureDelta);
    },0);
    const recorded=renderRecorded(g.entries);
    const target=payoffBudget(frequency,g.period,payment);
    const fullyPaid=g.actual+0.005>=target;
    const unallocated=Math.max(0,Math.round((target-g.actual)*100)/100);
    // Only recommend an additional payment for the active period; past periods are history.
    let extraSuggestion='';
    if(unallocated>0.005&&g.date<=now&&now<endExclusive){
      const nextPayday=new Date(endExclusive);
      const candidates=cards.map(c=>{
        const outstanding=balance(c);
        const dueDay=Number(c.dueDay);
        if(outstanding<=0.005)return null;
        if(!(dueDay>=1&&dueDay<=31))return {card:c,bal:outstanding,due:null,needed:0,missing:true};
        let due=dueDateForMonth(now.getFullYear(),now.getMonth(),dueDay);
        if(due<now)due=dueDateForMonth(now.getFullYear(),now.getMonth()+1,dueDay);
        const prev=dueDateForMonth(due.getFullYear(),due.getMonth()-1,dueDay);
        const paid=(c.transactions||[]).filter(t=>t.type==='payment'&&t.date>isoDate(prev)&&t.date<=isoDate(now)).reduce((sum,t)=>sum+Math.max(0,Number(t.amount)||0),0);
        return {card:c,bal:outstanding,due,needed:Math.max(0,cardMinimum(c)-paid),missing:false};
      }).filter(Boolean);
      const urgent=candidates.filter(x=>x.due&&x.due<nextPayday&&x.needed>0.005).sort((a,b)=>a.due-b.due);
      const allocations=[];
      let available=unallocated;
      for(const x of urgent){
        if(available<=0.005)break;
        const amount=Math.min(available,x.needed,x.bal);
        if(amount<=0.005)continue;
        allocations.push({name:x.card.name,amount,reason:'Minimum due '+x.due.toLocaleDateString('en-US',{month:'short',day:'numeric'})});
        available=Math.max(0,available-amount);
      }
      if(available>0.005){
        const ranked=candidates.filter(x=>x.bal>0.005).sort((a,b)=>{
          const as=a.bal<150?0:1,bs=b.bal<150?0:1;
          return as-bs||(as===0?a.bal-b.bal:Number(b.card.apr||0)-Number(a.card.apr||0));
        });
        for(const x of ranked){
          if(available<=0.005)break;
          const already=allocations.filter(a=>a.name===x.card.name).reduce((sum,a)=>sum+a.amount,0);
          const amount=Math.min(available,Math.max(0,x.bal-already));
          if(amount<=0.005)continue;
          allocations.push({name:x.card.name,amount,reason:x.bal<150?'Small balance payoff':'Highest APR remaining'});
          available=Math.max(0,available-amount);
        }
      }
      // Display pending allocations using the exact same expandable card layout as future weeks.
      extraSuggestion=allocations.map(a=>{
        const candidate=candidates.find(x=>x.card.name===a.name);
        const c=candidate?.card;
        if(!c)return '';
        const bal=candidate.bal,amount=a.amount,ending=Math.max(0,bal-amount);
        const due=candidate.due;
        const recommended=due?new Date(due):new Date(now);
        if(due)recommended.setDate(recommended.getDate()-3);
        if(recommended<now)recommended.setTime(now.getTime());
        const fmt=d=>d?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Not set';
        return '<details class="payoff-payment payoff-pending-payment" style="background:transparent !important;background-color:transparent !important">'+
          '<summary style="background:transparent !important;background-color:transparent !important"><div class="payoff-main-row">'+
          '<div class="payoff-card-name"><strong>'+esc(a.name)+'</strong></div>'+
          '<div class="payoff-main-value"><span>Payment</span><strong>'+money(amount)+'</strong></div>'+
          '<div class="payoff-main-value"><span>Recommended</span><strong>'+fmt(recommended)+'</strong></div>'+
          '<div class="payoff-details-label">Details <span>▾</span></div></div></summary>'+
          '<div class="payoff-details" style="background:transparent !important;background-color:transparent !important">'+
          '<div><span>Scheduled payment</span><strong>'+fmt(now)+'</strong></div>'+
          '<div><span>Due date</span><strong>'+fmt(due)+'</strong></div>'+
          '<div><span>Starting balance</span><strong>'+money(bal)+'</strong></div>'+
          '<div><span>Interest</span><strong>Not yet posted</strong></div>'+
          '<div><span>Payment to make</span><strong>'+money(amount)+'</strong></div>'+
          '<div><span>Estimated ending balance</span><strong>'+money(ending)+'</strong></div>'+
          '</div></details>';
      }).join('');
      if(available>0.005)extraSuggestion+='<div style="padding:10px;color:#ffe1a1">Unallocated budget: '+money(available)+'</div>';

    }
    const periodState=fullyPaid?'paid':g.actual>0.005?'partial':'unpaid';
    const periodStyle=fullyPaid
      ?'background:var(--payoff-paid-bg,linear-gradient(120deg,#145348 0%,#10463e 55%,#0c3834 100%)) !important;background-color:var(--payoff-paid-base,#10463e) !important;border:1px solid var(--payoff-paid-edge,#31b78a) !important;box-shadow:var(--payoff-paid-shadow,inset 0 1px 0 rgba(149,255,204,.12)) !important'
      :g.actual>0.005
        ?'background:var(--payoff-partial-bg,linear-gradient(120deg,#554116 0%,#483b19 55%,#302d20 100%)) !important;background-color:var(--payoff-partial-base,#483b19) !important;border:1px solid var(--payoff-partial-edge,#d6a83f) !important;box-shadow:var(--payoff-partial-shadow,inset 0 1px 0 rgba(255,229,148,.12)) !important'
        :'';
    return '<details class="payoff-period payoff-period-collapsible payoff-history-period" data-payoff-state="'+periodState+'"'+(periodStyle?' style="'+periodStyle+'"':'')+'>'+
      '<summary class="payoff-period-summary" style="background:transparent !important;background-color:transparent !important;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr) minmax(0,1.5fr) auto;align-items:center">'+
      '<span class="payoff-period-summary-item"><small>Period</small><strong>'+(frequency==='weekly'?'Week ':'Month ')+g.period+'</strong>'+(target>0.005&&fullyPaid?'<small class="payoff-paid-label" style="display:block;color:#83e9ba;font-weight:700;margin-top:4px">✓ Paid in full</small>':'')+'</span>'+
      '<span class="payoff-period-summary-item"><small>Payment day</small><strong>'+g.date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})+'</strong></span>'+
      '<span class="payoff-period-summary-item"><small>Remaining balance</small><strong>'+money(historicalRemaining)+'</strong></span>'+
      '<span class="payoff-period-chevron" aria-hidden="true">▾</span></summary>'+
      '<div class="payoff-period-body"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center;padding:8px 4px 14px"><span>Payment budget: <strong>'+money(target)+'</strong></span><span style="color:'+(fullyPaid?'#83e9ba':'#f3ce7b')+';font-weight:700">Recorded: '+money(g.actual)+'</span></div>'+
      recorded+extraSuggestion+'</div></details>';
  };
  const minimumStatusHtml='<div class="payoff-minimum-status" style="margin:12px 0;padding:12px;border:1px solid #35577d;border-radius:12px;background:#132e4c"><strong>Monthly minimum payment status</strong><div style="font-size:12px;color:#afc6dd;margin:5px 0 10px">Recorded payments are estimated by due-date cycle. Confirm with your bank. Manual status applies only to the shown due date.</div>'+
    cards.map(c=>{const cycle=payoffCurrentCycle(c);if(!cycle)return '';
      const due=cycle.due.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
      const confirmed=Object.prototype.hasOwnProperty.call(data.minimumAmountOverrides||{},cycle.key);
      const manualSchedule=cycle.scheduledOverrides.filter(v=>v.freq===frequency).map(v=>v.amount);
      const planned=manualSchedule.length?Math.max(...manualSchedule):null;
      const status=cycle.manual?'Manually confirmed':cycle.satisfied?'Estimated satisfied':'Estimated remaining '+money(cycle.remaining);
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #315071"><div><strong>'+esc(c.name)+'</strong><div style="font-size:12px;color:#b9cbe0">Due '+due+' · '+status+' · '+(confirmed?'Confirmed minimum ':'Estimated minimum ')+money(cycle.minimum)+(planned!==null?' · Manual planned payment '+money(planned):'')+'</div></div><div style="display:flex;gap:5px;flex-shrink:0"><button type="button" data-minimum-amount-edit="'+esc(String(c.id))+'" style="padding:7px 9px;border:1px solid #4d9df2;border-radius:8px;background:#24516b;color:white;cursor:pointer">Edit min</button><button type="button" data-minimum-toggle="'+esc(String(c.id))+'" style="padding:7px 9px;border:1px solid #4d9df2;border-radius:8px;background:'+(cycle.manual?'#24516b':'#1251a0')+';color:white;cursor:pointer">'+(cycle.manual?'Undo confirmation':'Mark satisfied')+'</button></div></div>';
    }).join('')+'</div>';
  const renderFuture=g=>{
    const remaining=g.rows.reduce((sum,x)=>sum+x.end,0);
    const periodBudget=payoffBudget(frequency,g.period,payment);
    const manualIds=payoffCardOverrides()[frequency+':'+g.period]||{};
    const actualEntries=activeRecorded?.period===g.period?activeRecorded.entries:[];
    const actualTotal=actualEntries.reduce((sum,t)=>sum+t.amount,0);
    const rows=g.rows.filter(x=>x.payment>0.005).map(x=>{
      return '<details class="payoff-payment"><summary><div class="payoff-main-row">'+
        '<div class="payoff-card-name"><strong>'+esc(x.card)+'</strong></div>'+
        '<div class="payoff-main-value"><span>Payment</span><strong>'+money(x.payment)+'</strong></div>'+
        '<div class="payoff-main-value"><span>Recommended</span><strong>'+x.recommendedDate.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+'</strong></div>'+
        '<div class="payoff-details-label">Details <span>▾</span></div>'+
        '</div></summary>'+
        '<div class="payoff-details">'+
        '<div><span>Scheduled payment</span><strong>'+x.date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+'</strong></div>'+
        '<div><span>Due date</span><strong>'+x.dueDate.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+'</strong></div>'+
        '<div><span>Starting balance</span><strong>'+money(x.start)+'</strong></div>'+
        '<div><span>Interest</span><strong>'+money(x.interest)+'</strong></div>'+
        '<div><span>Planned payment</span><strong>'+money(x.payment)+'</strong></div>'+
        '<div><span>Manual adjustment</span><button type="button" data-payoff-card-edit="'+esc(String(x.cardId))+'" data-card-name="'+esc(x.card)+'" data-period="'+g.period+'" data-frequency="'+frequency+'" data-amount="'+x.payment+'" data-budget="'+periodBudget+'" style="padding:6px 10px;border:1px solid #4d9df2;border-radius:8px;background:#1251a0;color:#fff;cursor:pointer">✎ Correct bank minimum</button></div>'+
        '<div><span>Ending balance</span><strong>'+money(x.end)+'</strong></div>'+
        '</div></details>';
    }).join('');
    return '<details class="payoff-period payoff-period-collapsible">'+
      '<summary class="payoff-period-summary">'+
      '<span class="payoff-period-summary-item"><small>Period</small><strong>'+word+' '+g.period+'</strong>'+(periodBudget>0.005&&actualTotal+0.005>=periodBudget?'<small class="payoff-paid-label" style="display:block;color:#83e9ba;font-weight:700;margin-top:4px">✓ Paid in full</small>':'')+'</span>'+
      '<span class="payoff-period-summary-item"><small>Payment day</small><strong>'+g.date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+'</strong></span>'+
      '<span class="payoff-period-summary-item"><small>Remaining balance</small><strong>'+money(remaining)+'</strong></span>'+
      '<span class="payoff-period-chevron" aria-hidden="true">▾</span></summary>'+
      '<div class="payoff-period-body"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 4px 14px"><span>Payment budget: <strong>'+money(payoffBudget(frequency,g.period,payment))+'</strong></span><button type="button" data-payoff-edit="'+g.period+'" data-frequency="'+frequency+'" data-base="'+payment+'" style="padding:8px 12px;border:1px solid #4d9df2;border-radius:9px;background:#1251a0;color:white;font-weight:700;cursor:pointer">✎ Change payment</button></div>'+(actualEntries.length?'<div style="padding:8px;color:#83e9ba">Recorded: '+money(actualTotal)+' · Budget remaining: '+money(Math.max(0,periodBudget-actualTotal))+'</div>'+renderRecorded(actualEntries):'')+rows+'</div></details>';
  };
  const months=new Map();
  for(const [items,render] of [[historical,renderHistory],[[...groups.values()],renderFuture]])for(const g of items){
    const d=new Date(g.date),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    if(!months.has(key))months.set(key,[]);months.get(key).push({g,render});
  }
  const keys=[...months.keys()].sort(),table=$('#amortizationTable');
  let page=0;const count=Math.ceil(keys.length/6);
  table.innerHTML=warningsHtml+'<div id="payoffMonthPages"></div>';
  const host=table.querySelector('#payoffMonthPages');
  const draw=()=>{
    const visible=keys.slice(page*6,page*6+6);
    const nav=count>1?'<div class="payoff-page-nav"><button type="button" data-page-step="-1" '+(page===0?'disabled':'')+'>‹ Previous</button><strong>'+(page+1)+' / '+count+'</strong><button type="button" data-page-step="1" '+(page+1>=count?'disabled':'')+'>Next ›</button></div>':'';
    host.innerHTML=nav+visible.map(key=>'<details class="payoff-month-group" data-month="'+key+'"><summary><strong>'+new Date(key+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})+'</strong><span>'+months.get(key).length+' '+(frequency==='weekly'?'weeks':'periods')+'　›</span></summary><div class="payoff-month-content"></div></details>').join('')+(visible.length?'':'<div class="empty">No payoff schedule.</div>');
  };
  host.addEventListener('click',e=>{const b=e.target.closest('[data-page-step]');if(!b||b.disabled)return;page=Math.max(0,Math.min(count-1,page+Number(b.dataset.pageStep)));draw();});
  host.addEventListener('toggle',e=>{const d=e.target;if(!d.matches('.payoff-month-group')||!d.open)return;const body=d.querySelector('.payoff-month-content');if(!body.dataset.loaded){body.innerHTML=months.get(d.dataset.month).map(({g,render})=>render(g)).join('');body.dataset.loaded='1';}},true);
  draw();
}
// Initialize the optional manual first payment date to the next seven-day payday.
(function(){const field=document.querySelector('#firstPaymentDate');if(!field)return;const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+7);const local=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');field.value=local;field.addEventListener('change',()=>calculatePayoff());})();

 document.addEventListener('click',e=>{const b=e.target.closest('[data-recovery-period]');if(!b)return;const period=Number(b.dataset.recoveryPeriod),frequency=b.dataset.frequency,amount=Number(b.dataset.recoveryAmount);if(!confirm('Set this period only to '+money(amount)+'? Your regular budget stays unchanged.'))return;const state=JSON.parse(JSON.stringify(payoffOverrides())),entries=state[frequency]||[];const existing=entries.find(a=>a.period===period&&a.scope==='future');if(existing){alert('This period starts a recurring adjustment. Use Change payment to review it first.');return;}state[frequency]=entries.filter(a=>a.period!==period).concat([{period,amount,scope:'once'}]).sort((a,b)=>a.period-b.period);data.payoffAdjustments=state;autoSaveDatabase();calculatePayoff();});

document.addEventListener('click',e=>{if(!e.target.closest('#resetPayoffPlan'))return;if(!confirm('Reset all manual card allocations and budget adjustments for weekly and monthly plans? Actual transactions and regular budget will remain unchanged.'))return;data.payoffAdjustments={weekly:[],monthly:[]};data.payoffCardAdjustments={};autoSaveDatabase();calculatePayoff();});

let manualChangesOpen=false;
function manualChangesHtml(){
 const rows=[];
 const row=(label,amount,kind,key,id,scope)=>'<div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 0;border-top:1px solid #ffffff18"><span style="flex:1;min-width:140px">'+esc(label)+'<br><small>'+esc(scope)+'</small></span><strong>'+money(amount)+'</strong><button type="button" data-manual-action="edit" data-kind="'+kind+'" data-key="'+esc(key)+'" data-id="'+esc(id)+'">Edit</button><button type="button" data-manual-action="delete" data-kind="'+kind+'" data-key="'+esc(key)+'" data-id="'+esc(id)+'">Delete</button></div>';
 for(const freq of ['weekly','monthly'])for(const a of (payoffOverrides()[freq]||[]).slice().sort((a,b)=>a.period-b.period))rows.push(row((freq==='weekly'?'Week ':'Month ')+a.period+' budget',a.amount,'budget',freq,String(a.period),a.scope==='future'?'This and following periods':'One-time adjustment'));
 for(const [key,items] of Object.entries(payoffCardOverrides()))for(const [id,amount] of Object.entries(items||{})){const [freq,period]=key.split(':');const card=(data.cards||[]).find(c=>String(c.id)===id);rows.push(row((freq==='weekly'?'Week ':'Month ')+period+' — '+(card?.name||'Unknown card'),amount,'card',key,id,'Manual card payment'));}
 return '<details id="manualChangesList" '+(manualChangesOpen?'open':'')+' style="margin:12px 0;padding:12px 14px;border:1px solid #494b53;border-radius:10px"><summary style="cursor:pointer;font-weight:700">Manual payoff changes ('+rows.length+')</summary>'+ (rows.join('')||'<p>No manual adjustments.</p>')+'</details>';
}
document.addEventListener('toggle',e=>{if(e.target.id==='manualChangesList')manualChangesOpen=e.target.open},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-manual-action]');if(!b)return;const {kind,key,id,manualAction}=b.dataset;const remove=manualAction==='delete';if(remove&&!confirm('Delete this adjustment only?'))return;
 if(kind==='budget'){const state=JSON.parse(JSON.stringify(payoffOverrides())),list=state[key]||[],a=list.find(a=>String(a.period)===id);if(!a)return;if(remove)state[key]=list.filter(a=>String(a.period)!==id);else{const input=prompt('Budget amount',a.amount);if(input===null)return;const n=Number(input);if(!input.trim()||!Number.isFinite(n)||n<0){alert('Enter a nonnegative amount.');return;}const scope=prompt('Scope: once or future',a.scope);if(scope===null)return;if(!['once','future'].includes(scope)){alert('Enter once or future.');return;}a.amount=Math.round(n*100)/100;a.scope=scope;}data.payoffAdjustments=state;}
 else if(kind==='card'){const all=JSON.parse(JSON.stringify(payoffCardOverrides()));if(!Object.prototype.hasOwnProperty.call(all[key]||{},id))return;if(remove){delete all[key][id];if(!Object.keys(all[key]).length)delete all[key];}else{const input=prompt('Manual card payment amount',all[key][id]);if(input===null)return;const n=Number(input);if(!input.trim()||!Number.isFinite(n)||n<0){alert('Enter a valid amount.');return;}all[key][id]=Math.round(n*100)/100;}data.payoffCardAdjustments=all;}
 manualChangesOpen=true;autoSaveDatabase();calculatePayoff();
});

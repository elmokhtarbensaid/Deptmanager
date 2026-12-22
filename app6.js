// Statements are snapshots of recorded data. No report function saves or changes the database.
(()=>{
'use strict';
const types={business:'Business bills',personal:'Personal bills',bills:'All bills',cards:'Credit card balances',debt:'Credit card payments',transactions:'Detailed card transactions',income:'Income received',savings:'Savings contributions',all:'Complete financial statement'};
const defaults=['monthly','billSummary','schedule','payments','unpaid','shared','incomeDetail','charts'];
const labels={monthly:'Monthly summary',billSummary:'Bill-by-bill summary',schedule:'Detailed bill schedule',payments:'Detailed payment history',unpaid:'Unpaid bills',shared:'Shared bills and reimbursements',incomeDetail:'Income breakdown',charts:'Monthly charts'};
const cents=n=>Number.isFinite(Number(n))?Math.round(Number(n)*100):0;
const total=(rows,field='amount')=>rows.reduce((s,r)=>s+(r[field]||0),0);
const format=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const inRange=(d,a,z)=>billDateValid(d)&&d>=a&&d<=z;
const monthName=m=>new Date(m+'-01T12:00:00').toLocaleDateString('en-US',{month:'short',year:'numeric'});
// Compact exact month runs; separate gaps so skipped months are never implied.
function selectedMonthLabel(months){
 const runs=[];let start='',end='';
 const ordinal=m=>Number(m.slice(0,4))*12+Number(m.slice(5));
 const flush=()=>{if(!start)return;runs.push(start===end?monthName(start):start.slice(0,4)===end.slice(0,4)?monthName(start).split(' ')[0]+' - '+monthName(end):monthName(start)+' - '+monthName(end))};
 for(const month of months){if(!start){start=end=month;continue}if(ordinal(month)===ordinal(end)+1)end=month;else{flush();start=end=month}}flush();return runs.join(', ');
}
const category=b=>b.category==='business'?'Business':'Personal';
const billLabel=b=>String(b.name||'Unnamed bill');
const sortDate=(a,b)=>a.date.localeCompare(b.date)||String(a.name).localeCompare(String(b.name));
const monthsBetween=(a,z)=>{const arr=[];let y=+a.slice(0,4),m=+a.slice(5,7);while(arr.length<1200){let key=y+'-'+String(m).padStart(2,'0');if(key>z.slice(0,7))break;arr.push(key);if(++m===13){m=1;y++}}if(arr.at(-1)!==z.slice(0,7))throw Error('Choose a date range of 100 years or less.');return arr};
// Running balances use earlier transactions too, even if a date filter hides them.
function cardHistory(cards,from,cutoff){
 return cards.flatMap((c,index)=>{
  let running=cents(c.startingBalance);const rows=[];
  for(const t of [...(c.transactions||[])].sort((a,b)=>a.date.localeCompare(b.date)||String(a.id||'').localeCompare(String(b.id||'')))){
   if(!billDateValid(t.date)||t.date>cutoff)continue;
   const amount=cents(t.amount),signed=['payment','credit'].includes(t.type)?-amount:amount;running+=signed;
   if(t.date>=from)rows.push({date:t.date,name:String(c.name||'Card'),cardKey:String(c.id??index),type:t.type,amount,signed,balanceAfter:Math.max(0,running),note:String(t.description||'')});
  }
  return rows;
 });
}
function currentCardRows(state,cards,now){
 const month=Number(now.slice(5,7))-1,year=Number(now.slice(0,4));
 return cards.map(c=>{
  const amount=Math.max(0,cents(c.startingBalance)+(c.transactions||[]).filter(t=>billDateValid(t.date)&&t.date<=now).reduce((sum,t)=>sum+(['payment','credit'].includes(t.type)?-1:1)*cents(t.amount),0));
  const limit=cents(c.creditLimit),day=Number(c.dueDay)||1,dueFor=m=>billISO(new Date(year,m,Math.min(day,new Date(year,m+1,0).getDate()),12));
  let due=dueFor(month);if(due<now)due=dueFor(month+1);
  const recorded=state.minimumAmountOverrides?.[String(c.id)+'|'+due]??(!c.statementMinimumCycle?c.statementMinimum:null);
  const minimum=recorded!=null&&Number.isFinite(Number(recorded))?Math.min(amount,Math.max(0,cents(recorded))):cents(cardMinimum(c,amount/100));
  return {name:String(c.name||'Card'),issuer:String(c.issuer||'-'),amount,limit,apr:Number(c.apr)||0,minimum,dueDay:c.dueDay||'-'};
 });
}
function collect(state,options,now=billISO(new Date()),rowsForRange=billRows){
 const {type,billId='',cardId='',billIds=null,cardIds=null}=options;
 const selectedMonths=type==='cards'||options.months==null?null:billMonths(options.months);
 if(selectedMonths!==null&&(!selectedMonths.length||selectedMonths.length>1200))throw Error('Select between 1 and 1200 months.');
 const last=selectedMonths?.at(-1);
 const from=type==='cards'?now:selectedMonths?selectedMonths[0]+'-01':options.from,to=type==='cards'?now:selectedMonths?billISO(new Date(+last.slice(0,4),+last.slice(5),0,12)):options.to;

 if(!Object.hasOwn(types,type)||!billDateValid(from)||!billDateValid(to)||from>to)throw Error('Choose a valid statement date range.');
 const months=selectedMonths||monthsBetween(from,to),monthSet=selectedMonths?new Set(selectedMonths):null,inMonths=d=>!monthSet||monthSet.has(d.slice(0,7)),cutoff=to<now?to:now,actualDate=d=>inRange(d,from,cutoff)&&inMonths(d);
 const periodLabel=selectedMonths?selectedMonthLabel(selectedMonths):from+' to '+to;

 const cards=(state.cards||[]).filter(c=>(!cardId||String(c.id)===cardId)&&(cardIds===null||cardIds.includes(String(c.id)))),chosenCard=cardId||cardIds!==null?cards.map(c=>String(c.name||'Card')).join(', '):'';
 if(type==='cards')return {type,from,to,now,chosenCard,cardBalances:currentCardRows(state,cards,now)};
 if(type==='transactions')return {type,from,to,now,chosenCard,periodLabel,selectedMonths,transactions:cardHistory(cards,from,cutoff).filter(t=>inMonths(t.date)).sort(sortDate)};
 const billsEnabled=['business','personal','bills','all'].includes(type),debtEnabled=['debt','all'].includes(type),incomeEnabled=['income','all'].includes(type),savingsEnabled=['savings','all'].includes(type);
 const bills=billsEnabled?(state.bills||[]).filter(b=>(type==='bills'||type==='all'||category(b).toLowerCase()===type)&&(!billId||String(b.id)===billId)&&(billIds===null||billIds.includes(String(b.id)))):[];
 const chosen=new Set(bills),schedule=[],payments=[],receipts=[],shared=[],sharedKeys=new Map();
 const mark=(b,key)=>{if(!sharedKeys.has(b))sharedKeys.set(b,new Set());sharedKeys.get(b).add(key)};
 const occurrence=(b,key,d,estimated)=>{const own=cents(billAmount(b,key)),full=cents(billFullAmount(b,key)),pd=b.paid?.[key]?billCashDate(b,key):null;
   const paid=!!pd&&billDateValid(pd)&&pd<=cutoff;
   return {b,key,date:d,name:billLabel(b),category:category(b),own,full,paid,paidDate:paid?pd:'',estimated:!!estimated&&!paid,status:paid?'Paid':d<=cutoff?'Unpaid':'Upcoming'};
 };
 if(billsEnabled)for(const x of (selectedMonths?selectedMonths.flatMap(m=>rowsForRange(m+'-01',billISO(new Date(+m.slice(0,4),+m.slice(5),0,12)))):rowsForRange(from,to))){
   if(!chosen.has(x.b)||!inMonths(x.date))continue;const key=billKey(x),row=occurrence(x.b,key,x.date,x.estimated||x.b.amountType==='variable'&&x.b.actual?.[key]==null);
   schedule.push(row);mark(x.b,key);
 }
 for(const b of bills){
   for(const [key,paid] of Object.entries(b.paid||{})){
     if(!paid)continue;
     const date=billCashDate(b,key);if(!actualDate(date))continue;
     payments.push({b,key,date,name:billLabel(b),category:category(b),due:billScheduledDate(b,key),amount:cents(billCashAmount(b,key)),legacy:b.cashPaidSources?.[key]==='inferred'||!billDateValid(b.cashPaidDates?.[key])||b.cashPaidAmounts?.[key]==null});mark(b,key);
   }
   for(const [key,list] of Object.entries(b.reimbursements||{}))for(const r of (Array.isArray(list)?list:[])){
     if(!actualDate(r.date))continue;
     receipts.push({b,key,date:r.date,name:billLabel(b),category:category(b),due:billScheduledDate(b,key),amount:cents(r.amount)});mark(b,key);
   }
 }
 for(const [b,keys] of sharedKeys)for(const key of keys){
   if(!billIsShared(b,key))continue;
   const row=occurrence(b,key,billScheduledDate(b,key),b.amountType==='variable'&&b.actual?.[key]==null);
   const received=(b.reimbursements?.[key]||[]).filter(r=>billDateValid(r.date)&&r.date<=cutoff).reduce((s,r)=>s+cents(r.amount),0);
   shared.push({...row,received,outstanding:Math.max(0,row.full-row.own-received)});
 }
 const debt=debtEnabled?cardHistory(type==='debt'?cards:state.cards||[],from,cutoff).filter(t=>t.type==='payment'&&inMonths(t.date)):[];
 const income=incomeEnabled?(state.incomes||[]).filter(r=>actualDate(r.date)).map(r=>({date:r.date,name:String(r.source||'Other'),amount:cents(r.amount),note:String(r.note||'')})):[];
 const savings=savingsEnabled?(state.goals||[]).flatMap(g=>(g.contributions||[]).filter(r=>actualDate(r.date)).map(r=>({date:r.date,name:String(g.name||'Goal'),amount:cents(r.amount)}))):[];
 for(const rows of [schedule,payments,receipts,shared,debt,income,savings])rows.sort(sortDate);
 const due=total(schedule,'own'),full=total(schedule,'full'),paidDue=total(schedule.filter(r=>r.paid),'own'),unpaid=due-paidDue,overdue=total(schedule.filter(r=>!r.paid&&r.date<=cutoff),'own'),grossPaid=total(payments),reimbursed=total(receipts);
 const totals={due,full,paidDue,unpaid,overdue,grossPaid,reimbursed,net:grossPaid-reimbursed,debt:total(debt),income:total(income),savings:total(savings)};
 const monthly=months.map(m=>{const match=r=>r.date.slice(0,7)===m,s=schedule.filter(match),p=payments.filter(match),r=receipts.filter(match);return {month:m,due:total(s,'own'),paidDue:total(s.filter(r=>r.paid),'own'),unpaid:total(s.filter(r=>!r.paid),'own'),grossPaid:total(p),received:total(r),net:total(p)-total(r),debt:total(debt.filter(match)),income:total(income.filter(match)),savings:total(savings.filter(match))}});
 const groups=bills.map(b=>{const s=schedule.filter(r=>r.b===b),p=payments.filter(r=>r.b===b),r=receipts.filter(r=>r.b===b);return {name:billLabel(b),category:category(b),due:total(s,'own'),unpaid:total(s.filter(x=>!x.paid),'own'),grossPaid:total(p),received:total(r),paymentCount:p.length,hasRecords:!!(s.length||p.length||r.length)}}).filter(r=>r.hasRecords).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 return {type,from,to,cutoff,now,months,selectedMonths,periodLabel,chosenCard:type==='debt'?chosenCard:'',billsEnabled,debtEnabled,incomeEnabled,savingsEnabled,chosenBill:billId||billIds!==null?bills.map(b=>billLabel(b)).join(', '):'',schedule,payments,receipts,shared,debt,income,savings,totals,monthly,groups};
}
function buildReport(m,selected=defaults){
 const include=s=>selected.includes(s),f=format, sections=[], summary=[];
 const table=(title,headers,widths,rows,note='',right=[])=>sections.push({kind:'table',title,headers,widths,rows,note,right});
 const bars=(title,data)=>sections.push({kind:'chart',title,data});
 const add=(label,amount)=>summary.push([label,f(amount)]);
 const selectionLabel=label=>label.length>120?'Selected records':label;
 const periodText=m.periodLabel||m.from+' to '+m.to,periodDetail=periodText.length>200?periodText:'';
 const periodSubtitle=(label='')=>(label?selectionLabel(label)+' | ':'')+(periodDetail?m.selectedMonths.length+' selected months':periodText);

 if(m.type==='cards'){
   const rows=m.cardBalances;add('Total outstanding balance',total(rows));add('Total credit limit',total(rows,'limit'));add('Monthly minimums',total(rows,'minimum'));
   table('Statement summary',['Measure','Amount'],[365,175],summary,'Current recorded balances. Minimums use saved amounts when available; otherwise estimates. Not an official lender statement.',[1]);
   table('Credit card balances',['Card / issuer','Balance','Credit limit','APR','Minimum','Due day'],[155,87,87,60,91,60],rows.map(r=>[r.name+'\n'+r.issuer,f(r.amount),f(r.limit),r.apr.toFixed(2)+'%',f(r.minimum),String(r.dueDay)]),'As of '+m.now+'. Includes the recorded starting balance and transactions through this date.',[1,2,3,4,5]);
   return {title:types[m.type],subtitle:(m.chosenCard?selectionLabel(m.chosenCard)+' | ':'')+'Current recorded balances as of '+m.now,generated:m.now,sections};
 }
 if(m.type==='transactions'){
   const rows=m.transactions,counts=kind=>total(rows.filter(r=>r.type===kind));
   add('Payments',counts('payment'));add('Credits',counts('credit'));add('Charges',total(rows.filter(r=>!['payment','credit'].includes(r.type))));summary.push(['Transaction count',String(rows.length)]);
   table('Statement summary',['Measure','Amount'],[365,175],summary,'Based on app records, not a verified bank or lender statement.',[1]);
   const cards=[...new Set(rows.map(r=>r.cardKey))];
   for(const key of cards){const group=rows.filter(r=>r.cardKey===key);table(group[0].name+' - transaction history',['Date','Type','Description','Amount','Balance after'],[90,75,185,90,100],group.map(r=>[r.date,r.type,r.note||'-',f(r.signed),f(r.balanceAfter)]),'Balance after includes the starting balance and all earlier recorded transactions, even outside the selected period.',[3,4])}
   if(!cards.length)table('Transaction history',['Date','Type','Description','Amount','Balance after'],[90,75,185,90,100],[],'No matching records.',[3,4]);
   return {title:types[m.type],subtitle:periodSubtitle(m.chosenCard),periodDetail,generated:m.now,sections};
 }
 const t=m.totals,showShared=m.billsEnabled&&include('shared')&&(m.shared.length>0||m.receipts.length>0);
 if(m.billsEnabled){
   if(showShared){
     add('Scheduled bills - your share',t.due);add('Scheduled bills - full amount',t.full);add('Your share of paid bills',t.paidDue);add('Unpaid bills - your share',t.unpaid);add('Past due - your share',t.overdue);add('Upcoming bills - your share',t.unpaid-t.overdue);
     add('Full bill payments in period',t.grossPaid);add('Reimbursements received in period',t.reimbursed);add('Net bill outflow',t.net);
     if(m.months.length>1)add('Average monthly bills - your share',Math.round(t.due/m.months.length));
   }else{
     add('Total bills',t.due);add('Scheduled bills paid',t.paidDue);add('Payments made in period',t.grossPaid);add('Total unpaid',t.unpaid);add('Unpaid bills already due',t.overdue);add('Upcoming bills',t.unpaid-t.overdue);
     if(m.months.length>1)add('Average monthly bills',Math.round(t.due/m.months.length));
   }
 }
 if(m.debtEnabled){add('Credit card payments (separate)',t.debt);if(m.type==='debt')summary.push(['Payment count',String(m.debt.length)])}
 if(m.incomeEnabled)add('Income received',t.income);
 if(m.savingsEnabled)add('Savings contributions',t.savings);
 const detailNote=(m.billsEnabled?(showShared?'Scheduled totals use the due date and your share. Payments and reimbursements use their actual dates. ':'Totals reflect bills scheduled in the selected period. Payments made in period are cash payments by payment date; scheduled bills paid are obligations due in this period. These can differ. ')+'Bill status as of '+m.cutoff+'. ':'')+'These are app records, not a verified bank or tax statement.';
 table('Statement summary',['Measure','Amount'],[365,175],summary,detailNote,[1]);
 if(m.billsEnabled&&['bills','all'].includes(m.type)){
   const rows=['Business','Personal'].map(c=>{const s=m.schedule.filter(r=>r.category===c),p=m.payments.filter(r=>r.category===c),r=m.receipts.filter(r=>r.category===c);return showShared?[c,f(total(s,'own')),f(total(s.filter(x=>!x.paid),'own')),f(total(p)),f(total(r)),f(total(p)-total(r))]:[c,f(total(s,'own')),f(total(s.filter(x=>x.paid),'own')),f(total(s.filter(x=>!x.paid),'own'))]});
   table('Business and personal breakdown',showShared?['Category','Own bills due','Unpaid own','Full paid','Reimbursed','Net outflow']:['Category','Total bills','Paid','Unpaid'],showShared?[100,88,88,88,88,88]:[180,120,120,120],rows,'Card repayments are excluded.',showShared?[1,2,3,4,5]:[1,2,3]);
 }
 if(m.billsEnabled&&include('monthly'))table('Monthly bill summary',showShared?['Month','Own bills due','Unpaid own','Full paid','Reimbursed','Net outflow']:['Month','Total bills','Paid','Unpaid'],showShared?[100,88,88,88,88,88]:[180,120,120,120],m.monthly.map(r=>showShared?[monthName(r.month),f(r.due),f(r.unpaid),f(r.grossPaid),f(r.received),f(r.net)]:[monthName(r.month),f(r.due),f(r.due-r.unpaid),f(r.unpaid)]),showShared?'Payments and reimbursements are grouped by actual dates; bills by due dates.':'Bills are grouped by their current due dates.',showShared?[1,2,3,4,5]:[1,2,3]);
 if((m.debtEnabled||m.incomeEnabled||m.savingsEnabled)&&include('monthly')){
   const fields=[['Month','month'],...(m.incomeEnabled?[['Income received','income']]:[]),...(m.debtEnabled?[['Card payments','debt']]:[]),...(m.savingsEnabled?[['Savings contributions','savings']]:[])];
   const widths=[120,...Array(fields.length-1).fill(420/(fields.length-1))];
   table('Monthly recorded activity',fields.map(x=>x[0]),widths,m.monthly.map(r=>fields.map((x,i)=>i?f(r[x[1]]):monthName(r.month))),'Card repayments and savings are reported separately, not added to bill expenses.',fields.slice(1).map((_,i)=>i+1));
 }
 if(include('charts')){
   const values=m.billsEnabled?[showShared?'Paid bills by due month - your share':'Paid bills by due month','paidDue']:m.incomeEnabled?['Recorded income received','income']:m.debtEnabled?['Recorded credit card payments','debt']:['Recorded savings contributions','savings'];
   for(let i=0;i<m.monthly.length;i+=12)bars(values[0]+(m.billsEnabled?'':' by month'),m.monthly.slice(i,i+12).map(r=>[monthName(r.month),r[values[1]]]));
 }
 if(m.billsEnabled&&include('billSummary'))table('Bill-by-bill breakdown',showShared?['Bill / category','Own due','Unpaid own','Full paid','Received','Payments']:['Bill / category','Total bills','Paid','Unpaid','Payments'],showShared?[174,76,76,76,76,62]:[200,90,90,90,70],m.groups.map(r=>showShared?[r.name+'\n'+r.category,f(r.due),f(r.unpaid),f(r.grossPaid),f(r.received),String(r.paymentCount)]:[r.name+'\n'+r.category,f(r.due),f(r.due-r.unpaid),f(r.unpaid),String(r.paymentCount)]),showShared?'Payments and receipts can relate to bills scheduled outside this period.':'Payment counts use actual payment dates, including payments for bills due outside the period.',showShared?[1,2,3,4,5]:[1,2,3,4]);
 const needsReview=r=>r.paid&&(r.b.cashPaidSources?.[r.key]==='inferred'||!billDateValid(r.b.cashPaidDates?.[r.key])||r.b.cashPaidAmounts?.[r.key]==null);
 const reviewNote=' * Actual payment date or amount was not separately confirmed by an earlier app version.';
 const dueRows=rows=>rows.map(r=>[r.name+'\n'+r.category,r.date,f(r.own),...(showShared?[f(r.full)]:[]),(r.paidDate||'-')+(needsReview(r)?'*':''),r.status+(r.estimated?' / Estimated':'')]);
 const dueWidths=showShared?[160,77,76,76,77,74]:[220,80,80,80,80],dueHeads=['Bill / category','Due date',...(showShared?['Your share','Full amount']:['Amount']),'Payment date','Status'],dueRight=showShared?[2,3]:[2];
 if(m.billsEnabled&&include('schedule'))table('Detailed bill schedule',dueHeads,dueWidths,dueRows(m.schedule),'Payment date uses the saved payment date.'+(m.schedule.some(needsReview)?reviewNote:''),dueRight);
 if(m.billsEnabled&&include('payments'))table('Bill payment history',['Payment date','Bill / category','Due date',showShared?'Full paid':'Amount paid'],[90,250,90,110],m.payments.map(r=>[r.date+(r.legacy?'*':''),r.name+'\n'+r.category,r.due,f(r.amount)+(r.legacy?'*':'')]),'Payments may relate to bills due outside the selected period.'+(m.payments.some(r=>r.legacy)?reviewNote:''),[3]);
 if(m.billsEnabled&&include('unpaid'))table('Unpaid and upcoming bills',dueHeads,dueWidths,dueRows(m.schedule.filter(r=>!r.paid)),'Includes unpaid bills scheduled in the selected months or date range, not outstanding bills from earlier periods.',dueRight);
 if(showShared){
   table('Shared bill breakdown',['Bill / date','Full bill','Your share','Others share','Received by cutoff','Outstanding'],[145,75,75,80,90,75],m.shared.map(r=>[r.name+'\n'+r.date,f(r.full),f(r.own),f(r.full-r.own),f(r.received),f(r.outstanding)]),'For shared occurrences relevant to the period. Received by cutoff can include receipts from before the period; outstanding is not an additional bill expense.',[1,2,3,4,5]);
   table('Reimbursement payment history',['Received date','Bill / category','Bill date','Amount'],[95,245,100,100],m.receipts.map(r=>[r.date+(r.legacy?'*':''),r.name+'\n'+r.category,r.due,f(r.amount)+(r.legacy?'*':'')]),'Only reimbursements with receipt dates in the selected period.',[3]);
 }
 if(m.debtEnabled&&include('payments'))table('Credit card payment history',['Date','Card','Description','Amount','Balance after'],[80,125,150,85,100],m.debt.map(r=>[r.date,r.name,r.note||'-',f(r.amount),f(r.balanceAfter)]),'Credit card payments are transfers to debt, not additional business or personal bill expenses. Balance after includes earlier transactions.',[3,4]);
 if(m.incomeEnabled&&include('incomeDetail')){
   const sources=[...new Set(m.income.map(r=>r.name))].sort();
   table('Income by source',['Source','Records','Amount'],[300,100,140],sources.map(s=>{const rows=m.income.filter(r=>r.name===s);return [s,String(rows.length),f(total(rows))]}),'Only recorded income received in the selected period.',[1,2]);
   table('Income history',['Date','Source','Note','Amount'],[95,110,230,105],m.income.map(r=>[r.date,r.name,r.note||'-',f(r.amount)]),'',[3]);
 }
 if(m.savingsEnabled&&include('payments')){
   const goals=[...new Set(m.savings.map(r=>r.name))].sort();
   table('Savings by goal',['Goal','Contributions','Amount'],[300,100,140],goals.map(s=>{const rows=m.savings.filter(r=>r.name===s);return [s,String(rows.length),f(total(rows))]}),'Includes dated contributions only, not beginning balances.',[1,2]);
   table('Savings contribution history',['Date','Goal','Amount'],[95,315,130],m.savings.map(r=>[r.date,r.name,f(r.amount)]),'',[2]);
 }
 return {title:types[m.type],subtitle:periodSubtitle(m.chosenBill||m.chosenCard),periodDetail,generated:m.now,sections};
}
// A small dependency-free paginated document renderer. PDF and on-screen preview use the same layout.
const W=612,H=792,M=36,END=746,ink='#202b35',muted='#52616b',teal='#285d66',edge='#d7e0e3',pale='#eef4f5';
const winAnsi={8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
function printable(s){return Array.from(String(s??'').replace(/\r/g,'').replace(/\t/g,' '),c=>{const n=c.codePointAt(0);if(n===10||(n>=32&&n<=126)||(n>=160&&n<=255)||winAnsi[n])return c;return c.normalize('NFKD').replace(/[^\x20-\x7e]/g,'')||'?'}).join('')}
const fontWidths=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,278,556,278,278,278,278,278,278,278,278,278,278,278,556,278,556,556,278,278,278,278,278,278,278,278,278,278,278,278,556,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,278,611,278,278,278,278,278,278,278,278,278,278,278,611,278,611,611,278,278,278,278,278,278,278,278,278,278,278,278,611,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
function textWidth(s,size,bold=false){let w=0;for(const c of printable(s)){const cp=c.codePointAt(0),code=winAnsi[cp]||cp;w+=fontWidths[bold?1:0][code-32]||556}return w*size/1000}
function wrap(value,width,size,bold=false){
 const lines=[];
 for(const para of printable(value).split('\n')){
  let line='';for(const word of para.split(/\s+/).filter(Boolean)){
   if(line&&textWidth(line+' '+word,size,bold)>width){lines.push(line);line=''}
   if(textWidth(word,size,bold)>width){let chunk='';for(const ch of word){if(chunk&&textWidth(chunk+ch,size,bold)>width){lines.push(chunk);chunk=''}chunk+=ch}line=chunk}
   else line+=(line?' ':'')+word;
  }lines.push(line);
 }return lines.length?lines:[''];
}
function paginate(report,hasLogo=false){
 const pages=[];let page,y;
 const put=op=>page.push(op);
 const text=(s,x,top,size=10,bold=false,color=ink,align='left')=>put({type:'text',s:printable(s),x,top,size,bold,color,align});
 const rect=(x,top,w,h,fill)=>put({type:'rect',x,top,w,h,fill});
 const line=(x,top,x2,color=edge)=>put({type:'line',x,top,x2,color});
 function newPage(){
  page=[];pages.push(page);if(hasLogo)put({type:'logo',x:M,top:27,w:38,h:38});
  text('PERSONAL FINANCE MANAGER',M+(hasLogo?47:0),34,11,true,teal);
  text(report.title,M+(hasLogo?47:0),50,17,true);
  const subtitleLines=wrap(report.subtitle,W-2*M,9);subtitleLines.forEach((l,i)=>text(l,M,78+i*12,9,false,muted));
  text('Generated '+report.generated,W-M,34,8,false,muted,'right');const ruleY=94+(subtitleLines.length-1)*12;line(M,ruleY,W-M,teal);y=ruleY+13;
 }
 function ensure(h){if(y+h>END)newPage()}
 function title(s){text(s,M,y,13,true,teal);y+=22}
 function note(s){if(!s)return;const lines=wrap(s,W-2*M,8.5);ensure(lines.length*12+8);for(const l of lines){text(l,M,y,8.5,false,muted);y+=12}y+=7}
 function header(sec){let x=M;const lines=sec.headers.map((h,i)=>wrap(h,sec.widths[i]-12,8.5,true)),h=Math.max(22,...lines.map(l=>l.length*10+10));rect(M,y,W-2*M,h,pale);for(let i=0;i<lines.length;i++){const right=sec.right.includes(i);lines[i].forEach((l,j)=>text(l,x+(right?sec.widths[i]-6:6),y+6+j*10,8.5,true,teal,right?'right':'left'));x+=sec.widths[i]}y+=h;line(M,y,W-M)}
 newPage();
 if(report.periodDetail){for(const l of wrap('Included months: '+report.periodDetail,W-2*M,8.5)){ensure(12);text(l,M,y,8.5,false,muted);y+=12}y+=7}
 for(const sec of report.sections){
  if(sec.kind==='chart'){
   const needed=22+sec.data.length*17+12;ensure(needed);title(sec.title);
   const max=Math.max(1,...sec.data.map(x=>Math.max(0,x[1]))),barX=M+102,barWidth=342;
   for(const [name,amount] of sec.data){text(name,M,y+3,9);rect(barX,y+1,barWidth,11,pale);if(amount>0)rect(barX,y+1,barWidth*amount/max,11,teal);text(format(amount),W-M,y+3,9,false,ink,'right');y+=17}y+=12;continue;
  }
  ensure(70);title(sec.title);header(sec);
  if(!sec.rows.length){text('No matching records.',M+6,y+9,9,false,muted);y+=27}
  for(const [index,row] of sec.rows.entries()){
   const wrapped=row.map((v,i)=>wrap(v,sec.widths[i]-13,9));
   // Split exceptionally long notes across rows/pages instead of clipping.
   let offset=0,maxLines=Math.max(...wrapped.map(v=>v.length));const fullHeight=Math.max(22,maxLines*11+9);
   // Normal rows move intact to a new page; only rows too tall for a page can split.
   if(y+fullHeight>END&&fullHeight<=END-180){newPage();title(sec.title+' (continued)');header(sec)}
   do{
    if(y+22>END){newPage();title(sec.title+' (continued)');header(sec)}
    const count=Math.min(maxLines-offset,Math.max(1,Math.floor((END-y-10)/11))),h=Math.max(22,count*11+9);
    if(y+h>END){newPage();title(sec.title+' (continued)');header(sec);continue}
    if(index%2===1)rect(M,y,W-2*M,h,'#f8fafb');
    let x=M;wrapped.forEach((ls,i)=>{const right=sec.right.includes(i);ls.slice(offset,offset+count).forEach((s,j)=>text(s,x+(right?sec.widths[i]-6:6),y+5+j*11,9,false,ink,right?'right':'left'));x+=sec.widths[i]});y+=h;line(M,y,W-M);offset+=count;
   }while(offset<maxLines);
  }
  y+=8;note(sec.note);y+=10;
 }
 for(let i=0;i<pages.length;i++){page=pages[i];line(M,759,W-M);text('Recorded financial activity - Personal Finance Manager',M,767,8,false,muted);text('Page '+(i+1)+' of '+pages.length,W-M,767,8,false,muted,'right')}
 return pages;
}
const color=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
const n=v=>Number(v.toFixed(2));
function pdfString(s){return '('+Array.from(printable(s),c=>{const x=c.codePointAt(0),v=winAnsi[x]||x;if(v===40||v===41||v===92)return '\\'+String.fromCharCode(v);if(v<32||v>126)return '\\'+v.toString(8).padStart(3,'0');return c}).join('')+')'}
function buildPdf(pages,logo=null){
 const objects=[null,'','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 let logoId=0;if(logo?.hex){logoId=objects.length;const stream=logo.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+logo.width+' /Height '+logo.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 const kids=[];
 for(const page of pages){
  let stream='';
  for(const op of page){
   if(op.type==='rect')stream+=color(op.fill)+' rg '+n(op.x)+' '+n(H-op.top-op.h)+' '+n(op.w)+' '+n(op.h)+' re f\n';
   else if(op.type==='line')stream+=color(op.color)+' RG 0.5 w '+n(op.x)+' '+n(H-op.top)+' m '+n(op.x2)+' '+n(H-op.top)+' l S\n';
   else if(op.type==='path'&&op.points.length>1)stream+=color(op.color)+' RG 1.4 w 1 J 1 j '+op.points.map(([x,y],i)=>n(x)+' '+n(H-y)+(i?' l ':' m ')).join('')+'S\n';
   else if(op.type==='logo'&&logoId)stream+='q '+op.w+' 0 0 '+op.h+' '+op.x+' '+(H-op.top-op.h)+' cm /Logo Do Q\n';
   else if(op.type==='text'){const x=op.align==='right'?op.x-textWidth(op.s,op.size,op.bold):op.x;stream+='BT /'+(op.bold?'F2':'F1')+' '+op.size+' Tf '+color(op.color)+' rg 1 0 0 1 '+n(x)+' '+n(H-op.top-op.size*0.84)+' Tm '+pdfString(op.s)+' Tj ET\n'}
  }
  const content=objects.length;objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const id=objects.length;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+(logoId?' /XObject << /Logo '+logoId+' 0 R >>':'')+' >> /Contents '+content+' 0 R >>');
 }
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}
window.financeStatements={collect,buildReport,paginate,buildPdf,types,defaults,labels};
function init(){
 const $=id=>document.getElementById(id),form=$('financeStatementForm');if(!form)return;
 const type=$('financeStatementType'),monthButton=$('financeStatementMonths'),bill=$('financeStatementBill'),card=$('financeStatementCard'),preview=$('financeStatementPreview'),status=$('financeStatementStatus'),actions=$('financeStatementActions'),generate=$('financeStatementGenerate');
 const now=billISO(new Date());let selectedMonths=[now.slice(0,7)],periodMode='months',dateRange={from:now.slice(0,7)+'-01',to:now};const billSelections=new Map(),cardSelections=new Map();
 let snapshot=null,request=0,logoPromise;
 const open=()=>document.documentElement.dataset.appAccess==='open';
 function invalidate(){request++;snapshot=null;preview.replaceChildren();preview.classList.remove('statement-actual-size');$('financeStatementZoom').textContent='Actual size';preview.hidden=true;actions.hidden=true;status.textContent='';generate.disabled=false}
 function billGroups(){return billFilterGroups().filter(g=>g.id!=='debt'&&(type.value==='bills'||type.value==='all'||g.id===type.value))}
 function selectionFor(map){return map.get(type.value)??null}
 function updateBills(){
  const enabled=['business','personal','bills','all'].includes(type.value);$('financeStatementBillWrap').hidden=!enabled;
  if(enabled)filterButton(bill,billGroups().flatMap(g=>g.options),selectionFor(billSelections),'All bills','bills');
 }
 function updateCards(){
  const enabled=['cards','debt','transactions'].includes(type.value);$('financeStatementCardWrap').hidden=!enabled;
  if(enabled)filterButton(card,creditCardFilterGroups().flatMap(g=>g.options),selectionFor(cardSelections),'All cards','cards');
 }
 function updateControls(){
   const balanceOnly=type.value==='cards',cardHistoryType=['debt','transactions'].includes(type.value);
   if(!cardHistoryType&&(periodMode==='all'||periodMode==='custom'&&(!dateRange.from||!dateRange.to)))periodMode='months';
   $('financeStatementPeriodWrap').hidden=balanceOnly;updateBills();updateCards();
   if(periodMode==='custom'){monthButton.textContent=(dateRange.from||'First recorded date')+' – '+(dateRange.to||'Today');monthButton.title=monthButton.textContent}
   else if(periodMode==='all'){monthButton.textContent='All recorded dates';monthButton.title=monthButton.textContent}
   else monthFilterButton(monthButton,selectedMonths);
   $('financeStatementOptions').hidden=balanceOnly||type.value==='transactions';
   const bills=['business','personal','bills','all'].includes(type.value);
   const allowed={monthly:true,billSummary:bills,schedule:bills,payments:bills||['all','debt','savings'].includes(type.value),unpaid:bills,shared:bills,incomeDetail:['income','all'].includes(type.value),charts:true};
   form.querySelectorAll('[data-statement-option]').forEach(el=>{el.hidden=$('financeStatementOptions').hidden||!allowed[el.dataset.statementOption];el.querySelector('input').disabled=el.hidden});
 }
 function loadLogo(){
  if(window.PFM_TEST_MODE)return Promise.resolve(null);
  if(!logoPromise)logoPromise=new Promise(resolve=>{const image=new Image;image.onload=()=>{try{const cv=document.createElement('canvas');cv.width=cv.height=100;const cx=cv.getContext('2d');cx.fillStyle='#ffffff';cx.fillRect(0,0,100,100);cx.drawImage(image,0,0,100,100);const binary=atob(cv.toDataURL('image/jpeg',.9).split(',')[1]),hex=Array.from(binary,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');resolve({image,hex,width:100,height:100})}catch{resolve(null)}};image.onerror=()=>resolve(null);image.src='finance-icon-180-v120.png?v=129';setTimeout(()=>resolve(null),1800)});
  return logoPromise;
 }
 function draw(page,logo,index,count,scale=2){
  const canvas=document.createElement('canvas');canvas.className='finance-statement-page';canvas.width=W*scale;canvas.height=H*scale;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Statement page '+(index+1)+' of '+count);const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
  for(const op of page){
   if(op.type==='rect'){ctx.fillStyle=op.fill;ctx.fillRect(op.x,op.top,op.w,op.h)}
   else if(op.type==='line'){ctx.strokeStyle=op.color;ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(op.x,op.top);ctx.lineTo(op.x2,op.top);ctx.stroke()}
   else if(op.type==='logo'&&logo)ctx.drawImage(logo.image,op.x,op.top,op.w,op.h);
   else if(op.type==='text'){ctx.font=(op.bold?'bold ':'')+op.size+'px Arial, sans-serif';ctx.fillStyle=op.color;ctx.textBaseline='alphabetic';const x=op.align==='right'?op.x-textWidth(op.s,op.size,op.bold):op.x;ctx.fillText(op.s,x,op.top+op.size*.84)}
  }return canvas;
 }
 let currentPage=0,printing=false,printTimer;
 function renderPage(){if(!snapshot)return;preview.replaceChildren(draw(snapshot.pages[currentPage],snapshot.logo,currentPage,snapshot.pages.length));$('financeStatementPageLabel').textContent='Page '+(currentPage+1)+' of '+snapshot.pages.length;$('financeStatementPrev').disabled=currentPage===0;$('financeStatementNext').disabled=currentPage===snapshot.pages.length-1}
 $('financeStatementPrev').onclick=()=>{if(open()&&snapshot&&currentPage>0){currentPage--;renderPage()}};
 $('financeStatementNext').onclick=()=>{if(open()&&snapshot&&currentPage<snapshot.pages.length-1){currentPage++;renderPage()}};
 const historyBounds=()=>{
   const today=billISO(new Date()),selection=selectionFor(cardSelections);
   const dates=(data.cards||[]).filter(c=>selection===null||selection.has(String(c.id))).flatMap(c=>(c.transactions||[]).map(t=>t.date)).filter(d=>billDateValid(d)&&d<=today).sort();
   return {from:dates[0]||today,to:today};
 };
 const options=()=>{
   const today=billISO(new Date()),kind=type.value,selectedCards=selectionFor(cardSelections),selectedBills=selectionFor(billSelections);
   const cardIds=selectedCards===null?null:[...selectedCards],billIds=selectedBills===null?null:[...selectedBills].map(id=>id.slice(5));
   if(kind==='cards')return {type:kind,cardIds,from:today,to:today};
   const bounds=historyBounds();
   if(periodMode==='months')return {type:kind,billIds,cardIds,months:selectedMonths};
   return {type:kind,billIds,cardIds,from:periodMode==='all'?bounds.from:dateRange.from||bounds.from,to:periodMode==='all'?bounds.to:dateRange.to||bounds.to};
 };
 form.addEventListener('change',()=>{invalidate();updateControls()});
 monthButton.onclick=()=>openBillMonths({months:selectedMonths,range:dateRange,rangeMode:periodMode==='custom',rangeBounds:['debt','transactions'].includes(type.value)?historyBounds():null,allowAll:['debt','transactions'].includes(type.value),allLabel:'All recorded dates',onApply:months=>{if(months===null)periodMode='all';else{periodMode='months';selectedMonths=months}invalidate();updateControls()},onRange:value=>{dateRange=value;periodMode='custom';invalidate();updateControls()}});
 bill.onclick=()=>openBillFilter({groups:billGroups,selection:selectionFor(billSelections),noun:'bills',onApply:selection=>{billSelections.set(type.value,selection);invalidate();updateControls()}});
 card.onclick=()=>openBillFilter({groups:creditCardFilterGroups,selection:selectionFor(cardSelections),noun:'cards',onApply:selection=>{cardSelections.set(type.value,selection);invalidate();updateControls()}});
 document.querySelector('[data-tab=statements]')?.addEventListener('click',updateControls);
 async function generateStatement(e){
   e.preventDefault();if(!open()){status.textContent='Unlock the app before generating a statement.';return}if(generate.disabled)return;invalidate();const id=request;generate.disabled=true;status.textContent='Preparing statement...';
   try{
     const o=options(),chosen=[...form.querySelectorAll('[data-statement-option] input:checked:not(:disabled)')].map(x=>x.value);
     const model=collect(data,o),report=buildReport(model,chosen),logo=await loadLogo();if(request!==id||!open())return;
     const pages=paginate(report,!!logo),bytes=buildPdf(pages,logo),blob=new Blob([bytes],{type:'application/pdf'});
     snapshot={blob,pages,logo,name:'PFM-'+o.type+'-'+model.from+'-to-'+model.to+'.pdf'};currentPage=0;renderPage();
     preview.hidden=false;actions.hidden=false;status.textContent=pages.length+' '+(pages.length===1?'page':'pages')+' | '+(model.periodLabel||model.from+' to '+model.to)+' | Snapshot of current records';
   }catch(error){if(request===id){status.textContent='Unable to generate statement: '+(error.message||String(error));console.error(error)}}
   finally{if(request===id)generate.disabled=false}
 }
 generate.addEventListener('click',generateStatement);
 form.addEventListener('submit',generateStatement);
 function download(){if(!open()||!snapshot)return;const url=URL.createObjectURL(snapshot.blob),a=document.createElement('a');a.href=url;a.download=snapshot.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 $('financeStatementDownload').onclick=download;
 $('financeStatementClose').onclick=invalidate;
 $('financeStatementShare').onclick=async()=>{if(!open()||!snapshot)return;const file=new File([snapshot.blob],snapshot.name,{type:'application/pdf'});if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:'Financial statement'})}catch(e){if(e.name!=='AbortError')status.textContent='Sharing unavailable. Use Download PDF.'}}else download()};
 function finishPrint(){if(!printing)return;printing=false;clearTimeout(printTimer);document.body.classList.remove('printing-finance-statement');if(snapshot)renderPage()}
 $('financeStatementPrint').onclick=()=>{if(!open()||!snapshot||printing)return;printing=true;preview.replaceChildren(...snapshot.pages.map((p,i)=>draw(p,snapshot.logo,i,snapshot.pages.length,1.25)));document.body.classList.add('printing-finance-statement');printTimer=setTimeout(finishPrint,60000);try{window.print()}catch{finishPrint()}};
 window.addEventListener('afterprint',finishPrint);
 $('financeStatementZoom').onclick=()=>{const full=preview.classList.toggle('statement-actual-size');$('financeStatementZoom').textContent=full?'Fit page':'Actual size'};
 updateControls();
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init()}
})();

// Private ride estimates are separate from payment records; saved fares are immutable snapshots.
(()=>{
 const rateKeys=['base','mile','minute','minimum'];
 const amount=x=>Math.round((x+Number.EPSILON)*100)/100;
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 function calculate(r,miles,minutes,extras=0){
  if(!r||!rateKeys.every(k=>valid(r[k]))||![miles,minutes,extras].every(valid))return null;
  const base=amount(r.base),distance=amount(miles*r.mile),duration=amount(minutes*r.minute),extra=amount(extras);
  const subtotal=amount(base+distance+duration),minimumAdjustment=amount(Math.max(0,r.minimum-subtotal));
  const total=amount(subtotal+minimumAdjustment+extra);
  return Number.isFinite(total)?{base,distance,duration,extra,minimumAdjustment,total}:null;
 }
 const DEFAULT_CARD_RATE=3.5;
 const methodNames={cash:'Cash',credit:'Credit card',custom:'Other'};
 const methodName=q=>q?.method==='custom'?q.customMethod:methodNames[q?.method]||'Not specified';
 function applyPayment(q,method,customMethod='',cardRate=DEFAULT_CARD_RATE,customFeeType='fixed',customFeeValue=0){
  if(!q||!Object.hasOwn(methodNames,method)||!['base','distance','duration','extra','minimumAdjustment'].every(k=>valid(q[k])))return null;
  customMethod=String(customMethod).trim();
  if(method==='custom'&&(!customMethod||customMethod.length>60))return null;
  if(method==='credit'&&(!valid(cardRate)||cardRate>10))return null;
  const subtotalCents=['base','distance','duration','extra','minimumAdjustment'].reduce((s,k)=>s+Math.round(q[k]*100),0);
  if(method==='custom'&&(!['fixed','percent'].includes(customFeeType)||!valid(customFeeValue)||customFeeValue>(customFeeType==='percent'?100:100000)))return null;
  const type=method==='custom'?customFeeType:'fixed',value=method==='custom'?amount(customFeeValue):0;
  const customFee=method==='custom'?(type==='percent'?Math.round(subtotalCents*Math.round(value*100)/10000):Math.round(value*100)):0;
  const rate=method==='credit'?amount(cardRate):0;
  const fee=method==='credit'?Math.round(subtotalCents*Math.round(rate*100)/10000):0;
  const rounding=method==='cash'?(100-subtotalCents%100)%100:0;
  return {...q,method,customMethod:method==='custom'?customMethod:'',processingRate:rate,processingFee:fee/100,cashRounding:rounding/100,customFeeType:type,customFeeValue:value,customFee:customFee/100,total:(subtotalCents+fee+rounding+customFee)/100};
 }
 function adjustmentRows(q){
  if(q.method==='credit')return [['Transaction Processing Fee ('+q.processingRate+'%)',money(q.processingFee)]];
  if(q.method==='cash'&&q.cashRounding>0)return [['Cash rounding',money(q.cashRounding)]];
  if(q.method==='custom'&&(q.customFee||0)>0)return [['Transaction Processing Fee'+(q.customFeeType==='percent'?' ('+q.customFeeValue+'%)':''),money(q.customFee)]];
  return [];
 }
 const idChecks={not_checked:'Not checked',matched:'Name matched ID',mismatch:'Name did not match',unavailable:'ID not available'};
 const entryNames={tap:'Tap / contactless',chip:'Chip / insert'};
 function cardPaymentRecord(name='',last4='',idCheck='not_checked',entryMethod=null){
  name=String(name).trim();last4=String(last4).trim();
  if(name.length>100||/\d{6,}/.test(name.replace(/[ -]/g,''))||last4&&!/^\d{4}$/.test(last4)||!Object.hasOwn(idChecks,idCheck))return null;
  if(entryMethod!==null&&!Object.hasOwn(entryNames,entryMethod))return null;
  return {name,last4,idCheck,...(entryMethod?{entryMethod}:{})};
 }
 const AUTHORIZATION_TEXT='I confirm that I requested this transportation service, agree to the fare and payment method shown, and authorize the stated payment.';
 function decodeSignature(signature){
  if(typeof signature!=='string'||!signature||signature.length>3584)return null;
  const strokes=[];let count=0,distinct=false,first=null;
  for(const stroke of signature.split('.')){
   if(!/^(?:[0-9a-f]{6})+$/.test(stroke))return null;
   const points=[];
   for(let i=0;i<stroke.length;i+=6){
    const x=parseInt(stroke.slice(i,i+3),16),y=parseInt(stroke.slice(i+3,i+6),16);
    if(x>1000||y>1000||++count>512)return null;
    if(!first)first=[x,y];else if(x!==first[0]||y!==first[1])distinct=true;
    points.push([x,y]);
   }strokes.push(points);
  }
  return distinct?strokes:null;
 }
 function authorizationRecord(r,signer,signature,signedAt=new Date().toISOString()){
  signer=String(signer).trim();
  if(!r?.quote||!Object.hasOwn(methodNames,r.quote.method)||!signer||signer.length>100||/\d{6,}/.test(signer.replace(/[ -]/g,''))||!decodeSignature(signature)||!Number.isFinite(Date.parse(signedAt)))return null;
  return {signer,signature,signedAt,amount:r.quote.total,method:r.quote.method,methodLabel:methodName(r.quote),text:AUTHORIZATION_TEXT};
 }
 function authorizationMatches(r){
  const a=r.authorizations?.at(-1);
  return !!a&&a.amount===r.quote.total&&a.method===r.quote.method&&a.methodLabel===methodName(r.quote);
 }
 function undoPayment(r){
  if(!r?.paidOn)return null;
  const {cardPayment,...ride}=r;
  return {...ride,paidOn:null};
 }
 function receiptMethod(r){
  return methodName(r.quote)+(r.quote.method==='credit'&&r.cardPayment?.last4?' •••• '+r.cardPayment.last4:'');
 }
 function localTimeLabel(ts){
  if(!ts)return 'Not recorded';
  const d=new Date(ts);return Number.isFinite(+d)?d.toISOString().replace('T',' ').replace('.000Z',' UTC').replace(/\.\d{3}Z$/,' UTC'):'Not recorded';
 }
 function documentTitle(r){return r.paidOn?'Ride receipt':'Ride confirmation'}
 function documentRows(r){
  const q=r.quote;
  return [
   ['Reference',r.id],['Ride date',r.date],...(r.customer?[['Customer',r.customer]]:[]),
   ['Pickup',r.pickup],['Drop-off',r.dropoff],
   ['Distance',r.miles+' miles'],['Travel time',r.minutes+' minutes'],
   ['Base fare',money(q.base)],['Distance charge',money(q.distance)],['Time charge',money(q.duration)],
   ...(q.minimumAdjustment?[['Minimum fare adjustment',money(q.minimumAdjustment)]]:[]),
   ...(q.extra?[['Extra charges',money(q.extra)]]:[]),
   ['Payment method',receiptMethod(r)],...adjustmentRows(q),['Total fare',money(q.total)],['Payment status',r.paidOn?'Paid on '+r.paidOn:'Not paid']
  ];
 }
 function receiptIdentity(r){
  if(r.identityMode==='driver')return ['Driver: '+r.driver];
  if(r.identityMode==='company')return [r.business,'Driver: '+r.driver];
  return [r.business||'Private transportation'];
 }
 function message(r){return [...receiptIdentity(r),documentTitle(r),...documentRows(r).map(([k,v])=>k+': '+v)].join('\n')}
 // Match the centered 8:5 landscape preview without stretching the camera frame.
 function idPhotoFrame(w,h){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
  const sw=Math.min(w,h*8/5),sh=sw*5/8;
  const unit=Math.max(1,Math.min(200,Math.floor(sw/8),Math.floor(sh/5)));
  return {sx:(w-sw)/2,sy:(h-sh)/2,sw,sh,width:unit*8,height:unit*5};
 }
 // Fail closed: only exact, unique, confident name words are allowed through.
 function idNameBoxes(blocks,name,w,h){
  const token=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toUpperCase().replace(/['’.-]/g,'');
  const wanted=String(name||'').trim().split(/\s+/).map(token);
  if(wanted.length<2||wanted.some(t=>!/^\p{L}{2,}$/u.test(t))||new Set(wanted).size!==wanted.length)return [];
  const words=(Array.isArray(blocks)?blocks:[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).flatMap(l=>l.words||[])));
  const out=[];
  for(const t of wanted){
   const matches=words.filter(word=>token(word.text)===t);
   if(matches.length!==1)return [];
   const {bbox:b,confidence}=matches[0];
   if(!b||!Number.isFinite(confidence)||confidence<80||![b.x0,b.y0,b.x1,b.y1].every(Number.isFinite)||b.x0<0||b.y0<0||b.x1>w||b.y1>h||b.x1<=b.x0||b.y1<=b.y0||b.x1-b.x0>w*.7||b.y1-b.y0>h*.2)return [];
   // Crop conservatively to recognized word bounds, never neighboring text.
   const x0=Math.ceil(b.x0),y0=Math.ceil(b.y0),x1=Math.floor(b.x1),y1=Math.floor(b.y1);
   if(x1<=x0||y1<=y0)return [];
   out.push({x:x0,y:y0,w:x1-x0,h:y1-y0});
  }
  return out;
 }
 function idSelectionBox(a,b,w,h){
  const x=Math.max(0,Math.floor(Math.min(a.x,b.x))),y=Math.max(0,Math.floor(Math.min(a.y,b.y)));
  const right=Math.min(w,Math.ceil(Math.max(a.x,b.x))),bottom=Math.min(h,Math.ceil(Math.max(a.y,b.y)));
  return right-x>=3&&bottom-y>=3?{x,y,w:right-x,h:bottom-y}:null;
 }
 function receiptLayout(r,evidence=false,photo=null){
  const pages=[],ink='#172b38', muted='#526775',teal='#175c63',edge='#dbe4e7',pale='#f0f6f6',white='#ffffff';
  let ops,y;
  const text=(s,x,top,size=11,bold=false,color=ink,align='left')=>ops.push({type:'text',s:String(s),x,top,size,bold,color,align});
  const rect=(x,top,w,h,fill)=>ops.push({type:'rect',x,top,w,h,fill});
  const line=(top)=>ops.push({type:'line',x:40,x2:572,top,color:edge});
  const wrap=(s,n)=>{const out=[];let row='';for(const word of String(s??'').split(/\s+/)){if(row&&row.length+word.length+1>n){out.push(row);row=''}if(word.length>n){if(row){out.push(row);row=''}for(let i=0;i<word.length;i+=n){const part=word.slice(i,i+n);if(part.length===n)out.push(part);else row=part}}else row+=(row?' ':'')+word}if(row||!out.length)out.push(row);return out};
  const heading=evidence?'Dispute Evidence':r.paidOn?'Ride receipt':'Ride confirmation';
  function newPage(){
   ops=[];pages.push(ops);rect(0,0,612,8,teal);
   let top=32;for(const [i,identity] of receiptIdentity(r).entries()){for(const v of wrap(identity,i?50:32)){text(v,40,top,i?11:15,!i,i?muted:teal);top+=i?14:18}}
   text(heading,40,top+8,23,true);top+=40;
   text('Reference: '+r.id,40,top,10,false,muted);
   text(r.paidOn?'PAID':'PAYMENT PENDING',572,top,10,true,r.paidOn?teal:muted,'right');top+=20;line(top);y=top+16;
  }
  const ensure=h=>{if(y+h>744)newPage()};
  function section(label){ensure(34);text(label.toUpperCase(),40,y,10,true,teal);y+=20}
  function row(label,value){
   const lines=wrap(value,34),h=Math.max(24,lines.length*13+8);ensure(h);
   text(label,40,y+4,10,true,muted);lines.forEach((v,i)=>text(v,226,y+4+i*13,10));y+=h;line(y);
  }
  function paragraphs(value){for(const v of wrap(value,53)){ensure(16);text(v,40,y,10,false,muted);y+=14}y+=6}
  newPage();section('Ride details');
  row('Ride date',r.date);if(r.customer)row('Customer',r.customer);
  row('Pickup',r.pickup);row('Drop-off',r.dropoff);row('Distance / duration',r.miles+' miles / '+r.minutes+' minutes');
  y+=15;section('Fare breakdown');
  const q=r.quote,charges=[['Base fare',money(q.base)],['Distance charge',money(q.distance)],['Time charge',money(q.duration)],...(q.minimumAdjustment?[['Minimum fare adjustment',money(q.minimumAdjustment)]]:[]),...(q.extra?[['Extra charges',money(q.extra)]]:[]),...adjustmentRows(q)];
  for(const [k,v] of charges){ensure(23);text(k,40,y+3,11);text(v,572,y+3,11,false,ink,'right');y+=23;line(y)}
  ensure(64);rect(40,y+8,532,51,pale);text('TOTAL FARE',54,y+22,11,true,teal);text(money(q.total),558,y+16,25,true,teal,'right');y+=70;
  section('Payment');row('Payment method',receiptMethod(r));row('Payment status',r.paidOn?'Paid on '+r.paidOn:'Not paid');
  if(!evidence){y+=15;paragraphs('Thank you for choosing '+(r.identityMode==='driver'?'our transportation service':r.business||'our transportation service')+'.')}
  if(evidence){
   y+=16;section('Private payment and completion records');
   const c=r.cardPayment;
   if(q.method==='credit'){row('Cardholder',c?.name||'Not recorded');row('Card last four digits',c?.last4?'•••• '+c.last4:'Not recorded');row('Entry method',entryNames[c?.entryMethod]||'Not recorded');row('ID check',idChecks[c?.idCheck]||'Not recorded')}
   if(r.email)row('Customer email',r.email);if(r.phone)row('Customer phone',r.phone);
   row('Ride completion',r.completedAt?'Driver confirmed at '+localTimeLabel(r.completedAt):'Not recorded');
   row('Authorization',authorizationMatches(r)?'Signature recorded for current fare':r.authorizations?.length?'Current fare differs from last signed authorization':'Not recorded');
   y+=16;paragraphs('Merchant-recorded evidence. The payment processor determines whether a transaction was authorized. Completion is a driver confirmation, not independent proof.');
   for(const [i,a] of (r.authorizations||[]).entries()){
    newPage();section('Customer authorization '+(i+1));row('Signer',a.signer);row('Signed at',localTimeLabel(a.signedAt));row('Accepted fare',money(a.amount));row('Payment method',a.methodLabel);row('Pickup',r.pickup);row('Drop-off',r.dropoff);y+=12;paragraphs(a.text);
    ensure(115);text('CUSTOMER SIGNATURE',40,y,10,true,teal);y+=16;rect(40,y,532,82,pale);
    for(const stroke of decodeSignature(a.signature)||[]){if(stroke.length>1)ops.push({type:'path',points:stroke.map(([x,h])=>[50+x*0.51,y+7+h*0.068]),color:ink})}y+=94;
   }
   if(photo){
    newPage();section('Identity verification photo');
    row('Captured at',localTimeLabel(photo.capturedAt));
    row('Consent','Customer consent recorded by driver');
    paragraphs('Redacted identity image supplied at payment confirmation. Private evidence only.');
    const scale=Math.min(532/photo.width,Math.max(50,720-y)/photo.height);
    const w=photo.width*scale,h=photo.height*scale;
    ops.push({type:'logo',x:40+(532-w)/2,top:y,w,h});y+=h;
   }
  }
  for(let i=0;i<pages.length;i++){ops=pages[i];line(756);text(evidence?'PRIVATE • NOT A CUSTOMER RECEIPT':receiptIdentity(r)[0].slice(0,75),40,765,8,false,muted);text('Page '+(i+1)+' / '+pages.length,572,765,8,false,muted,'right')}
  return pages;
 }
 function pdf(r){return window.financeStatements.buildPdf(receiptLayout(r))}
 function disputePdf(r,photo=null){
  if(photo&&(!r.paidOn||r.quote.method!=='credit'||!r.completedAt||!Number.isInteger(photo.width)||!Number.isInteger(photo.height)||photo.width<1||photo.height<1||photo.width>1600||photo.height>1600||typeof photo.hex!=='string'||photo.hex.length>6000000||!/^ffd8[0-9a-f]+ffd9$/.test(photo.hex)||photo.hex.length%2||!Number.isFinite(Date.parse(photo.capturedAt))))throw Error('Invalid temporary ID photo.');
  return window.financeStatements.buildPdf(receiptLayout(r,true,photo),photo);
 }
 window.rideQuotes={calculate,applyPayment,methodName,undoPayment,idPhotoFrame,idNameBoxes,idSelectionBox,cardPaymentRecord,authorizationRecord,authorizationMatches,decodeSignature,receiptLayout,documentTitle,documentRows,message,pdf,disputePdf};
 if(typeof document==='undefined')return;
 const el=id=>document.getElementById(id),panel=el('rides');
 if(!panel)return;
 const rates=el('rideRateForm'), quoteForm=el('rideQuoteForm'), booking=el('rideBooking'), form=el('rideBookingForm'), list=el('rideList');
 let accepted=null, lastData=null,lastRateKey=null,lastHistoryKey=null,activePhoto=null;
 const canWrite=()=>typeof databaseReady!=='undefined'&&databaseReady&&!databaseBlocked;
 const getRates=()=>data.rideRates;
 const cardRate=()=>getRates()?.cardFeeRate??DEFAULT_CARD_RATE;
 function syncCustom(select,wrap,input){const custom=select.value==='custom';wrap.hidden=!custom;input.required=custom;input.disabled=!custom;}
 function syncFeeControls(select,typeWrap,type,feeWrap,fee){
  const custom=select.value==='custom';typeWrap.hidden=feeWrap.hidden=!custom;type.disabled=fee.disabled=!custom;
  fee.max=type.value==='percent'?'100':'100000';
 }
 function syncQuoteMethod(){syncCustom(el('ridePaymentMethod'),el('rideCustomMethodWrap'),el('rideCustomMethod'));syncFeeControls(el('ridePaymentMethod'),el('rideCustomFeeTypeWrap'),el('rideCustomFeeType'),el('rideCustomFeeWrap'),el('rideCustomFee'));}
 function clearBooking(){discardPhoto(form);accepted=null;booking.hidden=true;form.reset();syncBookingPayment();bookingPad.clear()}
 function currentQuote(){
  const fields=['rideMiles','rideMinutes','rideExtras'].map(id=>el(id));
  if(fields[0].value===''||fields[1].value===''||fields.some(f=>!f.validity.valid))return null;
  const [miles,minutes,extras]=fields.map(f=>Number(f.value||0));
  if(miles===0&&minutes===0)return null;
  const r=getRates(),base=calculate(r,miles,minutes,extras);
  const fee=el('rideCustomFee');
  if(el('ridePaymentMethod').value==='custom'&&!fee.validity.valid)return null;
  const q=applyPayment(base,el('ridePaymentMethod').value,el('rideCustomMethod').value,cardRate(),el('rideCustomFeeType').value,Number(fee.value||0));
  return q&&q.total>0?{miles,minutes,quote:q,business:r.business||'',...(r.identityMode?{identityMode:r.identityMode,driver:r.driver}:{})}:null;
 }
 function updateQuote(){
  syncQuoteMethod();
  const r=getRates(), v=currentQuote();
  el('rideAccept').disabled=!v||!canWrite();
  el('rideQuoteResult').querySelector('strong').textContent=v?money(v.quote.total):'—';
  const q=v?.quote;
  el('rideBreakdown').textContent=!r?'Set your rates to calculate a fare.':!q?'Enter distance, travel time and payment method.':[
   'Base '+money(q.base),'Distance '+money(q.distance),'Time '+money(q.duration),...(q.minimumAdjustment?['Minimum adjustment '+money(q.minimumAdjustment)]:[]),...(q.extra?['Extras '+money(q.extra)]:[]),...adjustmentRows(q).map(([label,value])=>label+' '+value)
  ].join(' · ');
 }
 function cardPaymentFields(){
  return '<h4>Card payment details</h4><div class="ride-grid"><label>Payment entry method<select name="entryMethod" required><option value="">Select method</option><option value="tap">Tap / contactless</option><option value="chip">Chip / insert</option></select></label><label>Cardholder name<input name="cardholder" maxlength="100" autocomplete="off"></label><label>Last 4 digits<input name="last4" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="1234" autocomplete="off"></label><label>ID check<select name="idCheck">'+Object.entries(idChecks).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select></label></div><p class="muted">Verify ID only when permitted by your payment provider. Record only the last four digits. Never enter a full card number, CVV, or ID number. Only the masked last four digits appear on customer receipts.</p>'+photoFields();
 }
 function photoFields(){
  return '<label class="ride-check"><input type="checkbox" name="completeNow"> Confirm ride is completed</label><div class="ride-id-photo" data-id-photo><h4>ID photo for dispute evidence (optional)</h4><p class="muted">Automatic redaction hides everything except confidently matched name text. Enter the cardholder name first, then manually reveal only the portrait (or name if OCR misses it). Never photograph a payment card. Only the redacted image goes into the evidence PDF.</p><label class="ride-check"><input type="checkbox" name="photoConsent"> Customer consents to this photo for dispute evidence, where permitted.</label><div class="ride-actions"><button type="button" class="secondary" data-id-start>Open camera</button><button type="button" class="primary" data-id-capture hidden disabled>Capture photo</button><button type="button" class="secondary" data-id-discard hidden>Discard / cancel camera</button></div><video data-id-video autoplay playsinline muted hidden aria-label="Live ID camera"></video><div class="ride-id-edit-frame" data-id-edit-frame hidden><canvas data-id-preview aria-label="Review redacted ID photo"></canvas><canvas data-id-source hidden aria-label="Temporary original for selecting name or portrait only"></canvas><div data-id-selection hidden></div></div><div class="ride-actions" data-id-tools hidden><button type="button" class="secondary" data-id-reveal>Reveal name / portrait</button><button type="button" class="secondary" data-id-mask>Black out area</button><button type="button" class="secondary" data-id-reset>Mask all</button><button type="button" class="secondary" data-id-edit-cancel hidden>Cancel selection</button><button type="button" class="secondary" data-id-skip hidden>Skip OCR / edit manually</button></div><label class="ride-check" data-id-review hidden><input type="checkbox" name="photoReviewed"> I checked the photo: only the ID name and portrait are visible.</label><p class="muted" data-id-status role="status">No photo captured.</p></div>';
 }
 function photoStatus(f,msg){f.querySelector('[data-id-status]').textContent=msg}
 let ocrLibrary=null;
 function loadIdOcr(){
  if(window.Tesseract?.createWorker)return Promise.resolve(window.Tesseract);
  if(!ocrLibrary)ocrLibrary=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src=new URL('ocr-v7/tesseract.min.js',location.href).href;
   script.onload=()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(Error('OCR unavailable'));
   script.onerror=()=>reject(Error('OCR unavailable'));document.head.append(script);
  }).catch(e=>{ocrLibrary=null;throw e});
  return ocrLibrary;
 }
 function stopOcr(p){
  p.ocrRun=(p.ocrRun||0)+1;p.processing=false;
  if(p.ocrTimer){clearTimeout(p.ocrTimer);p.ocrTimer=null}
  if(p.worker){const worker=p.worker;p.worker=null;Promise.resolve(worker.terminate()).catch(()=>{})}
 }
 function stopPhotoStream(p){if(p.stream){p.stream.getTracks().forEach(t=>t.stop());p.stream=null}p.video.srcObject=null;p.video.hidden=true}
 function discardPhoto(f=null,msg='No photo captured.'){
  const p=activePhoto;if(!p||f&&p.f!==f)return;
  activePhoto=null;stopPhotoStream(p);stopOcr(p);p.source.width=p.source.height=1;p.canvas.width=p.canvas.height=1;
  if(p.selectionAbort)p.selectionAbort.abort();p.source.hidden=true;p.canvas.hidden=false;p.f.querySelector('[data-id-edit-frame]').hidden=true;p.f.querySelector('[data-id-tools]').hidden=true;p.f.querySelector('[data-id-selection]').hidden=true;p.f.querySelector('[data-id-edit-cancel]').hidden=true;p.f.querySelector('[data-id-skip]').hidden=true;
  p.f.elements.photoReviewed.checked=false;p.f.querySelector('[data-id-review]').hidden=true;
  p.f.querySelector('[data-id-start]').disabled=false;p.f.querySelector('[data-id-capture]').hidden=true;p.f.querySelector('[data-id-capture]').disabled=true;p.f.querySelector('[data-id-discard]').hidden=true;photoStatus(p.f,msg);
 }
 function photoAllowed(f){return canWrite()&&document.documentElement.dataset.appAccess==='open'&&panel.classList.contains('active')&&!document.hidden&&f.isConnected&&!f.hidden&&!f.querySelector('[data-id-photo]').closest('[hidden]')}
 async function startPhoto(f){
  if(!photoAllowed(f))return;
  if(!f.elements.photoConsent.checked){photoStatus(f,'Obtain and record customer consent first.');return}
  if(!navigator.mediaDevices?.getUserMedia){photoStatus(f,'Live camera is unavailable in this browser. You can confirm without a photo.');return}
  discardPhoto();
  const p={f,video:f.querySelector('[data-id-video]'),canvas:f.querySelector('[data-id-preview]'),source:f.querySelector('[data-id-source]'),stream:null,capturedAt:null,worker:null,processing:false,ocrRun:0,editMode:null};
  activePhoto=p;f.querySelector('[data-id-start]').disabled=true;f.querySelector('[data-id-discard]').hidden=false;photoStatus(f,'Waiting for camera permission...');
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1600},height:{ideal:1000},aspectRatio:{ideal:1.6}}});
   if(activePhoto!==p||!photoAllowed(f)||!f.elements.photoConsent.checked){stream.getTracks().forEach(t=>t.stop());if(activePhoto===p)discardPhoto(f);return}
   p.stream=stream;p.video.srcObject=stream;p.video.hidden=false;await p.video.play();
   if(activePhoto!==p)return;
   f.querySelector('[data-id-capture]').hidden=false;f.querySelector('[data-id-capture]').disabled=false;photoStatus(f,'Fit the redacted ID inside the landscape frame, then capture.');
  }catch{if(activePhoto===p)discardPhoto(f,'Camera could not be opened. You can retry or confirm without a photo.')}
 }
 function clearPhotoReview(p){p.f.elements.photoReviewed.checked=false}
 function maskAllPhoto(p){
  const ctx=p.canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,p.canvas.width,p.canvas.height);clearPhotoReview(p);
 }
 function revealPhotoBox(p,b){
  p.canvas.getContext('2d').drawImage(p.source,b.x,b.y,b.w,b.h,b.x,b.y,b.w,b.h);clearPhotoReview(p);
 }
 function photoTools(p){
  for(const sel of ['[data-id-reveal]','[data-id-mask]','[data-id-reset]'])p.f.querySelector(sel).disabled=p.processing||!!p.editMode;
  p.f.querySelector('[data-id-skip]').hidden=!p.processing;
  p.f.querySelector('[data-id-edit-cancel]').hidden=!p.editMode;
  p.f.elements.photoReviewed.disabled=p.processing||!!p.editMode;
 }
 function finishIdOcr(p,msg){
  stopOcr(p);photoTools(p);photoStatus(p.f,msg);
 }
 async function runIdOcr(p){
  const name=p.f.elements.cardholder.value.trim();
  if(!name){photoStatus(p.f,'No cardholder name entered. Reveal the name and portrait manually.');return}
  p.processing=true;const run=++p.ocrRun;photoTools(p);photoStatus(p.f,'Redacting name with on-device OCR…');
  const valid=()=>activePhoto===p&&p.ocrRun===run&&photoAllowed(p.f);
  p.ocrTimer=setTimeout(()=>{if(valid())finishIdOcr(p,'OCR timed out. The image remains masked. Reveal only the name and portrait manually.')},35000);
  try{
   const lib=await loadIdOcr();if(!valid())return;
   const base=new URL('ocr-v7/',location.href).href;
   const worker=await lib.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'core/',langPath:base+'lang',workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
   if(!valid()){await worker.terminate();return}
   p.worker=worker;
   await worker.setParameters({tessedit_pageseg_mode:'11'});
   if(!valid())return;
   const result=await worker.recognize(p.source,{}, {text:false,blocks:true});
   if(!valid())return;
   const boxes=idNameBoxes(result.data.blocks,name,p.canvas.width,p.canvas.height);
   for(const box of boxes)revealPhotoBox(p,box);
   finishIdOcr(p,boxes.length?'Name detected. Reveal only the portrait, then review the redacted image.':'No confident name match. Reveal only the name and portrait manually.');
  }catch{if(valid())finishIdOcr(p,'OCR unavailable. The image remains masked. Reveal only the name and portrait manually.')}
 }
 function endPhotoEdit(p,msg){
  p.editMode=null;p.drag=null;p.source.hidden=true;p.canvas.hidden=false;p.f.querySelector('[data-id-selection]').hidden=true;photoTools(p);if(msg)photoStatus(p.f,msg);
 }
 function beginPhotoEdit(p,mode){
  if(!p.capturedAt||p.processing||p.editMode)return;
  clearPhotoReview(p);p.editMode=mode;p.source.hidden=mode!=='reveal';p.canvas.hidden=mode==='reveal';photoTools(p);
  photoStatus(p.f,mode==='reveal'?'Drag a rectangle around only the name or portrait.':'Drag a rectangle over anything that should be blacked out.');
 }
 function wirePhotoSelection(p){
  p.selectionAbort=new AbortController();const options={signal:p.selectionAbort.signal};
  for(const canvas of [p.source,p.canvas]){
   const point=e=>{const b=canvas.getBoundingClientRect();return {x:Math.min(canvas.width,Math.max(0,(e.clientX-b.left)*canvas.width/b.width)),y:Math.min(canvas.height,Math.max(0,(e.clientY-b.top)*canvas.height/b.height))}};
   const drawSelection=(a,b)=>{
    const el=p.f.querySelector('[data-id-selection]');el.hidden=false;el.style.left=Math.min(a.x,b.x)/canvas.width*100+'%';el.style.top=Math.min(a.y,b.y)/canvas.height*100+'%';
    el.style.width=Math.abs(a.x-b.x)/canvas.width*100+'%';el.style.height=Math.abs(a.y-b.y)/canvas.height*100+'%';
   };
   canvas.addEventListener('pointerdown',e=>{
    if(activePhoto!==p||!p.editMode||canvas.hidden||p.drag||!photoAllowed(p.f))return;
    e.preventDefault();canvas.setPointerCapture(e.pointerId);p.drag={id:e.pointerId,start:point(e)};drawSelection(p.drag.start,p.drag.start);
   },options);
   canvas.addEventListener('pointermove',e=>{if(activePhoto===p&&p.drag?.id===e.pointerId)drawSelection(p.drag.start,point(e))},options);
   canvas.addEventListener('pointerup',e=>{
    if(p.drag?.id!==e.pointerId||activePhoto!==p)return;
    const box=idSelectionBox(p.drag.start,point(e),canvas.width,canvas.height);
    if(box){if(p.editMode==='reveal')revealPhotoBox(p,box);else{const ctx=p.canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(box.x,box.y,box.w,box.h);clearPhotoReview(p)}}
    endPhotoEdit(p,box?'Review redacted image. Repeat selection if needed.':'No area selected. Try again.');
   },options);
   canvas.addEventListener('pointercancel',()=>{if(p.drag)endPhotoEdit(p,'Selection cancelled.')},options);
  }
 }
 function capturePhoto(f){
  const p=activePhoto;if(!p||p.f!==f||!p.stream||!photoAllowed(f)||!f.elements.photoConsent.checked)return;
  const v=p.video;if(!v.videoWidth||!v.videoHeight||v.readyState<2){photoStatus(f,'Camera is not ready. Try again.');return}
  try{
   const frame=idPhotoFrame(v.videoWidth,v.videoHeight);
   if(!frame)throw Error('Invalid camera frame.');
   p.source.width=p.canvas.width=frame.width;p.source.height=p.canvas.height=frame.height;
   p.source.getContext('2d').drawImage(v,frame.sx,frame.sy,frame.sw,frame.sh,0,0,frame.width,frame.height);
   maskAllPhoto(p);p.capturedAt=new Date().toISOString();stopPhotoStream(p);
   p.source.hidden=true;p.canvas.hidden=false;f.querySelector('[data-id-edit-frame]').hidden=false;f.querySelector('[data-id-tools]').hidden=false;f.querySelector('[data-id-capture]').hidden=true;f.querySelector('[data-id-review]').hidden=false;
   wirePhotoSelection(p);photoTools(p);runIdOcr(p);
  }catch{discardPhoto(f,'Unable to capture a photo. Please retry.')}
 }
 function paymentPhoto(f,r){
  const p=activePhoto;if(!p||p.f!==f)return {bytes:null};
  if(!p.capturedAt||p.processing||p.editMode||!photoAllowed(f)||!f.elements.photoConsent.checked||!f.elements.photoReviewed.checked||!r.completedAt){photoStatus(f,'Complete the ride, confirm consent and review the image, or discard the camera/photo before saving.');return null}
  try{
   const encoded=p.canvas.toDataURL('image/jpeg',.88);
   if(!encoded.startsWith('data:image/jpeg;base64,'))throw Error('Unable to encode JPEG.');
   const binary=atob(encoded.split(',')[1]),hex=Array.from(binary,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
   return {bytes:disputePdf(r,{hex,width:p.canvas.width,height:p.canvas.height,capturedAt:p.capturedAt})};
  }catch{photoStatus(f,'Could not generate evidence PDF. Retry or discard the photo before saving.');return null}
 }
 function finishPaymentPhoto(r,prepared){
  if(!prepared.bytes)return;
  try{downloadBytes(prepared.bytes,'Dispute-Evidence-'+r.id+'-with-ID.pdf');notifyDebt('Evidence PDF created. Save it securely now; the app cannot recreate the ID image.')}
  catch{notifyDebt('Payment saved, but the evidence file could not be opened. The temporary photo was discarded.','error')}
 }
 function handlePhotoClick(e){
  const b=e.target.closest('[data-id-start],[data-id-capture],[data-id-discard],[data-id-reveal],[data-id-mask],[data-id-reset],[data-id-edit-cancel],[data-id-skip]');if(!b)return;const f=b.closest('form');
  if(b.hasAttribute('data-id-start'))startPhoto(f);else if(b.hasAttribute('data-id-capture'))capturePhoto(f);else if(b.hasAttribute('data-id-discard'))discardPhoto(f);
  else{const p=activePhoto;if(!p||p.f!==f||!photoAllowed(f))return;
   if(b.hasAttribute('data-id-reveal'))beginPhotoEdit(p,'reveal');
   else if(b.hasAttribute('data-id-mask'))beginPhotoEdit(p,'mask');
   else if(b.hasAttribute('data-id-reset')&&!p.processing&&!p.editMode){maskAllPhoto(p);photoStatus(f,'All areas masked. Reveal the name and portrait manually.')}
   else if(b.hasAttribute('data-id-edit-cancel'))endPhotoEdit(p,'Selection cancelled.');
   else if(b.hasAttribute('data-id-skip'))finishIdOcr(p,'OCR skipped. Reveal only the name and portrait manually.');
  }
 }
 function handlePhotoChange(e){if(e.target.name==='photoConsent'&&!e.target.checked)discardPhoto(e.target.form)}
 panel.addEventListener('click',handlePhotoClick);panel.addEventListener('change',handlePhotoChange);
 panel.addEventListener('input',e=>{const p=activePhoto;if(p&&p.f===e.target.form&&p.capturedAt&&e.target.name==='cardholder'){stopOcr(p);maskAllPhoto(p);endPhotoEdit(p,'Cardholder name changed. Reveal only the correct name and portrait manually.')}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)discardPhoto()});
 window.addEventListener('pagehide',()=>discardPhoto());
 const clearIfHidden=()=>{if(activePhoto&&!photoAllowed(activePhoto.f))discardPhoto()};
 const photoObserver=new MutationObserver(clearIfHidden);
 photoObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 photoObserver.observe(panel,{attributes:true,attributeFilter:['class','hidden'],subtree:true,childList:true});
 function readCardPayment(f){
  const record=cardPaymentRecord(f.elements.cardholder.value,f.elements.last4.value,f.elements.idCheck.value,f.elements.entryMethod.value);
  if(!record)notifyDebt('Choose tap or chip and enter valid optional cardholder details.','error');
  return record;
 }
 function syncBookingPayment(){
  const wrap=el('rideBookingCardPayment'),active=Boolean(accepted?.quote.method==='credit'&&form.elements.paid.checked);
  if(!active)discardPhoto(form);
  wrap.hidden=!active;
  for(const input of wrap.querySelectorAll('input,select'))input.disabled=!active;
 }
 function cardPaymentEditor(r){
  return '<form class="ride-card-payment" data-card-pay-id="'+esc(r.id)+'" hidden><h4>Confirm '+money(r.quote.total)+' received by credit card</h4>'+cardPaymentFields()+'<div class="ride-actions"><button type="button" class="secondary" data-card-pay-cancel>Cancel</button><button type="submit" class="primary">Confirm payment</button></div></form>';
 }
 function privateCardDetails(r){
  const c=r.cardPayment;if(!c)return '';
  return '<details class="ride-card-details"><summary>Private card payment details</summary><p>Cardholder: '+esc(c.name||'Not recorded')+'</p><p>Card: '+esc(c.last4?'•••• '+c.last4:'Not recorded')+'</p><p>Entry method: '+esc(entryNames[c.entryMethod]||'Not recorded')+'</p><p>ID check: '+esc(idChecks[c.idCheck]||'Not checked')+'</p></details>';
 }
 el('rideBookingCardPayment').innerHTML=cardPaymentFields();
 form.elements.paid.addEventListener('change',syncBookingPayment);
 const signaturePads=new WeakMap();
 function signatureFields(){
  return '<h4>Customer authorization (optional)</h4><p class="muted">'+esc(AUTHORIZATION_TEXT)+'</p><label>Signer name<input name="signer" maxlength="100" autocomplete="off"></label><canvas class="ride-signature-pad" width="600" height="180" aria-label="Customer signature pad"></canvas><div class="ride-signature-tools"><button type="button" class="secondary" data-signature-clear>Clear signature</button></div>';
 }
 function signaturePad(container){
  const canvas=container.querySelector('canvas');if(signaturePads.has(canvas))return signaturePads.get(canvas);
  const ctx=canvas.getContext('2d');let strokes=[],active=null,count=0;
  const repaint=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#172b38';ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';for(const stroke of strokes){if(stroke.length<2)continue;ctx.beginPath();stroke.forEach(([x,y],i)=>i?ctx.lineTo(x*canvas.width/1000,y*canvas.height/1000):ctx.moveTo(x*canvas.width/1000,y*canvas.height/1000));ctx.stroke()}};
  const point=e=>{const box=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1000,Math.round((e.clientX-box.left)*1000/box.width))),Math.max(0,Math.min(1000,Math.round((e.clientY-box.top)*1000/box.height)))]};
  canvas.addEventListener('pointerdown',e=>{if(active!==null||count>=512)return;e.preventDefault();active=e.pointerId;canvas.setPointerCapture(e.pointerId);strokes.push([point(e)]);count++;repaint()});
  canvas.addEventListener('pointermove',e=>{if(active!==e.pointerId||count>=512)return;e.preventDefault();const stroke=strokes[strokes.length-1],p=point(e),prev=stroke[stroke.length-1];if(Math.abs(p[0]-prev[0])+Math.abs(p[1]-prev[1])<3)return;stroke.push(p);count++;repaint()});
  const stop=e=>{if(active===e.pointerId)active=null};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
  const clear=()=>{strokes=[];active=null;count=0;repaint()};
  const value=()=>strokes.filter(s=>s.length>1).map(s=>s.map(p=>p.map(n=>n.toString(16).padStart(3,'0')).join('')).join('')).join('.');
  container.querySelector('[data-signature-clear]').onclick=clear;
  const pad={clear,value};signaturePads.set(canvas,pad);return pad;
 }
 function signatureFromForm(f,container,r){
  const signature=signaturePad(container).value(),signer=f.elements.signer.value.trim();
  if(!signature&&!signer)return undefined;
  const record=authorizationRecord(r,signer,signature);
  if(!record)notifyDebt('Enter the signer name and draw a signature, or clear both fields.','error');
  return record;
 }
 const bookingAuth=el('rideBookingAuthorization');bookingAuth.innerHTML=signatureFields();const bookingPad=signaturePad(bookingAuth);
 function authorizationEditor(r){return '<form class="ride-card-payment" data-authorization-id="'+esc(r.id)+'" hidden><p><strong>Fare '+money(r.quote.total)+' · '+esc(methodName(r.quote))+'</strong></p>'+signatureFields()+'<div class="ride-actions"><button type="button" class="secondary" data-authorization-cancel>Cancel</button><button type="submit" class="primary">Save authorization</button></div></form>'}
 function evidenceDetails(r){
  return '<p class="muted">Ride: '+(r.completedAt?'Completed':'Not completed')+' · Authorization: '+(authorizationMatches(r)?'Signed':r.authorizations?.length?'New signature needed':'Not recorded')+'</p>';
 }
 function methodEditor(r){
  const q=r.quote,opts=[['','Select method'],['cash','Cash'],['credit','Credit card'],['custom','Other / custom']];
  return '<form class="ride-method-editor" data-method-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Payment method<select name="method" required>'+opts.map(([v,label])=>'<option value="'+v+'"'+(q.method===v?' selected':'')+'>'+label+'</option>').join('')+'</select></label><label data-custom-method hidden>Payment method name<input name="customMethod" maxlength="60" value="'+esc(q.customMethod||'')+'" placeholder="e.g. Zelle, debit card"></label><label data-custom-fee-type hidden>Transaction Processing Fee type<select name="customFeeType"><option value="fixed"'+(q.customFeeType==='percent'?'':' selected')+'>Fixed amount ($)</option><option value="percent"'+(q.customFeeType==='percent'?' selected':'')+'>Percentage (%)</option></select></label><label data-custom-fee hidden>Transaction Processing Fee<input name="customFeeValue" type="number" inputmode="decimal" min="0" max="100000" step=".01" value="'+esc(q.customFeeValue??0)+'"></label></div><p class="muted" data-method-total aria-live="polite"></p><div class="ride-actions"><button type="button" class="secondary" data-method-cancel>Cancel</button><button type="submit" class="primary">Save payment method</button></div></form>';
 }
 function editedQuote(editor,r){
  const method=editor.elements.method.value;
  const rate=r.quote.method==='credit'?r.quote.processingRate:cardRate();
  const fee=editor.elements.customFeeValue;
  if(method==='custom'&&!fee.validity.valid)return null;
  return applyPayment(r.quote,method,editor.elements.customMethod.value,rate,editor.elements.customFeeType.value,Number(fee.value||0));
 }
 function updateMethodEditor(editor,r){
  syncCustom(editor.elements.method,editor.querySelector('[data-custom-method]'),editor.elements.customMethod);
  syncFeeControls(editor.elements.method,editor.querySelector('[data-custom-fee-type]'),editor.elements.customFeeType,editor.querySelector('[data-custom-fee]'),editor.elements.customFeeValue);
  const q=editedQuote(editor,r);
  editor.querySelector('[data-method-total]').textContent=q?'New total: '+money(q.total)+(adjustmentRows(q).length?' · '+adjustmentRows(q).map(([name,value])=>name+' '+value).join(' · '):''):'Select a payment method.';
 }
 function updateHistory(){
  const records=Array.isArray(data.privateRides)?data.privateRides:[];
  const key=JSON.stringify(records);if(key===lastHistoryKey)return;lastHistoryKey=key;
  if(activePhoto&&list.contains(activePhoto.f))discardPhoto();
  list.innerHTML=records.length?[...records].reverse().map(r=>'<article class="ride-record"><div class="ride-record-head"><strong>'+esc(r.customer||'Private ride')+'</strong><strong>'+money(r.quote.total)+'</strong></div><p class="muted">'+esc(r.date)+' · '+esc(r.miles)+' mi · '+esc(r.minutes)+' min · <span class="ride-status '+(r.paidOn?'paid':'')+'">'+(r.paidOn?'Paid':'Not paid')+'</span> · '+esc(methodName(r.quote))+'</p><p><strong>Pickup:</strong> '+esc(r.pickup)+'</p><p><strong>Drop-off:</strong> '+esc(r.dropoff)+'</p>'+privateCardDetails(r)+evidenceDetails(r)+'<div class="ride-actions" data-id="'+esc(r.id)+'">'+(!r.paidOn?'<button class="primary" type="button" data-ride="pay">Mark paid</button><button class="secondary" type="button" data-ride="method">Payment method</button>':'<button class="secondary" type="button" data-ride="undo-payment">Undo payment</button>')+(r.quote.method&&!authorizationMatches(r)&&(r.authorizations?.length||0)<5?'<button class="secondary" type="button" data-ride="authorize">Authorization</button>':'')+(!r.completedAt?'<button class="secondary" type="button" data-ride="complete">Complete ride</button>':'')+'<button class="secondary" type="button" data-ride="evidence">Dispute Evidence PDF</button><button class="secondary" type="button" data-ride="pdf">PDF</button><button class="secondary" type="button" data-ride="share">Share</button><button class="secondary" type="button" data-ride="email">Email</button><button class="secondary" type="button" data-ride="sms">Text</button><button class="secondary" type="button" data-ride="delete">Delete</button></div>'+(!r.paidOn?methodEditor(r)+(r.quote.method==='credit'?cardPaymentEditor(r):''):'')+(r.quote.method&&!authorizationMatches(r)&&(r.authorizations?.length||0)<5?authorizationEditor(r):'')+'</article>').join(''):'<p class="muted">No rides saved yet.</p>';
 }
 function refresh(){
  if(lastData!==data){discardPhoto();lastData=data;lastRateKey=null;lastHistoryKey=null;clearBooking();quoteForm.reset()}
  const r=getRates(),key=JSON.stringify(r||null);
  if(key!==lastRateKey){
   lastRateKey=key;
   for(const k of rateKeys)rates.elements[k].value=r?.[k]??'';
   rates.elements.identityMode.value=r?.identityMode||(r?.business?'company':'driver');
   rates.elements.business.value=r?.business||'';
   rates.elements.driver.value=r?.driver||'';
   syncIdentity();
   rates.elements.cardFeeRate.value=r?.cardFeeRate??DEFAULT_CARD_RATE;
   el('rideRateDetails').open=!r;
  }
  updateQuote();updateHistory();
 }
 function savePatch(patch){
  if(!canWrite())return false;
  const old=Object.fromEntries(Object.keys(patch).map(k=>[k,data[k]]));
  Object.assign(data,patch);
  if(changed())return true;
  Object.assign(data,old);refresh();return false;
 }
 function syncIdentity(){
  const company=rates.elements.identityMode.value==='company';
  el('rideCompanyWrap').hidden=!company;rates.elements.business.disabled=!company;rates.elements.business.required=company;
 }
 rates.addEventListener('change',e=>{if(e.target.name==='identityMode')syncIdentity()});
 rates.addEventListener('submit',e=>{
  e.preventDefault();if(!canWrite()||!rates.reportValidity())return;
  const r=Object.fromEntries(rateKeys.map(k=>[k,Number(rates.elements[k].value)]));
  if(!rateKeys.every(k=>valid(r[k])))return;
  r.business=rates.elements.business.value.trim();
  r.identityMode=rates.elements.identityMode.value;r.driver=rates.elements.driver.value.trim();
  if(!r.driver||r.identityMode==='company'&&!r.business){notifyDebt('Enter the driver name and company name if applicable.','error');return}
  r.cardFeeRate=Number(rates.elements.cardFeeRate.value);
  if(!valid(r.cardFeeRate)||r.cardFeeRate>10)return;
  if(savePatch({rideRates:r})){clearBooking();el('rideRateDetails').open=false}
 });
 quoteForm.addEventListener('input',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('change',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('submit',e=>{
  e.preventDefault();const q=currentQuote();if(!q||!canWrite())return;
  accepted=q;form.reset();syncBookingPayment();bookingPad.clear();form.elements.date.value=billISO(new Date());booking.hidden=false;
  el('rideAcceptedAmount').innerHTML='<span>Agreed fare · '+esc(methodName(q.quote))+'</span><strong>'+money(q.quote.total)+'</strong>';
  booking.scrollIntoView({block:'nearest',behavior:'smooth'});form.elements.pickup.focus({preventScroll:true});
 });
 el('rideCancel').onclick=clearBooking;
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!accepted||!canWrite()||!form.reportValidity())return;
  const values=Object.fromEntries(['pickup','dropoff','date','customer','email','phone'].map(k=>[k,form.elements[k].value.trim()]));
  if(!values.pickup||!values.dropoff||!billDateValid(values.date)){notifyDebt('Enter valid ride details.','error');return}
  const id='R-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
  const paid=form.elements.paid.checked;
  const cardPayment=paid&&accepted.quote.method==='credit'?readCardPayment(form):null;
  if(paid&&accepted.quote.method==='credit'&&!cardPayment)return;
  const r={...accepted,...values,id,paidOn:paid?billISO(new Date()):null,...(cardPayment?{cardPayment}:{})};
  const auth=signatureFromForm(form,bookingAuth,r);if(auth===null)return;if(auth)r.authorizations=[auth];
  if(cardPayment&&form.elements.completeNow.checked)r.completedAt=new Date().toISOString();
  const prepared=cardPayment?paymentPhoto(form,r):{bytes:null};if(!prepared)return;
  if(savePatch({privateRides:[...(data.privateRides||[]),r]})){clearBooking();quoteForm.reset();updateQuote();finishPaymentPhoto(r,prepared)}
 });
 function downloadBytes(bytes,filename){
  const blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 function download(r,evidence=false){downloadBytes(evidence?disputePdf(r):pdf(r),(evidence?'Dispute-Evidence-':r.paidOn?'Receipt-':'Ride-')+r.id+'.pdf')}
 async function share(r){
  const file=new File([pdf(r)],(r.paidOn?'Receipt-':'Ride-')+r.id+'.pdf',{type:'application/pdf'});
  if(navigator.share&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:documentTitle(r)})}catch(e){if(e.name!=='AbortError')download(r)}}else download(r);
 }
 function onMethodChange(e){
  const editor=e.target.closest('[data-method-id]');if(!editor)return;
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(r&&!r.paidOn)updateMethodEditor(editor,r);
 }
 list.addEventListener('input',onMethodChange);
 list.addEventListener('change',onMethodChange);
 list.addEventListener('submit',e=>{
  const authorization=e.target.closest('[data-authorization-id]');
  if(authorization){
   e.preventDefault();const r=(data.privateRides||[]).find(r=>r.id===authorization.dataset.authorizationId);
   if(!r||!canWrite()||(r.authorizations?.length||0)>=5||authorizationMatches(r))return;
   const a=signatureFromForm(authorization,authorization,r);if(!a)return;
   savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,authorizations:[...(x.authorizations||[]),a]}:x)});return;
  }
  const payment=e.target.closest('[data-card-pay-id]');
  if(payment){
   e.preventDefault();
   const r=(data.privateRides||[]).find(r=>r.id===payment.dataset.cardPayId);
   if(!r||r.paidOn||r.quote.method!=='credit'||!canWrite()||!payment.reportValidity())return;
   const cardPayment=readCardPayment(payment);if(!cardPayment)return;
   const updated={...r,paidOn:billISO(new Date()),cardPayment};
   if(!updated.completedAt&&payment.elements.completeNow.checked)updated.completedAt=new Date().toISOString();
   const prepared=paymentPhoto(payment,updated);if(!prepared)return;
   if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?updated:x)})){discardPhoto(payment);payment.hidden=true;finishPaymentPhoto(updated,prepared)}
   return;
  }
  const editor=e.target.closest('[data-method-id]');if(!editor)return;e.preventDefault();
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(!r||r.paidOn||!canWrite()||!editor.reportValidity())return;
  const quote=editedQuote(editor,r);if(!quote||quote.total<=0)return;
  if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,quote}:x)}))editor.hidden=true;
 });
 list.addEventListener('click',e=>{
  if(e.target.closest('[data-authorization-cancel]')){const f=e.target.closest('[data-authorization-id]');f.reset();signaturePad(f).clear();f.hidden=true;return}
  if(e.target.closest('[data-card-pay-cancel]')){const f=e.target.closest('[data-card-pay-id]');discardPhoto(f);f.reset();f.hidden=true;return}
  if(e.target.closest('[data-method-cancel]')){e.target.closest('[data-method-id]').hidden=true;return}

  const b=e.target.closest('[data-ride]');if(!b)return;
  const r=(data.privateRides||[]).find(r=>r.id===b.parentElement.dataset.id);if(!r)return;
  const action=b.dataset.ride;
  if(action==='undo-payment'){
   const updated=undoPayment(r);
   if(updated&&canWrite()&&confirm('Undo the recorded payment of '+money(r.quote.total)+'? The ride will become unpaid and card payment verification details will be cleared. Ride completion and customer authorizations are kept. This does not refund a real payment or change PDFs already saved.')){
    if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?updated:x)}))notifyDebt('Payment undone. Ride is unpaid.');
   }
   return;
  }
  if(action==='authorize'&&canWrite()){const f=b.closest('.ride-record').querySelector('[data-authorization-id]');if(f){f.hidden=false;signaturePad(f);f.elements.signer.focus()}return}
  if(action==='complete'&&canWrite()&&!r.completedAt){if(confirm('Confirm the ride has been completed? This records your confirmation time.'))savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,completedAt:new Date().toISOString()}:x)});return}
  if(action==='evidence'){if(confirm('This PDF includes private cardholder and authorization details. Any ID photo from payment confirmation is only in the original PDF saved then. Download for your records or a payment dispute?'))download(r,true);return}
  if((action==='method'||action==='pay'&&!r.quote.method)&&!r.paidOn&&canWrite()){
   const editor=b.closest('.ride-record').querySelector('[data-method-id]');
   editor.hidden=false;updateMethodEditor(editor,r);editor.elements.method.focus();return;
  }
  if(action==='pay'&&!r.paidOn&&r.quote.method==='credit'&&canWrite()){
   const editor=b.closest('.ride-record').querySelector('[data-card-pay-id]');
   editor.hidden=false;editor.elements.cardholder.focus();return;
  }
  if(action==='pay'&&!r.paidOn&&canWrite()&&confirm('Confirm that '+money(r.quote.total)+' has been received via '+methodName(r.quote)+'?')){
   savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,paidOn:billISO(new Date())}:x)});
  }else if(action==='delete'&&canWrite()&&confirm('Delete this saved ride?')){
   savePatch({privateRides:data.privateRides.filter(x=>x.id!==r.id)});
  }else if(action==='pdf')download(r);
  else if(action==='share')share(r);
  else if(action==='email'){
   location.href='mailto:'+encodeURIComponent(r.email||'')+'?subject='+encodeURIComponent(documentTitle(r)+' '+r.id)+'&body='+encodeURIComponent(message(r));
  }else if(action==='sms'){
   const phone=(r.phone||'').replace(/[^+\d]/g,'');
   location.href='sms:'+phone+(isIOS?'&':'?')+'body='+encodeURIComponent(message(r));
  }
 });
 window.renderPrivateRides=refresh;refresh();
})();

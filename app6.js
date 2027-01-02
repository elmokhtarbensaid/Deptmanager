// Statements are snapshots of recorded data. No report function saves or changes the database.
(()=>{
'use strict';
const types={phone:'Phone Lines',business:'Business bills',personal:'Personal bills',bills:'Bills',creditCards:'Credit cards',cards:'Credit card balances',debt:'Credit card payments',transactions:'Detailed card transactions',incomeSavings:'Income & savings',income:'Income received',savings:'Savings contributions',all:'Complete financial statement'};
const visibleTypes=Object.fromEntries(Object.entries(types).filter(([key])=>!['business','personal','cards','debt','transactions','income','savings'].includes(key)));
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
const billLabel=(b,state)=>billDisplayName(b,state);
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
 if(type==='phone'){
   if(!window.phoneLines)throw Error('Phone Lines is unavailable.');
   return {type,from,to,now,periodLabel,selectedMonths,phone:window.phoneLines.report(state,options,from,to,months,now)};
 }


 const cards=(state.cards||[]).filter(c=>(!cardId||String(c.id)===cardId)&&(cardIds===null||cardIds.includes(String(c.id)))),chosenCard=cardId||cardIds!==null?cards.map(c=>String(c.name||'Card')).join(', '):'';
 if(type==='cards')return {type,from,to,now,chosenCard,cardBalances:currentCardRows(state,cards,now)};
 if(type==='creditCards'){
   const transactions=cardHistory(cards,from,cutoff).filter(t=>inMonths(t.date)).sort(sortDate),payments=transactions.filter(t=>t.type==='payment');
   return {type,from,to,now,chosenCard,periodLabel,selectedMonths,cardBalances:currentCardRows(state,cards,now),transactions,payments,monthly:months.map(month=>({month,amount:total(payments.filter(t=>t.date.slice(0,7)===month))}))};
 }
 if(type==='transactions')return {type,from,to,now,chosenCard,periodLabel,selectedMonths,transactions:cardHistory(cards,from,cutoff).filter(t=>inMonths(t.date)).sort(sortDate)};
 const billsEnabled=['business','personal','bills','all'].includes(type),debtEnabled=['debt','all'].includes(type),incomeEnabled=['income','incomeSavings','all'].includes(type),savingsEnabled=['savings','incomeSavings','all'].includes(type);
 const bills=billsEnabled?(state.bills||[]).filter(b=>(type==='bills'||type==='all'||category(b).toLowerCase()===type)&&(!billId||String(b.id)===billId||billFilterId(b).slice(5)===billId)&&(billIds===null||billIds.includes(String(b.id))||billIds.includes(billFilterId(b).slice(5)))):[];
 const chosen=new Set(bills),schedule=[],payments=[],receipts=[],shared=[],sharedKeys=new Map();
 const mark=(b,key)=>{if(!sharedKeys.has(b))sharedKeys.set(b,new Set());sharedKeys.get(b).add(key)};
 const occurrence=(b,key,d,estimated)=>{const own=cents(billAmount(b,key)),full=cents(billFullAmount(b,key)),pd=b.paid?.[key]?billCashDate(b,key):null;
   const paid=!!pd&&billDateValid(pd)&&pd<=cutoff;
   return {b,key,date:d,name:billLabel(b,state),category:category(b),own,full,paid,paidDate:paid?pd:'',estimated:!!estimated&&!paid,status:paid?'Paid':d<=cutoff?'Unpaid':'Upcoming'};
 };
 if(billsEnabled)for(const x of (selectedMonths?selectedMonths.flatMap(m=>rowsForRange(m+'-01',billISO(new Date(+m.slice(0,4),+m.slice(5),0,12)))):rowsForRange(from,to))){
   if(!chosen.has(x.b)||!inMonths(x.date))continue;const key=billKey(x),row=occurrence(x.b,key,x.date,x.estimated||x.b.amountType==='variable'&&x.b.actual?.[key]==null);
   schedule.push(row);mark(x.b,key);
 }
 for(const b of bills){
   for(const [key,paid] of Object.entries(b.paid||{})){
     if(!paid)continue;
     const date=billCashDate(b,key);if(!actualDate(date))continue;
     payments.push({b,key,date,name:billLabel(b,state),category:category(b),due:billScheduledDate(b,key),amount:cents(billCashAmount(b,key)),legacy:b.cashPaidSources?.[key]==='inferred'||!billDateValid(b.cashPaidDates?.[key])||b.cashPaidAmounts?.[key]==null});mark(b,key);
   }
   for(const [key,list] of Object.entries(b.reimbursements||{}))for(const r of (Array.isArray(list)?list:[])){
     if(!actualDate(r.date))continue;
     receipts.push({b,key,date:r.date,name:billLabel(b,state),category:category(b),due:billScheduledDate(b,key),amount:cents(r.amount)});mark(b,key);
   }
 }
 const phoneAccount=!!state.phoneLines;
 const phoneSelected=phoneAccount&&(billId===VERIZON_BILL_FILTER.slice(5)||billIds?.includes(VERIZON_BILL_FILTER.slice(5)));
 if(billsEnabled&&type!=='business'&&(!billId&&billIds===null||phoneSelected))for(const r of phoneAccountReceipts(state))if(actualDate(r.date))receipts.push({account:true,groupId:phoneAccount?VERIZON_BILL_FILTER:'phone-account',date:r.date,name:phoneAccount?phoneAccountBillName(state):'Phone Lines (account payments)',category:'Personal',due:'—',amount:cents(r.amount)});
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
 // Roll up the phone account only; unrelated same-name bills retain their original identities.
 const groupMap=new Map();
 const addGroup=(id,name,cat)=>{
  const existing=groupMap.get(id);
  if(existing)existing.categories.add(cat);else groupMap.set(id,{name,categories:new Set([cat])});
 };
 for(const b of bills)addGroup(billFilterId(b),billLabel(b,state),category(b));
 for(const r of receipts.filter(r=>r.account))addGroup(r.groupId,r.name,r.category);
 const groups=[...groupMap].map(([id,g])=>{
  const s=schedule.filter(r=>billFilterId(r.b)===id),p=payments.filter(r=>billFilterId(r.b)===id),r=receipts.filter(r=>r.account?r.groupId===id:billFilterId(r.b)===id);
  return {name:g.name,category:[...g.categories].sort().join(' / '),due:total(s,'own'),unpaid:total(s.filter(x=>!x.paid),'own'),grossPaid:total(p),received:total(r),paymentCount:p.length,hasRecords:!!(s.length||p.length||r.length)};
 }).filter(r=>r.hasRecords).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 return {type,from,to,cutoff,now,months,selectedMonths,periodLabel,billCategories:[...new Set([...bills.map(category),...receipts.map(r=>r.category)])].sort(),chosenCard:type==='debt'?chosenCard:'',billsEnabled,debtEnabled,incomeEnabled,savingsEnabled,chosenBill:billId||billIds!==null?[...new Set(bills.map(b=>billLabel(b,state)))].join(', '):'',schedule,payments,receipts,shared,debt,income,savings,totals,monthly,groups};
}
const creditCardStatementDefaults=['cardBalances','payments','cardTransactions','monthly'];
const incomeSavingsDefaults=['monthly','incomeDetail','payments'];
const billStatementDefaults=['summary','billSummary','monthly','history','comments'];
const compactBillType=type=>['business','personal','bills'].includes(type);
function billSelectionLabel(groups,selection){
 if(selection===null)return 'All bills';
 const match=groups.find(g=>g.options.length===selection.size&&g.options.every(o=>selection.has(o.id)));
 return match?match.label:'';
}
function compactBillReport(m,selected=billStatementDefaults){
 const has=s=>selected.includes(s),f=format,t=m.totals,sections=[];
 const table=(title,headers,widths,rows,note='',right=[],totalRow=false)=>sections.push({kind:'table',title,headers,widths,rows,note,right,totalRow});
 const merged=m.type==='bills',mixed=merged&&m.billCategories.length>1,personal=m.type==='personal'||merged&&m.billCategories.includes('Personal'),hasShared=(personal||merged)&&!!(m.shared.length||m.receipts.length);
 const reportTitle=merged?(m.billCategories.length===1?m.billCategories[0]+' Bills Statement':'Bills Statement'):(personal?'Personal Bills Statement':'Business Bills Statement');
 const duplicateNames=new Set(m.groups.filter(g=>m.groups.some(h=>g.name===h.name&&g.category!==h.category)).map(g=>g.name));
 const cards=[[hasShared?'Total billed (my share)':'Total billed',f(t.due)],[hasShared?'Total payments (full)':'Total payments',f(t.grossPaid)],[hasShared?'Outstanding (my share)':'Outstanding',f(t.unpaid)],[hasShared?'Monthly average (my share)':'Monthly average',f(Math.round(t.due/m.months.length))]];
 const shared=has('shared')&&(m.shared.length||m.receipts.length);
 const shareBasis=hasShared?' Billed and outstanding reflect your share; cash payments reflect the full amount paid.':'';
 const receiptBasis=hasShared?' Reimbursements received: '+f(t.reimbursed)+'. Net cash outflow: '+f(t.net)+'.':'';
 const review='* Payment date or amount was inferred by an earlier app version.';
 if(has('summary'))sections.push({kind:'cards',title:'Statement summary',cards,note:'Billed and outstanding use due dates'+(m.shared.length||hasShared?' and your share':'')+'. Payments use actual payment dates'+(m.shared.length||hasShared?' and full cash amounts':'')+'. Status as of '+m.cutoff+'.'+(t.paidDue!==t.grossPaid?' Paid against scheduled bills: '+f(t.paidDue)+'.':'')+(t.unpaid?' Past due: '+f(t.overdue)+'; upcoming: '+f(t.unpaid-t.overdue)+'.':'') +receiptBasis+' App records, not a verified bank or tax statement.'});
 if(has('billSummary'))table('Bill summary',mixed?['Bill name','Category','Billed','Payments','Total paid','Outstanding']:['Bill name','Billed','Payments','Total paid','Outstanding'],mixed?[153,67,85,65,85,85]:[220,85,65,85,85],[
  ...m.groups.map(r=>[r.name,...(mixed?[r.category]:[]),f(r.due),String(r.paymentCount),f(r.grossPaid),f(r.unpaid)]),
  ['Total',...(mixed?['']:[]),f(t.due),String(m.payments.length),f(t.grossPaid),f(t.unpaid)]
 ],'Payment counts and amounts use actual payment dates.'+shareBasis,mixed?[2,3,4,5]:[1,2,3,4],true);
 if(has('monthly'))table('Monthly breakdown',['Month','Billed','Paid (due)','Cash paid','Outstanding'],[180,90,90,90,90],[
  ...m.monthly.map(r=>[monthName(r.month),f(r.due),f(r.paidDue),f(r.grossPaid),f(r.unpaid)]),
  ['Total',f(t.due),f(t.paidDue),f(t.grossPaid),f(t.unpaid)]
 ],'Paid (due) is the covered amount of bills due that month; cash paid uses payment dates.'+shareBasis,[1,2,3,4],true);
 if(has('charts'))for(let i=0;i<m.monthly.length;i+=12)sections.push({kind:'chart',title:'Paid bills by due month',data:m.monthly.slice(i,i+12).map(r=>[monthName(r.month),r.paidDue])});
 const matched=new Map();for(const p of m.payments){if(!matched.has(p.b))matched.set(p.b,new Map());matched.get(p.b).set(p.key,p)}
 const seen=new Set(),history=[];
 for(const s of m.schedule){
  const p=matched.get(s.b)?.get(s.key);if(p)seen.add(p);
  const legacy=s.paid&&(s.b.cashPaidSources?.[s.key]==='inferred'||!billDateValid(s.b.cashPaidDates?.[s.key])||s.b.cashPaidAmounts?.[s.key]==null);
  history.push({b:s.b,key:s.key,name:s.name,category:s.category,due:s.date,paid:s.paidDate,amount:s.own,cash:p?.amount,status:s.status+(s.estimated?' / est.':'')+(s.paid&&!p?' (outside period)':''),legacy:!!legacy});
 }
 for(const p of m.payments)if(!seen.has(p))history.push({b:p.b,key:p.key,name:p.name,category:p.category,due:p.due,paid:p.date,amount:null,cash:p.amount,status:'Paid (due outside)',legacy:p.legacy});
 history.sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));
 const noteFor=r=>r.paid?billPaymentComment(r.b,r.key).trim():'';
 const detail=r=>[r.name+(mixed&&duplicateNames.has(r.name)?' ('+r.category+')':'')+(has('comments')&&noteFor(r)?'\nNote: '+noteFor(r):''),r.due,r.paid?r.paid+(r.legacy?'*':''):'—',r.amount===null?'—':f(r.amount),r.cash===undefined?'—':f(r.cash)+(r.legacy?'*':''),r.status];
 const heads=['Bill / note','Due date','Paid on','Billed','Cash paid','Status'],widths=[180,79,80,67,70,64],right=[3,4];
 if(has('history')||has('schedule')||has('payments'))table('Detailed bill and payment history',heads,widths,history.map(detail),'Each bill appears once. Cash paid includes only payments in the chosen period. A dash indicates not applicable or outside the period.'+(history.some(r=>r.legacy)?' '+review:'')+shareBasis,right);
 else if(has('comments')){const notes=history.filter(r=>noteFor(r));table('Payment comments and notes',['Bill','Paid on','Comment'],[170,85,285],notes.map(r=>[r.name,r.paid,noteFor(r)]))}
 if(has('unpaid')&&m.schedule.some(r=>!r.paid))table('Unpaid and upcoming bills',['Bill','Due date','Amount','Status'],[270,90,90,90],m.schedule.filter(r=>!r.paid).map(r=>[r.name,r.date,f(r.own),r.status+(r.estimated?' / est.':'')]),'Only bills due in the selected period.',[2]);
 if(shared){
  table('Shared bill breakdown',['Bill / date','Full bill','Your share','Others share','Received by cutoff','Outstanding'],[145,75,75,80,90,75],m.shared.map(r=>[r.name+'\n'+r.date,f(r.full),f(r.own),f(r.full-r.own),personal&&r.b.phoneMonths?.[r.key]?'—':f(r.received),personal&&r.b.phoneMonths?.[r.key]?'—':f(r.outstanding)]),'Received by cutoff may include earlier receipts.'+(personal?' Phone Lines account balances are shown separately in the Phone Lines statement; account-level receipts are not allocated to individual monthly bills.':''),[1,2,3,4,5]);
  table('Reimbursement payment history',['Received date','Bill','Bill date','Amount'],[95,245,100,100],m.receipts.map(r=>[r.date,r.name,r.due,f(r.amount)]),'Reimbursements received in period: '+f(t.reimbursed)+'. Net bill outflow: '+f(t.net)+'.',[3]);
 }
 const period=m.periodLabel||m.from+' to '+m.to,periodDetail=period.length>200?period:'',label=m.chosenBill?.length>120?'Selected bills':m.chosenBill;
 return {title:reportTitle,subtitle:(label?label+' | ':'')+(periodDetail?m.selectedMonths.length+' selected months':period),periodDetail,generated:m.now,sections,compact:true};
}

function buildReport(m,selected=compactBillType(m.type)?billStatementDefaults:m.type==='creditCards'?creditCardStatementDefaults:m.type==='incomeSavings'?incomeSavingsDefaults:defaults){
 if(compactBillType(m.type))return compactBillReport(m,selected);
 const include=s=>selected.includes(s),f=format, sections=[], summary=[];
 const table=(title,headers,widths,rows,note='',right=[])=>sections.push({kind:'table',title,headers,widths,rows,note,right});
 const bars=(title,data)=>sections.push({kind:'chart',title,data});
 const add=(label,amount)=>summary.push([label,f(amount)]);
 const selectionLabel=label=>label.length>120?'Selected records':label;
 const periodText=m.periodLabel||m.from+' to '+m.to,periodDetail=periodText.length>200?periodText:'';
 const periodSubtitle=(label='')=>(label?selectionLabel(label)+' | ':'')+(periodDetail?m.selectedMonths.length+' selected months':periodText);

 if(m.type==='phone'){
   const p=m.phone;
   add('Selected monthly responsibilities',total(p.rows));add('Member payments received',total(p.receipts));if(p.ownPayments?.length)add('Own payments (not reimbursements)',total(p.ownPayments));
   table('Phone Lines summary',['Measure','Amount'],[365,175],summary,'Monthly responsibilities and recorded receipts; not a carrier invoice.',[1]);
   table('Monthly line responsibilities',['Bill month','Person','Phone line','Amount','Carrier status'],[85,125,150,90,90],p.rows.map(r=>[r.month,r.person,r.line,f(r.amount),r.paid?'Paid':r.credit?'Credit month':'Unpaid']),'Carrier payment status is separate from member balances.',[3]);
   table('Member payments received',['Date','Person','Amount','Note'],[95,145,100,200],p.receipts.map(r=>[r.date,r.person,f(r.amount),r.note||'-']),'Payments are member-level; a line filter includes payments of its relevant owners, not an invented allocation to a single line or bill month.',[2]);
   if(p.ownPayments?.length)table('Own payments (not reimbursements)',['Date','Person','Amount','Note'],[95,145,100,200],p.ownPayments.map(r=>[r.date,r.person,f(r.amount),r.note||'-']),'Personal balance allocations only. Actual carrier payments are recorded in Bills.',[2]);
   table('Outstanding phone balances',['Person','Responsibility','Payments','Balance'],[225,105,105,105],p.balances.map(r=>[r.name,f(r.charged),f(r.received),f(r.balance)]),'As of '+(m.to<m.now?m.to:m.now)+'. Negative balance means member credit. Includes earlier entered bills and payments.',[1,2,3]);
   return {title:types.phone,subtitle:periodSubtitle(p.chosen),periodDetail,generated:m.now,sections};
 }
 if(m.type==='creditCards'){
   const balances=m.cardBalances,rows=m.transactions,payments=m.payments,showBalances=include('cardBalances'),showPayments=include('payments'),showTransactions=include('cardTransactions');
   if(showBalances){add('Current outstanding balance',total(balances));add('Total credit limit',total(balances,'limit'));add('Monthly minimums',total(balances,'minimum'))}
   if(showPayments||showTransactions){add('Payments in selected period',total(payments));summary.push(['Payment count',String(payments.length)])}
   if(showTransactions){add('Charges in selected period',total(rows.filter(r=>!['payment','credit'].includes(r.type))));add('Credits in selected period',total(rows.filter(r=>r.type==='credit')))}
   if(summary.length)table('Statement summary',['Measure','Amount'],[365,175],summary,(showBalances?'Current balances as of '+m.now+'. Payment and transaction activity uses the selected period. ':'')+'App records, not an official lender statement.',[1]);
   if(showBalances)table('Credit card balances',['Card / issuer','Balance','Credit limit','APR','Minimum','Due day'],[155,87,87,60,91,60],balances.map(r=>[r.name+'\n'+r.issuer,f(r.amount),f(r.limit),r.apr.toFixed(2)+'%',f(r.minimum),String(r.dueDay)]),'As of '+m.now+'. Includes earlier recorded activity. Minimums use saved amounts when available; otherwise estimates.',[1,2,3,4,5]);
   if(include('monthly'))table('Monthly payments',['Month','Payments'],[365,175],m.monthly.map(r=>[monthName(r.month),f(r.amount)]),'Payments are grouped by recorded payment date.',[1]);
   if(include('charts'))for(let i=0;i<m.monthly.length;i+=12)bars('Credit card payments by month',m.monthly.slice(i,i+12).map(r=>[monthName(r.month),r.amount]));
   if(showPayments&&!showTransactions)table('Credit card payment history',['Date','Card','Description','Amount','Balance after'],[80,125,150,85,100],payments.map(r=>[r.date,r.name,r.note||'-',f(r.amount),f(r.balanceAfter)]),'Payments reduce debt; they are not additional bill expenses.',[3,4]);
   if(showTransactions){
    const keys=[...new Set(rows.map(r=>r.cardKey))];
    if(showPayments&&payments.length)table('Payment totals by card',['Card','Payments','Total paid'],[300,100,140],keys.filter(k=>payments.some(p=>p.cardKey===k)).map(k=>{const p=payments.filter(r=>r.cardKey===k);return [p[0].name,String(p.length),f(total(p))]}),'Individual payment entries appear in the transaction history below, not a second payment list.',[1,2]);
    for(const key of keys){const group=rows.filter(r=>r.cardKey===key);table(group[0].name+' - transaction history',['Date','Type','Description','Amount','Balance after'],[90,75,185,90,100],group.map(r=>[r.date,r.type,r.note||'-',f(r.signed),f(r.balanceAfter)]),'Balance after includes all earlier recorded transactions and the starting balance.',[3,4])}
    if(!keys.length)table('Transaction history',['Date','Type','Description','Amount','Balance after'],[90,75,185,90,100],[],'No matching records.',[3,4]);
   }
   return {title:'Credit Cards Statement',subtitle:periodSubtitle(m.chosenCard),periodDetail,generated:m.now,sections,compact:true};
 }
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
   if(m.type==='incomeSavings')for(let i=0;i<m.monthly.length;i+=12)bars('Recorded savings contributions by month',m.monthly.slice(i,i+12).map(r=>[monthName(r.month),r.savings]));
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
   table('Shared bill breakdown',['Bill / date','Full bill','Your share','Others share','Received by cutoff','Outstanding'],[145,75,75,80,90,75],m.shared.map(r=>[r.name+'\n'+r.date,f(r.full),f(r.own),f(r.full-r.own),r.b.phoneMonths?.[r.key]?'—':f(r.received),r.b.phoneMonths?.[r.key]?'—':f(r.outstanding)]),'Phone Lines balances are account-level and shown in the Phone Lines statement. For other shared occurrences relevant to the period. Received by cutoff can include receipts from before the period; outstanding is not an additional bill expense.',[1,2,3,4,5]);
   table('Reimbursement payment history',['Received date','Bill / category','Bill date','Amount'],[95,245,100,100],m.receipts.map(r=>[r.date+(r.legacy?'*':''),r.name+'\n'+r.category,r.due,f(r.amount)+(r.legacy?'*':'')]),'Only reimbursements with receipt dates in the selected period. Phone account payments are included when viewing all personal bills or the complete phone account, not individual monthly bills.',[3]);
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
 const pages=[];let page,y;const compact=!!report.compact,rowMin=compact?17:22,rowPad=compact?5:9,rowStep=11;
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
 function title(s){text(s,M,y,13,true,teal);y+=compact?19:22}
 function note(s){if(!s)return;const lines=wrap(s,W-2*M,8.5);ensure(lines.length*12+8);for(const l of lines){text(l,M,y,8.5,false,muted);y+=12}y+=7}
 function header(sec){let x=M;const lines=sec.headers.map((h,i)=>wrap(h,sec.widths[i]-12,8.5,true)),h=Math.max(22,...lines.map(l=>l.length*10+10));rect(M,y,W-2*M,h,pale);for(let i=0;i<lines.length;i++){const right=sec.right.includes(i);lines[i].forEach((l,j)=>text(l,x+(right?sec.widths[i]-6:6),y+6+j*10,8.5,true,teal,right?'right':'left'));x+=sec.widths[i]}y+=h;line(M,y,W-M)}
 newPage();
 if(report.periodDetail){for(const l of wrap('Included months: '+report.periodDetail,W-2*M,8.5)){ensure(12);text(l,M,y,8.5,false,muted);y+=12}y+=7}
 for(const sec of report.sections){
  if(sec.kind==='cards'){
   ensure(134);title(sec.title);const w=(W-2*M-10)/2;sec.cards.forEach(([label,value],i)=>{const x=M+(i%2)*(w+10),top=y+Math.floor(i/2)*48;rect(x,top,w,42,pale);text(label,x+10,top+6,9,false,muted);text(value,x+10,top+20,15,true,teal)});y+=96;note(sec.note);y+=4;continue;
  }
  if(sec.kind==='chart'){
   const needed=22+sec.data.length*17+12;ensure(needed);title(sec.title);
   const max=Math.max(1,...sec.data.map(x=>Math.max(0,x[1]))),barX=M+102,barWidth=342;
   for(const [name,amount] of sec.data){text(name,M,y+3,9);rect(barX,y+1,barWidth,11,pale);if(amount>0)rect(barX,y+1,barWidth*amount/max,11,teal);text(format(amount),W-M,y+3,9,false,ink,'right');y+=17}y+=12;continue;
  }
  ensure(compact?62:70);title(sec.title);header(sec);
  if(!sec.rows.length){text('No matching records.',M+6,y+9,9,false,muted);y+=27}
  for(const [index,row] of sec.rows.entries()){
   const bold=!!sec.totalRow&&index===sec.rows.length-1;const wrapped=row.map((v,i)=>wrap(v,sec.widths[i]-13,9,bold));
   // Split exceptionally long notes across rows/pages instead of clipping.
   let offset=0,maxLines=Math.max(...wrapped.map(v=>v.length));const fullHeight=Math.max(rowMin,maxLines*rowStep+rowPad);const tail=compact&&index===sec.rows.length-1&&sec.note?wrap(sec.note,W-2*M,8.5).length*12+25:0;
   // Normal rows move intact to a new page; only rows too tall for a page can split.
   if(y+fullHeight+tail>END&&fullHeight+tail<=END-180){newPage();title(sec.title+' (continued)');header(sec)}
   do{
    if(y+rowMin>END){newPage();title(sec.title+' (continued)');header(sec)}
    const count=Math.min(maxLines-offset,Math.max(1,Math.floor((END-y-rowPad-1)/rowStep))),h=Math.max(rowMin,count*rowStep+rowPad);
    if(y+h>END){newPage();title(sec.title+' (continued)');header(sec);continue}
    if(bold||index%2===1)rect(M,y,W-2*M,h,bold?pale:'#f8fafb');
    let x=M;wrapped.forEach((ls,i)=>{const right=sec.right.includes(i);ls.slice(offset,offset+count).forEach((s,j)=>text(s,x+(right?sec.widths[i]-6:6),y+(compact?3:5)+j*rowStep,9,bold,ink,right?'right':'left'));x+=sec.widths[i]});y+=h;line(M,y,W-M);offset+=count;
   }while(offset<maxLines);
  }
  y+=compact?4:8;note(sec.note);y+=compact?4:10;
 }
 for(let i=0;i<pages.length;i++){page=pages[i];line(M,759,W-M);text('Recorded financial activity - Personal Finance Manager',M,767,8,false,muted);text('Page '+(i+1)+' of '+pages.length,W-M,767,8,false,muted,'right')}
 return pages;
}
const color=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
const n=v=>Number(v.toFixed(2));
function pdfString(s){return '('+Array.from(printable(s),c=>{const x=c.codePointAt(0),v=winAnsi[x]||x;if(v===40||v===41||v===92)return '\\'+String.fromCharCode(v);if(v<32||v>126)return '\\'+v.toString(8).padStart(3,'0');return c}).join('')+')'}
function buildPdf(pages,logo=null,pageSizes=null,pageImages=null){
 const objects=[null,'','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 let logoId=0;if(logo?.hex){logoId=objects.length;const stream=logo.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+logo.width+' /Height '+logo.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 const kids=[];
 for(const [pageIndex,page] of pages.entries()){
  const [pageW,pageH]=pageSizes?.[pageIndex]||[W,H];
  if(!Number.isFinite(pageW)||!Number.isFinite(pageH)||pageW<=0||pageH<=0||pageW>14400||pageH>14400)throw Error("Invalid PDF page dimensions.");
  let stream='',imageId=0;
  const image=pageImages?.[pageIndex];
  if(image?.hex){imageId=objects.length;const raster=image.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+raster.length+' >>\nstream\n'+raster+'\nendstream');stream='q '+n(pageW)+' 0 0 '+n(pageH)+' 0 0 cm /PageImage Do Q\n'}
  for(const op of imageId?[]:page){
   if(op.type==='rect')stream+=color(op.fill)+' rg '+n(op.x)+' '+n(pageH-op.top-op.h)+' '+n(op.w)+' '+n(op.h)+' re f\n';
   else if(op.type==='line')stream+=color(op.color)+' RG 0.5 w '+n(op.x)+' '+n(pageH-op.top)+' m '+n(op.x2)+' '+n(pageH-op.top)+' l S\n';
   else if(op.type==='path'&&op.points.length>1)stream+=color(op.color)+' RG 1.4 w 1 J 1 j '+op.points.map(([x,y],i)=>n(x)+' '+n(pageH-y)+(i?' l ':' m ')).join('')+'S\n';
   else if(op.type==='logo'&&logoId)stream+='q '+op.w+' 0 0 '+op.h+' '+op.x+' '+(pageH-op.top-op.h)+' cm /Logo Do Q\n';
   else if(op.type==='text'){const x=op.align==='right'?op.x-textWidth(op.s,op.size,op.bold):op.x;stream+='BT /'+(op.bold?'F2':'F1')+' '+op.size+' Tf '+color(op.color)+' rg 1 0 0 1 '+n(x)+' '+n(pageH-op.top-op.size*0.84)+' Tm '+pdfString(op.s)+' Tj ET\n'}
  }
  const content=objects.length;objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const id=objects.length;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+n(pageW)+' '+n(pageH)+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+((logoId||imageId)?' /XObject << '+(logoId?'/Logo '+logoId+' 0 R ':'')+(imageId?'/PageImage '+imageId+' 0 R ':'')+'>>':'')+' >> /Contents '+content+' 0 R >>');
 }
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}
window.financeStatements={textWidth,wrap,collect,buildReport,paginate,buildPdf,types,visibleTypes,defaults,billStatementDefaults,creditCardStatementDefaults,incomeSavingsDefaults,billSelectionLabel,labels};
function init(){
 const $=id=>document.getElementById(id),form=$('financeStatementForm');if(!form)return;
 const type=$('financeStatementType'),monthButton=$('financeStatementMonths'),bill=$('financeStatementBill'),card=$('financeStatementCard'),preview=$('financeStatementPreview'),status=$('financeStatementStatus'),actions=$('financeStatementActions'),generate=$('financeStatementGenerate');
 const now=billISO(new Date());let selectedMonths=[now.slice(0,7)],periodMode='months',dateRange={from:now.slice(0,7)+'-01',to:now};const billSelections=new Map(),cardSelections=new Map();
 let snapshot=null,request=0,logoPromise,activeOptionType=null;const optionSelections=new Map();
 const open=()=>document.documentElement.dataset.appAccess==='open';
 function invalidate(){request++;snapshot=null;preview.replaceChildren();preview.classList.remove('statement-actual-size');$('financeStatementZoom').textContent='Actual size';preview.hidden=true;actions.hidden=true;status.textContent='';generate.disabled=false}
 function billGroups(){return billFilterGroups(type.value).filter(g=>g.id!=='debt')}
 function selectionFor(map){return map.get(type.value)??null}
 function updateBills(){
  const enabled=['business','personal','bills','all'].includes(type.value);$('financeStatementBillWrap').hidden=!enabled;
  if(enabled){const groups=billGroups(),selection=selectionFor(billSelections);filterButton(bill,groups.flatMap(g=>g.options),selection,'All bills','bills');if(type.value==='bills'){const label=billSelectionLabel(groups,selection);if(label)bill.textContent=label}}
 }
 function updateCards(){
  const enabled=['cards','debt','transactions','creditCards'].includes(type.value);$('financeStatementCardWrap').hidden=!enabled;
  if(enabled)filterButton(card,creditCardFilterGroups().flatMap(g=>g.options),selectionFor(cardSelections),'All cards','cards');
 }
 function updateControls(){
   const balanceOnly=type.value==='cards',cardHistoryType=['debt','transactions','phone','creditCards'].includes(type.value);
   const isPhone=type.value==='phone';
   $('phoneStatementPersonWrap').hidden=true;$('phoneStatementLineWrap').hidden=true;
   generate.textContent=isPhone?'Configure statement':'Generate statement';
   if(!cardHistoryType&&(periodMode==='all'||periodMode==='custom'&&(!dateRange.from||!dateRange.to)))periodMode='months';
   $('financeStatementPeriodWrap').hidden=balanceOnly||isPhone;updateBills();updateCards();
   if(periodMode==='custom'){monthButton.textContent=(dateRange.from||'First recorded date')+' – '+(dateRange.to||'Today');monthButton.title=monthButton.textContent}
   else if(periodMode==='all'){monthButton.textContent='All recorded dates';monthButton.title=monthButton.textContent}
   else monthFilterButton(monthButton,selectedMonths);
   $('financeStatementOptions').hidden=balanceOnly||type.value==='transactions'||isPhone;
   const bills=['business','personal','bills','all'].includes(type.value);
   const compact=compactBillType(type.value);
   const creditCards=type.value==='creditCards',incomeSavings=type.value==='incomeSavings';
   const allowed={summary:compact,history:compact,comments:compact,cardBalances:creditCards,cardTransactions:creditCards,monthly:true,billSummary:bills,schedule:bills&&!compact,payments:bills&&!compact||['all','debt','savings','creditCards','incomeSavings'].includes(type.value),unpaid:bills,shared:bills,incomeDetail:['income','incomeSavings','all'].includes(type.value),charts:true};
   const optionType=compact||creditCards||incomeSavings?type.value:'standard',fields=[...form.querySelectorAll('[data-statement-option]')];
   if(activeOptionType!==optionType){
    if(activeOptionType)optionSelections.set(activeOptionType,fields.filter(el=>el.querySelector('input').checked).map(el=>el.dataset.statementOption));
    const chosen=optionSelections.get(optionType)||(compact?billStatementDefaults:creditCards?creditCardStatementDefaults:incomeSavings?incomeSavingsDefaults:defaults.filter(x=>x!=='charts'));
    for(const el of fields)el.querySelector('input').checked=chosen.includes(el.dataset.statementOption);
    activeOptionType=optionType;
   }
   fields.forEach(el=>{el.hidden=$('financeStatementOptions').hidden||!allowed[el.dataset.statementOption];el.querySelector('input').disabled=el.hidden});
   const monthlyField=form.querySelector('[data-statement-option="monthly"]');monthlyField.lastChild.textContent=compact?'Monthly breakdown':creditCards?'Monthly payments':'Monthly summary';
   const paymentField=form.querySelector('[data-statement-option="payments"]');paymentField.lastChild.textContent=creditCards?'Payment history / totals':incomeSavings?'Savings contributions':'Detailed payment history';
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
   if(type.value==='phone'){const dates=[...(window.phoneLines?.monthRows(data)||[]).map(x=>x.m.month+'-01'),...(window.phoneLines?.payments(data)||[]).map(x=>x.r.date)].filter(d=>d<=today).sort();return {from:dates[0]||today,to:today}}
   const dates=(data.cards||[]).filter(c=>selection===null||selection.has(String(c.id))).flatMap(c=>(c.transactions||[]).map(t=>t.date)).filter(d=>billDateValid(d)&&d<=today).sort();
   return {from:dates[0]||today,to:today};
 };
 const options=()=>{
   const today=billISO(new Date()),kind=type.value,selectedCards=selectionFor(cardSelections),selectedBills=selectionFor(billSelections);
   const cardIds=selectedCards===null?null:[...selectedCards],billIds=selectedBills===null?null:[...selectedBills].map(id=>id.slice(5));
   if(kind==='cards')return {type:kind,cardIds,from:today,to:today};
   const bounds=historyBounds();
   const phoneFilters=kind==='phone'?{phonePerson:$('phoneStatementPerson')?.value||'',phoneLine:$('phoneStatementLine')?.value||''}:{};
   if(periodMode==='months')return {type:kind,billIds,cardIds,months:selectedMonths,...phoneFilters};
   return {type:kind,billIds,cardIds,...phoneFilters,from:periodMode==='all'?bounds.from:dateRange.from||bounds.from,to:periodMode==='all'?bounds.to:dateRange.to||bounds.to};
 };
 form.addEventListener('change',()=>{invalidate();updateControls()});
 monthButton.onclick=()=>openBillMonths({months:selectedMonths,range:dateRange,rangeMode:periodMode==='custom',rangeBounds:['debt','transactions','phone','creditCards'].includes(type.value)?historyBounds():null,allowAll:['debt','transactions','phone','creditCards'].includes(type.value),allLabel:'All recorded dates',onApply:months=>{if(months===null)periodMode='all';else{periodMode='months';selectedMonths=months}invalidate();updateControls()},onRange:value=>{dateRange=value;periodMode='custom';invalidate();updateControls()}});
 bill.onclick=()=>openBillFilter({groups:billGroups,selection:selectionFor(billSelections),noun:'bills',onApply:selection=>{billSelections.set(type.value,selection);invalidate();updateControls()}});
 card.onclick=()=>openBillFilter({groups:creditCardFilterGroups,selection:selectionFor(cardSelections),noun:'cards',onApply:selection=>{cardSelections.set(type.value,selection);invalidate();updateControls()}});
 document.querySelector('[data-tab=statements]')?.addEventListener('click',updateControls);
 async function generateStatement(e){
   e.preventDefault();if(!open()){status.textContent='Unlock the app before generating a statement.';return}if(generate.disabled)return;if(type.value==='phone'){invalidate();window.phoneStatement.chooseStatement();return}invalidate();const id=request;generate.disabled=true;status.textContent='Preparing statement...';
   try{
     const o=options(),chosen=[...form.querySelectorAll('[data-statement-option] input:checked:not(:disabled)')].map(x=>x.value);
     const model=collect(data,o),report=buildReport(model,chosen);if(!report.sections.length)throw Error('Select a statement section with records.');const logo=await loadLogo();if(request!==id||!open())return;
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
 function mileageRate(r,miles){
  if(!r||!valid(r.mile)||!valid(miles))return null;
  if(r.mileageBrackets==null)return r.mile;
  const {firstLimit:a,secondLimit:b,secondRate:y,thirdRate:z}=r.mileageBrackets;
  // Null limits represent the last active tier (unlimited). Legacy finite limits
  // remain valid for historical quote snapshots even if above today's UI caps.
  if(![y,z].every(valid))return null;
  if(a===null)return b===null?r.mile:null;
  if(!valid(a)||a>=10000||y>r.mile)return null;
  if(b===null)return miles<=a?r.mile:y;
  if(!valid(b)||b<=a||b>10000||z>y)return null;
  return miles<=a?r.mile:miles<=b?y:z;
 }
 function distanceCharge(r,miles,rate){
  const b=r.mileageBrackets;
  if(!b?.progressive||b.firstLimit===null)return amount(miles*rate);
  const first=Math.min(miles,b.firstLimit),end=Math.min(miles,b.secondLimit??miles);
  return amount(first*r.mile+(end-first)*b.secondRate+(miles-end)*b.thirdRate+1e-9);
 }
 function calculate(r,miles,minutes,extras=0){
  if(!r||!rateKeys.every(k=>valid(r[k]))||![miles,minutes,extras].every(valid))return null;
  const rate=mileageRate(r,miles);if(rate===null)return null;
  const base=amount(r.base),distance=distanceCharge(r,miles,rate),duration=amount(minutes*r.minute),extra=amount(extras);
  const subtotal=amount(base+distance+duration),minimumAdjustment=amount(Math.max(0,r.minimum-subtotal));
  const total=amount(subtotal+minimumAdjustment+extra);
  return Number.isFinite(total)?{base,distance,duration,extra,minimumAdjustment,total}:null;
 }
 const fareTypes={mileage:'Mileage',hourly:'Hourly',rideshare:'Rideshare app fare'};
 // undefined = invalid entry; null = unlimited (JSON safe).
 function parseMileageLimit(value,cap){
  const text=String(value??'Unlimited').trim();
  if(/^unlimited$/i.test(text))return null;
  if(!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text))return undefined;
  const n=Number(text);return Number.isFinite(n)?(n>cap?null:n):undefined;
 }
 function followingMileageLimit(first,second){
  return first!==null&&second!==null&&second<=first?Math.floor(first)+1:second;
 }
 // Legacy discounts are positive reductions; new adjustments carry their actual sign.
 const adjustmentPercent=q=>q.adjustmentPercent??-(q.discountPercent||0);
 const adjustmentAmount=q=>q.adjustmentAmount??-(q.discountAmount||0);
 const validAdjustment=n=>typeof n==='number'&&Number.isFinite(n)&&n>=-100&&Number.isSafeInteger(Math.round(n*100));
 const signedCents=(gross,percent)=>Math.sign(percent)*Math.round(gross*Math.abs(Math.round(percent*100))/10000);
 const PREVIOUS_ADJUSTMENT_RULE='distance-surge-final-discount',ADJUSTMENT_RULE='mileage-hourly-surge-final-discount';
 const fareSubtotalCents=q=>['base','distance','duration','extra','minimumAdjustment'].reduce((sum,k)=>sum+Math.round(q[k]*100),0)+Math.round((q.travelTimeAdjustment??0)*100);
 function adjustFare(q,percentValue){
  const percent=q.fareType==='rideshare'&&percentValue>0?0:Math.sign(percentValue)*amount(Math.abs(percentValue));
  const subtotal=fareSubtotalCents(q);
  // Surge affects mileage distance or booked hourly time, never the rideshare fare,
  // extras or travel time. Discounts include every charge before payment fees.
  const surgeBase=Math.round((q.fareType==='mileage'?q.distance:q.fareType==='hourly'?q.duration:0)*100);
  const adjustment=signedCents(percent<0?subtotal:surgeBase,percent),totalCents=subtotal+adjustment;
  if(!Number.isSafeInteger(totalCents)||totalCents<0)return null;
  const result={...q,adjustmentRule:ADJUSTMENT_RULE,adjustmentPercent:percent||0,adjustmentAmount:adjustment/100||0,total:totalCents/100};
  delete result.discountPercent;delete result.discountAmount;
  return result;
 }
 function calculateFare(r,type,miles,minutes,extras=0,appFare=0,percentValue=0){
  if(!r||!Object.hasOwn(fareTypes,type)||![miles,minutes,extras].every(valid)||!validAdjustment(percentValue))return null;
  let q;
  if(type==='mileage'){
   if(miles<=0)return null;
   q=calculate({...r,minute:0},miles,0,extras);if(!q)return null;
  }else{
   const blank={base:0,distance:0,duration:0,extra:amount(extras),minimumAdjustment:0};
   if(type==='hourly'){
    if(!valid(r.hourlyRate)||r.hourlyRate<=0||minutes<=0)return null;
    const duration=Math.round(Math.round(minutes*100)*Math.round(r.hourlyRate*100)/6000)/100;
    q={...blank,duration,hourlyRate:r.hourlyRate};
   }else{
    if(!valid(appFare)||appFare<=0)return null;
    q={...blank,base:amount(appFare),appFare:amount(appFare)};
   }
  }
  return adjustFare({...q,fareType:type},percentValue);
 }
 function chargeItems(r){
  return r.extraCharges??(r.quote.extra?[{description:'Previous extra charge',amount:r.quote.extra}]:[]);
 }
 function replaceCharges(r,items){
  if(!editableRide(r)||!r.tripTiming?.startedAt||!Array.isArray(items))return null;
  let cents=0;
  for(const item of items){
   if(typeof item?.description!=='string'||!item.description.trim()||item.description.length>100||!valid(item.amount)||item.amount<=0||amount(item.amount)!==item.amount)return null;
   cents+=Math.round(item.amount*100);
  }
  if(cents>10000000)return null;
  const base=adjustFare({...r.quote,extra:cents/100},adjustmentPercent(r.quote));
  const quote=repriceTimedQuote(base,r.pricingRates,r.miles,r.tripTiming,r.quote);
  return validPayable(quote)?{...r,quote,extraCharges:items.map(x=>({description:x.description.trim(),amount:x.amount}))}:null;
 }
 function fareChargeRows(q,items){
  const rows=q.fareType==='hourly'?[['Hourly rate',money(q.hourlyRate)+'/hr'],['Hourly charge',money(q.duration)]]:q.fareType==='rideshare'?[['Rideshare app fare',money(q.appFare)]]:[['Base fare',money(q.base)],['Distance charge',money(q.distance)],...(q.fareType==='mileage'?[]:[['Time charge',money(q.duration)]])];
  const minimum=q.minimumAdjustment?[['Minimum fare adjustment',money(q.minimumAdjustment)]]:[],extra=items?.length?items.map(x=>['Extra · '+x.description,money(x.amount)]):q.extra?[['Extra charges',money(q.extra)]]:[],travel=q.travelTimeAdjustment>0?[['Travel Time Adjustment',money(q.travelTimeAdjustment)]]:[];
  const percent=adjustmentPercent(q),adjustment=percent?[[ (percent<0?'Discount':'Surge')+' ('+Math.abs(percent)+'%)',(percent<0?'-':'+')+money(Math.abs(adjustmentAmount(q)))]]:[];
  // Keep the old receipt order for historical quotes; the new order reflects
  // the new calculation (discount after extras and additional time).
  if(![ADJUSTMENT_RULE,PREVIOUS_ADJUSTMENT_RULE].includes(q.adjustmentRule))return [...rows,...minimum,...adjustment,...travel,...extra];
  return [...rows,...minimum,...(percent>0?adjustment:[]),...extra,...travel,...(percent<0?adjustment:[])];
 }
 const DEFAULT_TRAVEL_TIME={enabled:true,includedMinutesPerMile:1.3,ratePerMinute:.70};
 const validTravelTime=t=>!!t&&typeof t.enabled==='boolean'&&valid(t.includedMinutesPerMile)&&t.includedMinutesPerMile<=1000&&valid(t.ratePerMinute)&&t.ratePerMinute<=1000;
 const validTripTimestamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t));
 function travelTimeDetails(rates,miles,timing){
  const t=rates?.travelTime;
  if(!validTravelTime(t)||!t.enabled||!valid(miles)||!validTripTimestamp(timing?.startedAt)||!validTripTimestamp(timing?.endedAt))return null;
  const elapsed=(Date.parse(timing.endedAt)-Date.parse(timing.startedAt))/60000;
  if(elapsed<0||elapsed>100000)return null;
  const included=miles*t.includedMinutesPerMile,excess=Math.max(0,elapsed-included);
  return {elapsed,included,excess,charge:Math.round(excess*t.ratePerMinute*100+1e-8)/100};
 }
 const minutesText=n=>Number(n.toFixed(2))+' min';
 // Saved ISO timestamps represent actual instants. Show the receipt device's
 // local date, time, and timezone (including cross-midnight trips).
 const receiptTripTime=iso=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(iso));
 const tripTimeRows=r=>{
  const timing=r.tripTiming,rows=[];
  if(validTripTimestamp(timing?.startedAt))rows.push(['Trip start',receiptTripTime(timing.startedAt)]);
  if(validTripTimestamp(timing?.endedAt))rows.push(['Trip end',receiptTripTime(timing.endedAt)]);
  if(r.quote.fareType==='hourly')return rows;
  if(fixedTrip(r)){
   if(timing?.endedAt)rows.push(['Trip duration',minutesText((Date.parse(timing.endedAt)-Date.parse(timing.startedAt))/60000)]);
   return rows;
  }
  const d=travelTimeDetails(r.pricingRates,r.miles,timing);
  if(d)rows.push(['Actual travel time',minutesText(d.elapsed)],['Included travel time',minutesText(d.included)],['Additional travel time',minutesText(d.excess)]);
  return rows;
 };
 const DEFAULT_CARD_RATE=3.5;
 const methodNames={cash:'Cash',credit:'Credit card',custom:'Other'};
 const methodName=q=>q?.method==='custom'?(q.splitCash?'Cash + ':'')+q.customMethod:q?.methodLabel||methodNames[q?.method]||'Not specified';
 function applyPayment(q,method,customMethod='',cardRate=DEFAULT_CARD_RATE,customFeeType='fixed',customFeeValue=0,methodLabel='',splitCash=0){
  if(!q||!Object.hasOwn(methodNames,method)||!['base','distance','duration','extra','minimumAdjustment'].every(k=>valid(q[k])))return null;
  customMethod=String(customMethod).trim();
  if(method==='custom'&&(!customMethod||customMethod.length>60))return null;
  if(method==='credit'&&(!valid(cardRate)||cardRate>10))return null;
  if(q.travelTimeAdjustment!=null&&!valid(q.travelTimeAdjustment))return null;
  const subtotalCents=fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
  if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0)return null;
  if(method==='custom'&&(!['fixed','percent'].includes(customFeeType)||!valid(customFeeValue)||customFeeValue>(customFeeType==='percent'?100:100000)))return null;
  const type=method==='custom'?customFeeType:'fixed',value=method==='custom'?amount(customFeeValue):0;
  const cash=Math.round(splitCash*100);
  if(splitCash!==0&&(!valid(splitCash)||cash/100!==splitCash||cash<=0||cash>=subtotalCents||type!=='percent'))return null;
  const customFee=method==='custom'?(type==='percent'?Math.round((subtotalCents-cash)*Math.round(value*100)/10000):Math.round(value*100)):0;
  const rate=method==='credit'?amount(cardRate):0;
  const fee=method==='credit'?Math.round(subtotalCents*Math.round(rate*100)/10000):0;
  // Round the final cash subtotal once, in cents. A half dollar rounds up.
  const remainder=subtotalCents%100;
  const rounding=method==='cash'?(remainder>=50?100-remainder:-remainder):0;
  const result={...q,method,methodLabel,customMethod:method==='custom'?customMethod:'',processingRate:rate,processingFee:fee/100,cashRounding:rounding/100||0,cashRoundingRule:method==='cash'?'nearest':null,customFeeType:type,customFeeValue:value,customFee:customFee/100,total:(subtotalCents+fee+rounding+customFee)/100};
  delete result.waivedCardRate;
  if(cash)result.splitCash=splitCash;else delete result.splitCash;
  return result;
 }
 function hasCardFee(q){
  return q?.method==='credit'?q.processingFee>0:q?.method==='custom'&&q.customFee>0&&/\bcard\b/i.test(q.customMethod);
 }
 function waiveCardFee(q){
  if(!hasCardFee(q))return q;
  const paid=applyPayment(q,q.method,q.customMethod,0,q.customFeeType||'fixed',0,q.methodLabel,q.splitCash);
  if(paid)paid.waivedCardRate=q.method==='credit'?q.processingRate:q.customFeeType==='percent'?q.customFeeValue:0;
  return paid;
 }
 // Zero-rate cards without an explicit waiver are ordinary fee-free payments.
 function waiverRows(q){
  const rate=q.waivedCardRate;
  if(!valid(rate)||feeCents(q)||!['credit','custom'].includes(q.method))return [];
  return [['Credit card fee'+(rate?' ('+rate+'%)':'')+' · Waived',money(0)]];
 }
 function feeChoice(q,box,key){
  const available=hasCardFee(q);
  if(!available||box.dataset.method!==key)box.checked=false;
  box.dataset.method=key;
  box.parentElement.hidden=!available;
  return box.checked?waiveCardFee(q):q;
 }
 function validPayable(q){
  return !!q&&(q.total>0||q.total===0&&q.method==='cash'&&q.cashRoundingRule==='nearest'&&q.cashRounding<0);
 }
 function adjustmentRows(q){
  if(q.splitCash){
   if(!q.customFee)return [['Cash paid',money(q.splitCash)],['Card total',money(amount(q.total-q.splitCash))]];
   const balance=tripCents(q)-Math.round(q.splitCash*100);
   return [['Cash paid',money(q.splitCash)],['Card before fee',money(balance/100)],['Card fee ('+q.customFeeValue+'%)',money(q.customFee)],['Card total',money((balance+Math.round(q.customFee*100))/100)]];
  }
  if(q.method==='credit'&&q.processingFee)return [['Transaction Processing Fee ('+q.processingRate+'%)',money(q.processingFee)]];
  if(q.method==='cash'&&q.cashRounding!==0)return [['Cash rounding',money(q.cashRounding)]];
  if(q.method==='custom'&&(q.customFee||0)>0)return [['Transaction Processing Fee'+(q.customFeeType==='percent'?' ('+q.customFeeValue+'%)':''),money(q.customFee)]];
  return [];
 }
 function receiptMethod(r){return methodName(r.quote)}
 function documentTitle(){return 'Receipt'}
 const normalizedCustomer=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 function customerKey(r){
  const name=normalizedCustomer(r.customer);
  return name?JSON.stringify([name,normalizedCustomer(r.email),String(r.phone||'').replace(/\D/g,'')]):'';
 }
 function groupEligible(r){
  return !!customerKey(r)&&receiptReady(r)&&!!r.dropoff?.trim()&&!!(r.tripTiming?.endedAt||r.completedAt||r.paidOn||(!r.requiresTripCompletion&&!timingAvailable(r)));
 }
 // Saved fare components include extras and adjustments but exclude payment fees and rounding.
 const tripCents=q=>fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
 const tripOrder=(a,b)=>a.date.localeCompare(b.date)||String(a.tripTiming?.startedAt||'').localeCompare(b.tripTiming?.startedAt||'');
 // A saved individual method owns its final amount, including historical fees and rounding.
 const settled=t=>!!(t.quote.method||t.paidOn||t.cardPayment);
 const lineCents=t=>settled(t)?Math.round(t.quote.total*100):tripCents(t.quote);
 function deferredQuote(base){
  if(!base)return null;
  const q={...base,total:tripCents(base)/100};
  for(const key of ['waivedCardRate','method','customMethod','processingRate','processingFee','cashRounding','cashRoundingRule','customFeeType','customFeeValue','customFee','splitCash'])delete q[key];
  return {...q,methodLabel:'Pay later'};
 }
 const feeCents=q=>Math.round(100*(q.method==='credit'?q.processingFee||0:q.method==='custom'?q.customFee||0:0));
 // Total the actual saved adjustments in cents. Reapplying a rate to a group can change the fee.
 function paymentAdjustments(quotes){
  const fees=new Map();
  let rounding=0,cashBase=0,rounded=false;
  for(const q of quotes){
   if(q.method==='cash')cashBase+=tripCents(q);
   if(q.method==='cash'&&q.cashRounding){
    rounding+=Math.round(q.cashRounding*100);rounded=true;
   }
   const fee=feeCents(q);
   if(!fee)continue;
   const card=q.method==='credit'||/\bcard\b/i.test(q.customMethod||'');
   const rate=q.method==='credit'?q.processingRate:q.customFeeType==='percent'?q.customFeeValue:0;
   const label=card?'Credit card fee':'Processing fee',key=label+rate;
   const entry=fees.get(key)||{label,rate,cents:0,base:0,count:0};
   entry.count++;entry.cents+=fee;
   entry.base+=tripCents(q)-Math.round((q.splitCash||0)*100);
   fees.set(key,entry);
  }
  const rows=[];
  rows.push(...quotes.flatMap(waiverRows));
  if(rounded)rows.push(['Cash rounding ('+money(cashBase/100)+' to '+money((cashBase+rounding)/100)+')',(rounding>0?'+':'')+money(rounding/100)]);
  for(const {label,rate,cents,base,count} of fees.values()){
   const basis=rate?rate+'%'+(count>1?' per payment, '+count+' payments':' on '+money(base/100)):'fixed';
   rows.push([label+' ('+basis+')',money(cents/100)]);
  }
  return rows;
 }
 function combinedFare(records){
  if(records.length<2||new Set(records.map(r=>r.id)).size!==records.length)return null;
  const first=records[0];
  if(!records.every(r=>groupEligible(r)&&customerKey(r)===customerKey(first)))return null;
  let paid=0,due=0,subtotal=0;
  for(const t of records){
   const cents=lineCents(t);subtotal+=tripCents(t.quote);
   if(!Number.isSafeInteger(cents)||cents<0)return null;
   if(settled(t))paid+=cents;else due+=cents;
  }
  if(!Number.isSafeInteger(paid+due))return null;
  return {base:due/100,distance:0,duration:0,extra:0,minimumAdjustment:0,paidCents:paid,subtotalCents:subtotal,savedAdjustments:paymentAdjustments(records.filter(settled).map(t=>t.quote))};
 }
 function paymentSummary(fare,payment){
  const paid=fare.paidCents,due=Math.round(fare.base*100);
  const rows=[['Trip subtotal before fees and rounding',money(fare.subtotalCents/100)],
   ...fare.savedAdjustments,['Paid on individual trips',money(paid/100)]];
  if(due)rows.push(['Unpaid before fees or rounding',money(fare.base)]);
  if(due&&!payment)return rows;
  const balance=due?Math.round(payment.total*100):0;
  if(due){
   rows.push(['Payment for balance',methodName(payment)]);
   if(payment.splitCash)rows.push(...adjustmentRows(payment));
   else for(const [label,value] of paymentAdjustments([payment]))rows.push([label+' on balance',value]);
  }
  rows.push(['Grand total',money((paid+balance)/100)],['Balance due',money((balance-Math.round((payment?.splitCash||0)*100))/100)]);
  return rows;
 }
 function pricingSnapshot(r){
  if(!r||!rateKeys.every(k=>valid(r[k]))||mileageRate(r,1)===null)return null;
  return {...Object.fromEntries(rateKeys.map(k=>[k,r[k]])),...(r.mileageBrackets?{mileageBrackets:{...r.mileageBrackets}}:{}),...(valid(r.hourlyRate)?{hourlyRate:r.hourlyRate}:{}),...(validTravelTime(r.travelTime)?{travelTime:{...r.travelTime}}:{})};
 }
 function editableRide(r){return !!r&&!r.settledAt&&!r.paidOn&&!r.cardPayment&&!r.completedAt&&!r.authorizations?.length}
 function fixedTrip(r){
  return r.dropoffAtEnd===true&&(r.quote.fareType==='rideshare'||r.quote.fareType==='mileage'&&!r.pricingRates?.travelTime?.enabled);
 }
 function needsDropoff(r){return r.dropoffAtEnd===true&&!r.dropoff.trim()}
 function timingAvailable(r){return editableRide(r)&&(fixedTrip(r)||r.quote.fareType==='hourly'||r.quote.fareType==='mileage'&&validTravelTime(r.pricingRates?.travelTime)&&r.pricingRates.travelTime.enabled)}
 function receiptReady(r){return !needsDropoff(r)&&(!r.dropoffAtEnd||!!r.tripTiming?.endedAt)&&!tripInProgress(r)&&!(r.requiresTripCompletion&&r.quote.fareType==='hourly'&&!r.tripTiming?.endedAt)}
 function tripInProgress(r){return !!r.tripTiming?.startedAt&&!r.tripTiming?.endedAt}
 function repriceTimedQuote(base,rates,miles,timing,payment){
  if(!base)return null;
  let q={...base};delete q.travelTimeAdjustment;
  if(timing?.endedAt&&q.fareType==='mileage'&&rates.travelTime?.enabled){
   const d=travelTimeDetails(rates,miles,timing);if(!d)return null;
   q.travelTimeAdjustment=d.charge;
  }
  // Completing or correcting a trip recalculates the discount on actual time.
  // Starting an old saved quote leaves its recorded amount as agreed.
  if(q.adjustmentRule===ADJUSTMENT_RULE||timing?.endedAt){q=adjustFare(q,adjustmentPercent(q));if(!q)return null;}
  if(payment.method){
   const result=applyPayment(q,payment.method,payment.customMethod,payment.processingRate,payment.customFeeType??'fixed',payment.customFeeValue??0,payment.methodLabel||'',payment.splitCash??0);
   if(result&&valid(payment.waivedCardRate))result.waivedCardRate=payment.waivedCardRate;
   return result;
  }
  const subtotal=fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
  return payment.methodLabel==='Pay later'?deferredQuote(q):{...q,total:subtotal/100};
 }
 const localDateTime=iso=>{
  if(!iso)return '';const d=new Date(iso),local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,19);
 };
 function updateTripTiming(r,startedAt,endedAt=null){
  if(!timingAvailable(r)||!validTripTimestamp(startedAt)||endedAt!==null&&!validTripTimestamp(endedAt)||r.tripTiming?.endedAt&&endedAt===null)return null;
  const timing={startedAt,...(endedAt!==null?{endedAt}:{})};
  if(r.dropoffAtEnd)r={...r,date:localDateTime(startedAt).slice(0,10)};
  if(fixedTrip(r)){
   if(endedAt&&Date.parse(endedAt)<Date.parse(startedAt))return null;
   return {...r,tripTiming:timing};
  }
  if(r.quote.fareType==='hourly'){
   const next={...r,...(!r.tripTiming?{hourlyEstimate:{minutes:r.minutes,total:r.quote.total}}:{}),tripTiming:timing,date:localDateTime(startedAt).slice(0,10)};
   if(!endedAt)return next;
   const minutes=amount((Date.parse(endedAt)-Date.parse(startedAt))/60000);
   if(minutes<=0||minutes>100000)return null;
   const q=r.quote,base=calculateFare({hourlyRate:q.hourlyRate},'hourly',0,minutes,q.extra,0,adjustmentPercent(q));
   const quote=repriceTimedQuote(base,r.pricingRates,0,timing,q);
   return validPayable(quote)?{...next,minutes,quote}:null;
  }
  const quote=repriceTimedQuote(r.quote,r.pricingRates,r.miles,timing,r.quote);
  return validPayable(quote)?{...r,tripTiming:timing,quote}:null;
 }
 function setDropoff(r,value){
  if(!editableRide(r)||!needsDropoff(r)||!r.tripTiming?.endedAt||typeof value!=='string'||!value.trim()||value.length>200)return null;
  return {...r,dropoff:value.trim()};
 }
 function reviseRide(r,changes,currentRates){
  if(!editableRide(r))return null;
  const {pickup,dropoff,miles,minutes,extras}=changes,type=r.quote.fareType||'mileage';
  if(r.extraCharges&&extras!==r.quote.extra)return null;
  if(typeof pickup!=='string'||typeof dropoff!=='string'||!pickup.trim()||(needsDropoff(r)?dropoff!=='':!dropoff.trim())||pickup.length>200||dropoff.length>200||![miles,minutes,extras].every(valid)||miles>10000||minutes>100000||extras>100000)return null;
  if(!r.pricingRates&&miles===r.miles&&minutes===r.minutes&&extras===r.quote.extra&&(changes.adjustmentPercent??0)===0&&!r.quote.fareType)return {...r,pickup:pickup.trim(),dropoff:dropoff.trim()};
  const pricingRates=pricingSnapshot(r.pricingRates||currentRates);
  if(!pricingRates)return null;
  const q=r.quote,base=calculateFare(pricingRates,type,miles,minutes,extras,changes.appFare??q.appFare,changes.adjustmentPercent??adjustmentPercent(q));
  const quote=repriceTimedQuote(base,pricingRates,miles,r.tripTiming,q);
  if(!validPayable(quote))return null;
  return {...r,pickup:pickup.trim(),dropoff:dropoff.trim(),miles,minutes,pricingRates,quote};
 }
 const fareOnlyCents=q=>tripCents(q)-Math.round(q.extra*100);
 function rideType(t){
  return fareTypes[t.quote.fareType]||(t.quote.duration?'Mileage and time':'Mileage');
 }
 // Use only saved rates that reproduce the recorded amount. Older receipts can lack a rate snapshot.
 function fareCalculation(t){
  const q=t.quote,r=t.pricingRates,parts=[];
  const product=(n,unit,rate,per)=>n+' '+unit+' × '+money(rate)+'/'+per;
  if(q.fareType==='rideshare')parts.push(money(q.base));
  else if(q.fareType==='hourly'){
   parts.push(valid(q.hourlyRate)?t.minutes+' min ÷ 60 × '+money(q.hourlyRate)+'/hr':money(q.duration)+' time charge');
  }else{
   if(q.base)parts.push(money(q.base)+' base');
   const rate=mileageRate(r,t.miles),b=r?.mileageBrackets;
   if(rate===null||distanceCharge(r,t.miles,rate)!==q.distance)parts.push(money(q.distance)+' for '+t.miles+' mi');
   else if(b?.progressive&&b.firstLimit!==null){
    const first=Math.min(t.miles,b.firstLimit),end=Math.min(t.miles,b.secondLimit??t.miles);
    for(const [miles,price] of [[first,r.mile],[end-first,b.secondRate],[t.miles-end,b.thirdRate]]){
     if(miles>0)parts.push(product(Number(miles.toFixed(6)),'mi',price,'mi'));
    }
   }else parts.push(product(t.miles,'mi',rate,'mi'));
   if(q.duration)parts.push(valid(r?.minute)&&amount(t.minutes*r.minute)===q.duration?product(t.minutes,'min',r.minute,'min'):money(q.duration)+' time charge');
  }
  if(q.minimumAdjustment)parts.push(money(q.minimumAdjustment)+' minimum fare adjustment');
  const adjustment=adjustmentAmount(q),percent=Math.abs(adjustmentPercent(q));
  if(adjustment>0)parts.push(money(adjustment)+' surge ('+percent+'%)');
  if(q.travelTimeAdjustment){
   const time=travelTimeDetails(r,t.miles,t.tripTiming);
   parts.push(time?.charge===q.travelTimeAdjustment?product(Number(time.excess.toFixed(4)),'extra min',r.travelTime.ratePerMinute,'min'):money(q.travelTimeAdjustment)+' extra time');
  }
  const discount=adjustment<0?' - '+money(-adjustment)+' discount ('+percent+'%)':'';
  const result=money(fareOnlyCents(q)/100),expression=parts.join(' + ')+discount;
  return expression===result?result:expression+' = '+result;
 }
 function tripRows(r){
  const q=r.quote;
  return [
   ['Reference',r.id],['Ride date',r.date],...(r.customer?[['Customer',r.customer]]:[]),
   ['Ride type',rideType(r)],['Pickup',r.pickup],['Drop-off',r.dropoff],
   ...(q.fareType==='rideshare'?[]:q.fareType==='hourly'?[[r.tripTiming?.endedAt?'Trip duration':'Booked time',r.minutes+' minutes']]:[['Distance',r.miles+' miles'],...(q.fareType==='mileage'?[]:[['Travel time',r.minutes+' minutes']])]),
   ...tripTimeRows(r),['Fare calculation',fareCalculation(r)],...fareChargeRows(q,r.extraCharges)
  ];
 }
 function documentRows(r){
  const q=r.quote;
  return [...tripRows(r),
   ['Payment method',receiptMethod(r)],...adjustmentRows(q),...waiverRows(q),...paymentLog(r),['Total fare',money(q.total)]
  ];
 }
 function receiptIdentity(r){
  if(r.identityMode==='driver')return ['Driver: '+r.driver];
  if(r.identityMode==='company')return [r.business,'Driver: '+r.driver];
  return [r.business||'Private transportation'];
 }
 function message(r){return [...receiptIdentity(r),documentTitle(r),...documentRows(r).map(([k,v])=>k+': '+v)].join('\n')}
 function paymentLog(r){
  if(!r.settlement)return r.paidOn?[['Payment date',r.paidOn]]:[];
  const {at,parts}=r.settlement,stamp=receiptTripTime(at);
  const rows=r.trips?paymentAdjustments(parts):[];
  for(const q of parts){
   if(q.splitCash)rows.push(['Cash · '+stamp,money(q.splitCash)]);
   rows.push([(q.splitCash?q.customMethod:methodName(q))+' · '+stamp,money(amount(q.total-(q.splitCash||0)))]);
  }
  return [...rows,['Paid in full',money(paymentTotal(parts))],['Balance due',money(0)]];
 }
 function receiptFinePrint(r){
  const trips=r.trips||[r],payments=r.settlement?.parts.slice()||trips.map(t=>t.quote),clauses=[];
  if(!r.settlement&&r.trips&&r.quote.method)payments.push(r.quote);
  const minimums=new Set(),timeRules=new Set();
  for(const t of trips){
   const q=t.quote,pricing=t.pricingRates;
   if(q.fareType&&q.fareType!=='mileage')continue;
   const minimum=pricing?.minimum??(q.minimumAdjustment>0?amount(q.base+q.distance+q.duration+q.minimumAdjustment):0);
   if(minimum>0)minimums.add(money(minimum));
   const time=pricing?.travelTime;
   if(q.fareType!=='mileage'||!validTravelTime(time)||!time.enabled||!time.ratePerMinute)continue;
   const n=time.includedMinutesPerMile;
   const included=n?'Each mile includes '+n+(n===1?' minute':' minutes')+' of travel time. Additional time':'Travel time';
   timeRules.add(included+' is charged at '+money(time.ratePerMinute)+' per minute.');
  }
  if(minimums.size===1)clauses.push('The minimum fare is '+[...minimums][0]+' before extras and discounts.');
  else if(minimums.size)clauses.push('Mileage minimums before extras and discounts vary ('+[...minimums].join(', ')+').');
  if(timeRules.size>1)clauses.push('Different travel time rates apply.');
  for(const rule of timeRules)clauses.push(rule);
  if(trips.some(t=>adjustmentAmount(t.quote)<0))clauses.push('Fare includes applicable discounts.');
  if(payments.some(q=>q.method==='cash'&&q.cashRoundingRule==='nearest'))clauses.push('Cash payments are rounded to the nearest dollar.');
  const rates=new Set();
  for(const q of payments){
   if(q.method==='credit'&&q.processingFee>0)rates.add(q.processingRate);
   if(q.method==='custom'&&q.customFeeType==='percent'&&q.customFee>0&&/\bcard\b/i.test(q.customMethod))rates.add(q.customFeeValue);
  }
  if(rates.size===1)clauses.push('Credit card payments are subject to a '+[...rates][0]+'% processing fee, applied only to the amount paid by card.');
  else if(rates.size)clauses.push('Credit card processing fees ('+[...rates].map(n=>n+'%').join(', ')+') apply only to the amounts paid by card.');
  return clauses;
 }
 function receiptLayout(r){
  const ink='#172b38',muted='#526775',teal='#155c63',edge='#dbe4e7',pale='#eef4f4';
  const body=9,leading=11,left=40,right=572,bottom=751;
  const fit=window.financeStatements.wrap,measure=window.financeStatements.textWidth;
  const lines=(v,w=530,bold=false,size=body)=>fit(String(v??''),w,size,bold);
  const issued=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(r.settlement?new Date(r.settlement.at):new Date());
  const identity=receiptIdentity(r),trips=r.trips||[r],fare=r.trips?combinedFare(trips):null;
  const payment=!r.settlement&&fare?.base?r.quote:null;
  const footer=receiptFinePrint(r);
  if(!r.settlement&&!r.paidOn&&!r.trips&&!r.quote.splitCash)footer.push('Payment collection is not recorded in this receipt.');
  const noteSize=8,noteStep=10,noteInset=12,noteHeader=21;
  const footerLines=footer.flatMap(s=>lines(s,532-2*noteInset,false,noteSize));
  const footerHeight=footerLines.length?noteHeader+Math.min(footerLines.length,16)*noteStep:0;
  const totals=new Map();
  function addPayment(q){
   const cash=Math.round((q.splitCash||0)*100);
   const add=(label,cents)=>totals.set(label,(totals.get(label)||0)+cents);
   if(cash)add('Cash',cash);
   add(cash?q.customMethod:q.method?methodName(q):'Unpaid',Math.round(q.total*100)-cash);
  }
  if(r.settlement)r.settlement.parts.forEach(addPayment);
  else for(const t of trips)if(!r.trips||settled(t))addPayment(t.quote);
  if(payment)addPayment(payment);
  const total=money([...totals.values()].reduce((sum,c)=>sum+c,0)/100);
  const breakdown=lines([...totals].map(([name,c])=>name+' '+money(c/100)).join(' + '),260,false,10);
  const balanceRows=r.settlement||r.paidOn?paymentLog(r):payment?paymentSummary(fare,payment).slice(2+fare.savedAdjustments.length).filter(([k])=>k!=='Grand total'):[];
  if(!r.trips)balanceRows.unshift(...waiverRows(r.quote));
  const methodLines=r.trips?lines('Payment method: '+[...totals.keys()].join(' + '),520,true):[];
  // Each trip has independent left and right columns. Measure before breaking pages.
  const blocks=trips.map((t,i)=>{
   const q=t.quote,info=[['Pickup',t.pickup],['Drop-off',t.dropoff]];
   if(!['hourly','rideshare'].includes(q.fareType))info.push(['Distance',t.miles+' miles']);
   const times=tripTimeRows(t);
   for(const entry of times)if(!['Actual travel time','Included travel time','Additional travel time'].includes(entry[0]))info.push(entry);
   const travel=travelTimeDetails(t.pricingRates,t.miles,t.tripTiming);
   if(q.fareType==='hourly')info.push([t.tripTiming?.endedAt?'Duration':'Booked time',t.minutes+' minutes']);
   else if(q.fareType==='mileage'&&travel)info.push(['Travel time',minutesText(travel.elapsed)+' ('+Number(travel.included.toFixed(2))+' incl. + '+Number(travel.excess.toFixed(2))+' extra)']);
   else if(!q.fareType&&t.minutes)info.push(['Travel time',t.minutes+' minutes']);
   if(receiptIdentity(t).join()!==identity.join())info.push(['Provider',receiptIdentity(t).join(' / ')]);
   const charges=fareChargeRows(q,t.extraCharges);
   if(q.fareType==='hourly')charges.splice(0,2,['Hourly charge ('+money(q.hourlyRate)+'/hr)',money(q.duration)]);
   charges.push(...adjustmentRows(q));
   const fields=[['Ref: ',t.id],['Date: ',t.date],['Type: ',q.fareType==='rideshare'?'Rideshare':rideType(t)]];
   if(!r.trips)fields.push(['Payment: ',receiptMethod(t)]);
   const number='TRIP '+(i+1);
   const header=fields.map(([label,value])=>({label,value,w:measure(label,body)+measure(value,body,true)}));
   const used=header.reduce((s,f)=>s+f.w,measure(number,body,true));
   const fallback=used>472?lines(number+'   ·   '+fields.map(f=>f.join('')).join('   ·   '),518,true):null;
   // Leave the extra field on the left so the total can fill the last right slot.
   const fieldsByColumn=[...info,...charges],mid=Math.ceil(fieldsByColumn.length/2);
   function cell(index){
    const [k,v]=fieldsByColumn[index],detail=index<info.length;
    const keys=lines(k,detail?78:184,detail),values=lines(v,detail?166:64);
    return {keys,values,detail,h:Math.max(keys.length,values.length)*leading};
   }
   const rows=fieldsByColumn.slice(0,mid).map((_,i)=>{
    const l=cell(i),r=mid+i<fieldsByColumn.length?cell(mid+i):null;
    return {l,r,h:Math.max(l.h,r?.h||0)};
   });
   return {number,header,used,fallback,rows,
    formula:lines('Fare calculation: '+fareCalculation(t)),amount:money(t.quote.total)};
  });
  function render(pad){
   const pages=[];
   let ops,y;
   const text=(s,x,top,size=body,bold=false,color=ink,align='left')=>ops.push({type:'text',s:String(s),x,top,size,bold,color,align});
   const rect=(x,top,w,h,fill)=>ops.push({type:'rect',x,top,w,h,fill});
   const line=(top,x=left,x2=right)=>ops.push({type:'line',x,x2,top,color:edge});
   function newPage(){
    ops=[];pages.push(ops);rect(0,0,612,6,teal);y=pad===1?14:22;
    if(pages.length===1)for(const id of identity)for(const s of lines(id,530,true,12)){text(s,left,y,12,true,teal);y+=15}
    y+=4;text(documentTitle(r),left,y,18,true);text('Issued: '+issued,right,y+7,body,true,teal,'right');y+=24;
    text('Receipt No. '+r.id,left,y,body,false,muted);
    const customer=(r.customer?'Customer: '+r.customer+'   ·   ':'')+'Trips: '+trips.length;
    for(const s of lines(customer,320)){text(s,right,y,body,false,muted,'right');y+=leading}
    y+=5;line(y);y+=6;
   }
   function banner(b){
    const h=leading*(b.fallback?.length||1)+pad+3;
    rect(left,y,532,h,pale);
    const top=y+(pad+3)/2;
    if(b.fallback)b.fallback.forEach((s,k)=>text(s,46,top+k*leading,body,true,teal));
    else{
     text(b.number,46,top,body,true,teal);
     const gap=(520-b.used)/b.header.length;
     let x=46+measure(b.number,body,true);
     for(const f of b.header){
      text('·',x+gap/2-1,top,body,true,teal);
      x+=gap;text(f.label,x,top,body,false,muted);
      text(f.value,x+measure(f.label,body),top,body,true,teal);x+=f.w;
     }
    }
    y+=h+2;
   }
   function draw(row,x,end,h){
    const {keys,values,detail}=row;
    keys.forEach((s,k)=>text(s,x,y+pad/2+k*leading,body,detail,detail?muted:ink));
    values.forEach((s,k)=>text(s,detail?x+82:end,y+pad/2+k*leading,body,false,ink,detail?'left':'right'));
    line(y+h,x,end);
   }
   const barHeight=Math.max(34,breakdown.length*13+12);
   const closing=barHeight+8+(methodLines.length+balanceRows.length)*(leading+pad)+footerHeight;
   newPage();
   for(const b of blocks){
    const head=leading*(b.fallback?.length||1)+pad+5;
    const rows=b.rows.slice();
    if(rows.at(-1).r)rows.push({h:0});
    const height=row=>Math.max(row.h+pad,row.r?0:19);
    const tail=b.formula.length*leading+pad+6;
    const h=head+rows.reduce((sum,row)=>sum+height(row),0)+tail;
    const reserve=b===blocks.at(-1)?closing:0;
    if(y>130&&y+h+reserve>bottom&&h+reserve<=bottom-90)newPage();
    if(y+head+height(rows[0])>bottom)newPage();
    banner(b);
    for(const row of rows){
     const size=height(row);
     if(y+size+(row.r?0:tail)>bottom){newPage();banner(b)}
     if(row.l)draw(row.l,left,304,size);
     if(row.r)draw(row.r,320,right,size);
     else{
      text(b.number+' TOTAL',320,y+3,10,true,teal);
      text(b.amount,right,y+2,11,true,teal,'right');
     }
     y+=size;
    }
    y+=2;
    for(const s of b.formula){text(s,left,y,body,false,muted);y+=leading}
    y+=pad;line(y);y+=4;
   }
   if(methodLines.length&&y+(methodLines.length+1)*(leading+pad)>bottom)newPage();
   for(const lineText of methodLines){
    if(y+leading+pad>bottom)newPage();
    text(lineText,44,y,body,true,teal);y+=leading+pad;
   }
   for(const [label,value] of balanceRows){
    if(y+leading+pad>bottom)newPage();
    for(const [i,lineText] of lines(label,510-measure(value,body,true),true).entries()){
     if(y+leading+pad>bottom)newPage();
     if(lineText.startsWith('Credit card fee')&&lineText.endsWith(' · Waived')){
      const prefix=lineText.slice(0,-6);
      text(prefix,44,y,body,true,muted);
      text('Waived',44+measure(prefix,body,true),y,body,true,'#167448');
     }else text(lineText,44,y,body,true,muted);
     if(!i)text(value,568,y,body,true,teal,'right');
     y+=leading+pad;
    }
   }
   if(y+barHeight+footerHeight>bottom)newPage();
   rect(left,y,532,barHeight,pale);
   text('TOTAL FARE',52,y+barHeight/2-7,13,true,teal);
   breakdown.forEach((s,k)=>text(s,160,y+(barHeight-breakdown.length*13)/2+k*13,10,false,muted));
   text(total,560,y+barHeight/2-10,measure(total,19,true)>125?14:19,true,teal,'right');y+=barHeight;
   let offset=0;
   while(offset<footerLines.length){
    const room=Math.floor((bottom-y-noteHeader)/noteStep);
    if(room<1){newPage();continue}
    const count=Math.min(room,footerLines.length-offset);
    const x=left+noteInset,title='Fare notes';
    text(title,x,y+8,noteSize,true,teal);
    line(y+12,x+measure(title,noteSize,true)+6,right-noteInset);
    y+=noteHeader;
    for(let k=0;k<count;k++){
     text(footerLines[offset++],x,y,noteSize,false,muted);
     y+=noteStep;
    }
    if(offset<footerLines.length)newPage();
   }
   for(let i=0;i<pages.length;i++){
    ops=pages[i];line(755);
    text('Page '+(i+1)+' / '+pages.length,right,761,body,false,muted,'right');
   }
   return pages;
  }
  const normal=render(4);
  if(normal.length===1)return normal;
  const tight=render(1);
  return tight.length<normal.length?tight:normal;
 }
 function pdf(r,pages=receiptLayout(r)){return window.financeStatements.buildPdf(pages)}
 function estimateMinutes(value){
  const match=/^([0-9]{1,4}):([0-5][0-9])$/.exec(String(value).trim());
  if(!match)return null;
  const minutes=Number(match[1])*60+Number(match[2]);
  return minutes>0&&minutes<=100000?minutes:null;
 }
 function estimateText(minutes){
  const n=Math.round(minutes);
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 }
 const defaultHourlyRate=120;
 // Only resolve new quote settings here. Saved rides use their own pricing snapshots.
 function targetRates(){
  // At 5 mi/15 min, 20 mi/45 min and 40 mi/75 min, subtract the $2 base and
  // time surcharge from $2/min. Cumulative mileage charges are $22.05, $74.70 and $131.90.
  return {base:2,minute:0,minimum:14,mile:4.41,hourlyRate:defaultHourlyRate,
   mileageBrackets:{progressive:true,firstLimit:5,secondLimit:20,secondRate:3.51,thirdRate:2.86},
   travelTime:{...DEFAULT_TRAVEL_TIME}};
 }
 function quoteRates(saved){
  const b=saved?.mileageBrackets;
  const previous=!saved?.pricingRevision&&saved?.base===15&&saved.minimum===35&&saved.mile===4&&
   b?.firstLimit===5&&b.secondLimit===20&&b.secondRate===3&&b.thirdRate===2;
  if(b?.progressive&&!previous){
   // Upgrade the earlier presets without overwriting custom tiers or saved trip snapshots.
   const time=saved.travelTime??DEFAULT_TRAVEL_TIME;
   if((saved.pricingRevision??0)<273&&saved.base===2&&saved.minimum===14&&saved.mile===2.4&&
      b.firstLimit===5&&b.secondLimit===20&&b.secondRate===2.18&&[1.86,2].includes(b.thirdRate)&&
      time.enabled&&time.includedMinutesPerMile===1.3&&time.ratePerMinute===0.70){
    const preset=targetRates();
    saved={...saved,mile:preset.mile,mileageBrackets:preset.mileageBrackets};
   }
   if((saved.pricingRevision??0)<272&&(saved.hourlyRate??0)<defaultHourlyRate)
    return {...saved,hourlyRate:defaultHourlyRate};
   return saved;
  }
  return {business:'',...saved,...targetRates()};
 }
 window.rideQuotes={waiveCardFee,quoteRates,singleRide,reopenRide,deferredQuote,paymentSummary,combinedFare,replaceCharges,setDropoff,estimateMinutes,estimateText,calculate,calculateFare,travelTimeDetails,updateTripTiming,timingAvailable,tripInProgress,receiptReady,mileageRate,parseMileageLimit,followingMileageLimit,applyPayment,methodName,pricingSnapshot,editableRide,reviseRide,receiptLayout,documentTitle,documentRows,message,pdf};
 if(typeof document==='undefined')return;
 const el=id=>document.getElementById(id),panel=el('rides');
 if(!panel)return;
 const rates=el('rideRateForm'), quoteForm=el('rideQuoteForm'), booking=el('rideBooking'), form=el('rideBookingForm'), list=el('rideList');
 const rateDialog=el('rideRateDetails');
 let accepted=null, lastData=null,lastRateKey=null,lastHistoryKey=null;
 const canWrite=()=>typeof databaseReady!=='undefined'&&databaseReady&&!databaseBlocked;
 // Apply the new tariff to future bookings only. Stored quotes keep their own rates.
 const getRates=()=>quoteRates(data.rideRates);
 function methodsFor(r){
  // Existing card presets become regular percentage presets without changing past quotes.
  if(r?.paymentMethods)return r.paymentMethods.map(m=>m.kind==='credit'?{...m,kind:'percent'}:m);
  return [
   {id:'cash',name:'Cash',kind:'cash',fee:0},
   {id:'credit',name:'Credit card',kind:'percent',fee:r?.cardFeeRate??DEFAULT_CARD_RATE}
  ];
 }
 function methodOptions(){
  return [...methodsFor(getRates()).map(m=>[m.id,m.name]),['custom','Other / custom'],['later','Pay later']];
 }
 function splitOptions(){
  return methodsFor(getRates()).filter(m=>m.kind==='percent'||m.kind==='none').map(m=>['split:'+m.id,'Cash + '+m.name+' ('+m.fee+'%)']);
 }
 function syncSplit(id,input,base){
  const split=id.startsWith('split:');
  input.parentElement.hidden=input.disabled=!split;input.required=split;
  input.max=base?Math.max(0,tripCents(base)-1)/100:0;
 }
 function chargeMethod(base,id,name,type,fee,splitCash=0){
  if(id==='later')return deferredQuote(base);
  if(id.startsWith('split:')){
   const m=methodsFor(getRates()).find(x=>x.id===id.slice(6));
   if(!m||!['percent','none'].includes(m.kind)||!(splitCash>0))return null;
   return applyPayment(base,'custom',m.name,0,'percent',m.fee,m.name,splitCash);
  }
  if(id==='custom')return applyPayment(base,'custom',name,0,type,fee);
  const m=methodsFor(getRates()).find(x=>x.id===id);
  if(!m)return null;
  const kind=m.kind==='cash'?'cash':'custom';
  return applyPayment(base,kind,m.name,m.fee,m.kind==='percent'?'percent':'fixed',m.fee,m.name);
 }
 const methodList=el('rideMethods');
 function methodRow(m){
  const row=document.createElement('div');row.className='ride-pay-row';row.dataset.key=m.id;
  row.innerHTML='<label>Method name<input maxlength="60" required placeholder="e.g. Zelle"></label><label>Pricing<select><option value="none">No fee</option><option value="cash">Cash (nearest $1)</option><option value="fixed">Fixed amount ($)</option><option value="percent">Percentage (%)</option></select></label><label><span>Fee</span><input type="number" min="0" step=".01" inputmode="decimal" required></label><button type="button" class="secondary">Delete</button>';
  const [name,kind,fee,remove]=row.querySelectorAll('input,select,button');
  name.value=m.name;kind.value=m.kind;fee.value=m.fee;
  function update(){
   const pct=kind.value==='percent';
   fee.disabled=['cash','none'].includes(kind.value);
   fee.max=pct?100:100000;
   fee.previousElementSibling.textContent=pct?'Fee (%)':'Fee ($)';
   if(fee.disabled)fee.value=0;
  }
  kind.onchange=update;update();
  name.oninput=()=>{for(const field of methodList.querySelectorAll('input:not([type=number])'))field.setCustomValidity('')};
  remove.onclick=()=>{row.remove();name.oninput()};
  methodList.append(row);return name;
 }
 el('rideAddMethod').onclick=()=>methodRow({id:'pm-'+Array.from(crypto.getRandomValues(new Uint32Array(3)),x=>x.toString(36)).join('-'),name:'',kind:'none',fee:0}).focus();
 function readMethods(){
  const result=[],seen=new Set(['other / custom']);
  for(const row of methodList.children){
   const [field,kind,fee]=row.querySelectorAll('input,select');
   const name=field.value.trim(),key=name.toLowerCase();
   if(!name||seen.has(key)){
    field.setCustomValidity('Enter a unique payment method name.');field.reportValidity();return null;
   }
   seen.add(key);
   result.push({id:row.dataset.key,name,kind:kind.value,fee:fee.disabled?0:Number(fee.value)});
  }
  return result;
 }

 function syncCustom(select,wrap,input){const custom=select.value==='custom';wrap.hidden=!custom;input.required=custom;input.disabled=!custom;}
 function syncFeeControls(select,typeWrap,type,feeWrap,fee){
  const custom=select.value==='custom';typeWrap.hidden=feeWrap.hidden=!custom;type.disabled=fee.disabled=!custom;
  fee.max=type.value==='percent'?'100':'100000';
 }
 function syncQuoteMethod(){syncCustom(el('ridePaymentMethod'),el('rideCustomMethodWrap'),el('rideCustomMethod'));syncFeeControls(el('ridePaymentMethod'),el('rideCustomFeeTypeWrap'),el('rideCustomFeeType'),el('rideCustomFeeWrap'),el('rideCustomFee'));}
 function clearBooking(){accepted=null;booking.hidden=true;form.reset()}
 function syncFareMode(){
  const mode=el('rideFareType').value;
  for(const [id,show] of [['rideMiles',mode==='mileage'],['rideMinutes',mode==='hourly'],['rideAppFare',mode==='rideshare']]){
   const f=el(id);f.closest('label').hidden=!show;f.disabled=!show;f.required=show;
  }
  const rideAdjustment=el('rideAdjustmentValue'),discountOnly=mode==='rideshare';
  el('rideAdjustmentLabel').textContent=discountOnly?'Discount (%)':'Surge/Discount (%)';
  el('rideAdjustmentHint').textContent=discountOnly?(Number(rideAdjustment.value)>0?'Positive surge ignored for rideshare':'Use a negative value for discount · no surge'):'− Discount on subtotal · + Surge on distance/hourly charge';
  rideAdjustment.title=discountOnly?'Negative discount only; positive surge is ignored':'Discount applies before payment fees; surge applies to distance or hourly charge only';
 }
 function currentQuote(){
  const type=el('rideFareType').value;
  const fields=['rideMiles','rideMinutes','rideAppFare','rideAdjustmentValue'].map(id=>el(id));
  if(fields.some(f=>!f.disabled&&!f.validity.valid))return null;
  const [miles,minutes,appFare,adjustmentValue]=fields.map(f=>f.disabled?0:f.id==='rideMinutes'?estimateMinutes(f.value):Number(f.value||0));
  const r=getRates(),base=calculateFare(r,type,miles,minutes,0,appFare,adjustmentValue);
  const fee=el('rideCustomFee');
  if(el('ridePaymentMethod').value==='custom'&&!fee.validity.valid)return null;
  const quoted=chargeMethod(base,el('ridePaymentMethod').value,el('rideCustomMethod').value,el('rideCustomFeeType').value,Number(fee.value||0));
  const q=feeChoice(quoted,el('rideWaiveFee'),el('ridePaymentMethod').value);
  return validPayable(q)?{miles,minutes,quote:q,pricingRates:pricingSnapshot({...r,travelTime:r.travelTime??DEFAULT_TRAVEL_TIME}),business:r.business||'',...(r.identityMode?{identityMode:r.identityMode,driver:r.driver}:{})}:null;
 }
 function updateQuote(){
  syncQuoteMethod();syncFareMode();
  const r=getRates(), v=currentQuote();
  if(!v)feeChoice(null,el('rideWaiveFee'),'');
  el('rideAccept').disabled=!v||!canWrite();
  el('rideQuoteResult').querySelector('strong').textContent=v?money(v.quote.total):'—';
  const q=v?.quote;
  el('rideBreakdown').textContent=!r?'Open Rate & receipt settings to calculate a fare.':!q?(el('rideFareType').value==='hourly'&&!r.hourlyRate?'Set your hourly rate in Rate & receipt settings.':el('rideFareType').value==='hourly'&&!estimateMinutes(el('rideMinutes').value)?'Enter hours and minutes, e.g. 01:30 for 1 hour 30 minutes.':'Enter fare details and payment method.'):[
   ...fareChargeRows(q).map(([label,value])=>label+' '+value),...(q.fareType==='mileage'?['Progressive mileage']:[]),...adjustmentRows(q).map(([label,value])=>label+' '+value),...(q.fareType==='mileage'&&(r.travelTime??DEFAULT_TRAVEL_TIME).enabled?['Includes '+minutesText(v.miles*(r.travelTime??DEFAULT_TRAVEL_TIME).includedMinutesPerMile)+' travel time; additional '+money((r.travelTime??DEFAULT_TRAVEL_TIME).ratePerMinute)+'/min']:[])
  ].join(' · ');

 }
 function rideEditor(r){
  const q=r.quote,type=q.fareType||'mileage';
  const numeric=(name,label,value,max)=>'<label>'+label+'<input name="'+name+'" type="number" inputmode="decimal" min="0" max="'+max+'" step=".01" required value="'+esc(value)+'"></label>';
  const fields=type==='hourly'?(r.tripTiming?.endedAt?'':'<label>Estimated time (HH:MM)<input name="minutes" type="text" placeholder="01:30" maxlength="7" pattern="[0-9]{1,4}:[0-5][0-9]" title="Enter hours and minutes, for example 01:30" required value="'+estimateText(r.minutes)+'"></label>'):type==='rideshare'?numeric('appFare','Rideshare app fare ($)',q.appFare,100000):numeric('miles','Total distance (miles)',r.miles,10000);
  return '<form class="ride-method-editor" data-edit-ride-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Customer name<input name="customer" maxlength="100" value="'+esc(r.customer||'')+'"></label><label>Email<input name="email" type="email" maxlength="150" value="'+esc(r.email||'')+'"></label><label>Phone<input name="phone" type="tel" maxlength="40" value="'+esc(r.phone||'')+'"></label><label>Pickup address or business name<input name="pickup" maxlength="200" required value="'+esc(r.pickup)+'"></label>'+(needsDropoff(r)?'':'<label>Drop-off address<input name="dropoff" maxlength="200" required value="'+esc(r.dropoff)+'"></label>')+fields+ '<label>'+(type==='rideshare'?'Discount (%)':'Surge/Discount (%)')+'<input name="adjustmentPercent" type="text" inputmode="text" pattern="[+\\-]?(?:[0-9]+(?:\\.[0-9]{1,2})?|\\.[0-9]{1,2})" title="Negative discount; positive surge applies only to mileage or hourly fares" value="'+esc(type==='rideshare'?Math.min(0,adjustmentPercent(q)):adjustmentPercent(q))+'"></label></div><p data-edit-total class="muted" aria-live="polite"></p><div class="ride-actions"><button type="button" class="secondary" data-edit-cancel>Cancel</button><button class="primary" type="submit">Save changes</button></div></form>';
 }
 function editCandidate(f,r){
  if(!f.checkValidity())return null;
  return reviseRide(r.arrangementId?r:{...r,customer:f.elements.customer.value.trim(),email:f.elements.email.value.trim(),phone:f.elements.phone.value.trim()},{pickup:f.elements.pickup.value,dropoff:f.elements.dropoff?.value??r.dropoff,miles:Number(f.elements.miles?.value??r.miles),minutes:f.elements.minutes&&f.elements.minutes.value!==estimateText(r.minutes)?estimateMinutes(f.elements.minutes.value):r.minutes,extras:r.quote.extra,appFare:f.elements.appFare?Number(f.elements.appFare.value):undefined,adjustmentPercent:Number(f.elements.adjustmentPercent.value||0)},getRates());
 }
 function updateRideEditor(f,r){
  const next=editCandidate(f,r);f.querySelector('[data-edit-total]').textContent=next?'Updated fare: '+money(next.quote.total)+' · '+fareChargeRows(next.quote).map(([label,value])=>label+' '+value).join(' · ')+(r.quote.fareType==='rideshare'&&Number(f.elements.adjustmentPercent.value)>0?' · Positive surge ignored for rideshare':''):'Enter valid fare details.';
 }
 function methodEditor(r){
  const q=r.quote,opts=[['saved','Current · '+methodName(q)],...methodOptions(),...(receiptReady(r)?splitOptions():[])];
  return '<form class="ride-method-editor" data-method-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Payment method<select name="method" required>'+opts.map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join('')+'</select></label><label hidden>Cash portion ($)<input name="splitCash" type="number" min=".01" step=".01" inputmode="decimal" placeholder="0.00" value="'+esc(q.splitCash||'')+'"></label><label data-custom-method hidden>Payment method name<input name="customMethod" maxlength="60" value="'+esc(q.customMethod||'')+'" placeholder="e.g. Zelle, debit card"></label><label data-custom-fee-type hidden>Transaction Processing Fee type<select name="customFeeType"><option value="fixed"'+(q.customFeeType==='percent'?'':' selected')+'>Fixed amount ($)</option><option value="percent"'+(q.customFeeType==='percent'?' selected':'')+'>Percentage (%)</option></select></label><label data-custom-fee hidden>Transaction Processing Fee<input name="customFeeValue" type="number" inputmode="decimal" min="0" max="100000" step=".01" value="'+esc(q.customFeeValue??0)+'"></label></div><p class="muted" data-method-total aria-live="polite"></p><div class="ride-actions"><button type="button" class="secondary" data-method-cancel>Cancel</button><button type="submit" class="primary">Save method · stay unpaid</button></div></form>';
 }
 function editedQuote(editor,r){
  const method=editor.elements.method.value;
  if(method==='saved')return r.quote;
  const fee=editor.elements.customFeeValue;
  if(method==='custom'&&!fee.validity.valid)return null;
  return chargeMethod(r.quote,method,editor.elements.customMethod.value,editor.elements.customFeeType.value,Number(fee.value||0),editor.elements.splitCash.valueAsNumber);
 }
 function updateMethodEditor(editor,r){
  syncCustom(editor.elements.method,editor.querySelector('[data-custom-method]'),editor.elements.customMethod);
  syncFeeControls(editor.elements.method,editor.querySelector('[data-custom-fee-type]'),editor.elements.customFeeType,editor.querySelector('[data-custom-fee]'),editor.elements.customFeeValue);
  syncSplit(editor.elements.method.value,editor.elements.splitCash,r.quote);
  const q=editedQuote(editor,r);
  editor.querySelector('[data-method-total]').textContent=q?'New total: '+money(q.total)+(adjustmentRows(q).length?' · '+adjustmentRows(q).map(([name,value])=>name+' '+value).join(' · '):''):editor.elements.method.value.startsWith('split:')?'Enter cash above zero and below '+money(tripCents(r.quote)/100)+'.':'Select a payment method.';
 }
 const nowTripTime=()=>new Date(Math.floor(Date.now()/1000)*1000).toISOString();
 const fromLocalDateTime=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toISOString():null};
 function timingStatus(r){
  if(!timingAvailable(r))return '';
  const t=r.tripTiming,d=travelTimeDetails(r.pricingRates,r.miles,t);
  if(fixedTrip(r)){
   if(!t)return '<div class="ride-trip-status">Ready to start</div>';
   if(t.endedAt)return '<div class="ride-trip-status"><strong>Trip completed</strong><span>'+esc(receiptTripTime(t.startedAt))+' – '+esc(receiptTripTime(t.endedAt))+'</span></div>';
  }
  if(r.quote.fareType==='hourly'){
   if(!t)return '<div class="ride-trip-status">Ready to start · Final fare uses actual trip time.</div>';
   if(t.endedAt)return '<div class="ride-trip-status"><strong>Trip completed · '+minutesText(r.minutes)+' actual</strong><span>'+esc(receiptTripTime(t.startedAt))+' – '+esc(receiptTripTime(t.endedAt))+'</span></div>';
  }
  if(d)return '<div class="ride-trip-status"><strong>Trip completed</strong><span>'+esc(minutesText(d.elapsed))+' actual · '+esc(minutesText(d.included))+' included</span><span>'+esc(minutesText(d.excess))+' additional · '+money(d.charge)+'</span></div>';
  if(t?.startedAt)return '<div class="ride-trip-status"><strong>Trip in progress</strong><span>Started '+esc(new Date(t.startedAt).toLocaleString())+'</span></div>';
  return '<div class="ride-trip-status"><strong>Ready to start</strong><span>'+esc(minutesText(r.miles*r.pricingRates.travelTime.includedMinutesPerMile))+' included · '+money(r.pricingRates.travelTime.ratePerMinute)+'/extra min</span></div>';
 }
 function timingActions(r){
  if(!timingAvailable(r))return '';
  const t=r.tripTiming;
  if((r.dropoffAtEnd||r.quote.fareType==='hourly')&&!t?.endedAt)return t?'<button class="primary" type="button" data-ride="complete-trip">Complete Trip</button>':'<button class="primary" type="button" data-ride="start-trip">Start Trip</button>';
  return (!t?'<button class="primary" type="button" data-ride="start-trip">Start Trip</button>':!t.endedAt?'<button class="primary" type="button" data-ride="complete-trip">Complete Trip</button>':'')+'<button class="secondary" type="button" data-ride="edit-times">'+(t?'Edit times':'Enter times')+'</button>';
 }
 function dropoffForm(r){
  if(!needsDropoff(r)||!r.tripTiming?.endedAt)return '';
  return '<form class="ride-method-editor" data-dropoff-id="'+esc(r.id)+'"><label>Drop-off address<input name="dropoff" required maxlength="200" autocomplete="off" placeholder="Enter destination"></label><div class="ride-actions"><button class="primary" type="submit">Save drop-off</button></div></form>';
 }
 function timingEditor(r){
  const t=r.tripTiming||{};
  return '<form class="ride-method-editor" data-trip-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Trip start<input type="datetime-local" name="tripStart" step="1" required value="'+esc(localDateTime(t.startedAt))+'"></label><label>Trip completion<input type="datetime-local" name="tripEnd" step="1" '+(t.endedAt?'required ':'')+'value="'+esc(localDateTime(t.endedAt))+'"></label></div><p class="muted">'+(t.endedAt?'Save to recalculate the fare.':'Leave completion empty if the ride is still in progress.')+'</p><div class="ride-actions"><button type="button" class="secondary" data-trip-cancel>Cancel</button><button type="submit" class="primary">Save times</button></div></form>';
 }
 const chargeDialog=el('rideCharges'),chargeForm=el('rideChargeForm'),chargeRows=el('chargeRows');
 let chargeRide=null,editing=-1;
 function resetCharge(){
  editing=-1;chargeForm.reset();el('chargeSubmit').textContent='Add charge';
  el('chargeCancel').hidden=true;el('chargeError').textContent='';
 }
 function renderCharges(r){
  chargeRide=r;resetCharge();
  el('chargeSum').textContent=money(r.quote.extra);
  el('chargeFare').textContent=(r.quote.fareType==='hourly'&&!r.tripTiming.endedAt?'Estimated fare · ':'Fare · ')+money(r.quote.total);
  chargeRows.innerHTML=chargeItems(r).map((item,i)=>'<div class="charge-line"><span>'+esc(item.description)+'</span><strong>'+money(item.amount)+'</strong><button class="secondary" type="button" data-change="'+i+'">Edit</button><button class="secondary" type="button" data-remove="'+i+'">Delete</button></div>').join('');
 }
 function storeCharges(items){
  const current=(data.privateRides||[]).find(x=>x.id===chargeRide.id);
  const error=el('chargeError');
  if(!current||JSON.stringify(current)!==JSON.stringify(chargeRide)){
   error.textContent='This ride changed. Close and reopen Extra charges.';return;
  }
  const next=replaceCharges(current,items);
  if(!next){error.textContent='Check the amount. Total extra charges cannot exceed $100,000.';return}
  const pending=Array.from(list.querySelectorAll('[data-dropoff-id]')).map(f=>[f.dataset.dropoffId,f.elements.dropoff.value]);
  if(!savePatch({privateRides:data.privateRides.map(r=>r.id===next.id?next:r)})){
   error.textContent='Unable to save changes. Check your save status.';return;
  }
  for(const f of list.querySelectorAll('[data-dropoff-id]'))f.elements.dropoff.value=pending.find(([id])=>id===f.dataset.dropoffId)?.[1]||'';
  renderCharges(next);
 }
 chargeForm.onsubmit=e=>{
  e.preventDefault();
  const description=el('chargeDescription').value.trim(),amount=el('chargeAmount').valueAsNumber;
  if(!description){el('chargeError').textContent='Enter a description.';el('chargeDescription').focus();return}
  const items=chargeItems(chargeRide).slice();
  items[editing<0?items.length:editing]={description,amount};
  storeCharges(items);
 };
 el('chargeCancel').onclick=resetCharge;
 el('chargeDone').onclick=()=>chargeDialog.close();
 chargeRows.onclick=e=>{
  const button=e.target.closest('button');if(!button)return;
  const items=chargeItems(chargeRide).slice();
  if(button.hasAttribute('data-change')){
   editing=Number(button.dataset.change);
   el('chargeDescription').value=items[editing].description;
   el('chargeAmount').value=items[editing].amount.toFixed(2);
   el('chargeSubmit').textContent='Save changes';el('chargeCancel').hidden=false;
   el('chargeError').textContent='';el('chargeDescription').focus();
  }else if(button.hasAttribute('data-remove')){
   if(editing>=0){el('chargeError').textContent='Save or cancel the edit first.';return}
   if(button.textContent==='Delete'){button.textContent='Confirm';return}
   items.splice(Number(button.dataset.remove),1);storeCharges(items);
  }
 };
 const undoButton='<button type="button" class="secondary" data-ride="undo">Undo receipt</button>';
 function undoReceipt(ride){
  if(!ride.settledAt||!canWrite())return;
  const trips=ride.arrangementId?arrangements().get(ride.arrangementId):[ride];
  checkout={undo:true,trips,key:JSON.stringify(data.privateRides)};
  el('multiTitle').textContent='Undo receipt?';
  el('multiInfo').textContent=(ride.arrangementId?'All '+trips.length+' trips in '+ride.arrangementId:'Trip '+ride.id)+' will return to unpaid. This removes the payment and its timestamp. It does not refund money or recall any shared PDF.';
  el('moveFields').hidden=el('paymentFields').hidden=true;
  confirmPayment.textContent='Confirm undo';confirmPayment.disabled=false;
  groupDialog.showModal();
 }
 function reopenRide(t){
  const {settledAt,settlement,...ride}=t;
  if(!ride.arrangementId&&settlement?.originalQuote)ride.quote=settlement.originalQuote;
  return ride;
 }
 function singleRide(r){
  if(!editableRide(r)||!r.arrangementId||r.settlement)return null;
  const {arrangementId,...single}=r;
  return single;
 }
 function rideCard(r){
  const leave=editableRide(r)&&r.arrangementId?'<button class="secondary" type="button" data-ride="single">Move to single trip</button>':'';
  return '<article class="ride-record"><div class="ride-record-head"><strong>'+esc(r.customer||'Private ride')+'</strong><strong>'+(r.quote.fareType==='hourly'&&timingAvailable(r)?(r.tripTiming?.endedAt?'Final fare · ':'Estimate · '):'')+money(r.quote.total)+'</strong></div><p class="muted">'+esc(r.date)+' · '+esc(fareTypes[r.quote.fareType]||'Mileage')+' · '+(r.quote.fareType==='hourly'?esc(r.minutes)+' min · ':r.quote.fareType==='rideshare'?'':esc(r.miles)+' mi · ')+(r.arrangementId?'Combined payment':esc(methodName(r.quote)))+'</p><p><strong>Pickup:</strong> '+esc(r.pickup)+'</p>'+(r.dropoff?'<p><strong>Drop-off:</strong> '+esc(r.dropoff)+'</p>':'')+(r.arrangementId?'':'<p>'+(r.settledAt?'Paid · '+esc(receiptTripTime(r.settledAt)):r.paidOn?'Paid · '+esc(r.paidOn):'Unpaid')+'</p>')+timingStatus(r)+dropoffForm(r)+'<div class="ride-actions" data-id="'+esc(r.id)+'">'+timingActions(r)+(r.tripTiming?.startedAt&&editableRide(r)?'<button type="button" class="secondary charge-total" data-ride="charges">Extra charges · '+money(r.quote.extra)+'</button>':'')+(editableRide(r)?'<button class="secondary" type="button" data-ride="edit">Edit ride</button>':'')+leave+(editableRide(r)&&!r.arrangementId?'<button class="secondary" type="button" data-ride="method">Payment method</button><button class="secondary" type="button" data-ride="move">Move to multi-trip</button>'+(receiptReady(r)?'<button class="primary" type="button" data-ride="collect">Generate receipt</button>':''):'')+(receiptReady(r)&&!r.arrangementId&&(r.settledAt||r.paidOn||!editableRide(r))?'<button class="primary" type="button" data-ride="pdf">Receipt PDF</button><button class="secondary" type="button" data-ride="share">Share</button><button class="secondary" type="button" data-ride="email">Email</button><button class="secondary" type="button" data-ride="sms">Text</button>':'')+(r.settledAt&&!r.arrangementId?undoButton:'')+(!r.settledAt?'<button class="secondary" type="button" data-ride="delete">Delete</button>':'')+'</div>'+(editableRide(r)?rideEditor(r)+(r.arrangementId?'':methodEditor(r)):'')+(timingAvailable(r)?timingEditor(r):'')+'</article>';
 }
 function arrangements(){
  const groups=new Map();
  for(const r of data.privateRides||[])if(r.arrangementId){
   if(!groups.has(r.arrangementId))groups.set(r.arrangementId,[]);
   groups.get(r.arrangementId).push(r);
  }
  return groups;
 }
 function arrangementCard(trips){
  trips.sort(tripOrder);
  const first=trips[0],saved=trips.find(t=>t.settlement)?.settlement;
  const total=saved?paymentTotal(saved.parts):trips.reduce((sum,t)=>sum+tripCents(t.quote),0)/100;
  const ready=combinedFare(trips);
  return '<div class="arrangement"><div class="multiBar"><strong>'+esc(first.customer)+' · '+trips.length+(trips.length===1?' trip':' trips')+'</strong><strong>'+money(total)+'</strong></div><p>'+esc(first.arrangementId)+' · '+(saved?'Paid · '+esc(receiptTripTime(saved.at)):ready?'Unpaid':trips.length===1?'Unpaid · Add another trip or move this ride to Single trips.':'Unpaid · Complete all trips and enter all drop-offs')+'</p><div class="ride-actions" data-id="'+esc(first.id)+'"><button type="button" class="primary" data-ride="combined" '+(ready?'':'disabled')+'>'+(saved?'View receipt':'Generate receipt')+'</button>'+(saved?undoButton:'')+'</div>'+trips.map(rideCard).join('')+'</div>';
 }
 function updateHistory(){
  const records=Array.isArray(data.privateRides)?data.privateRides:[];
  const key=JSON.stringify(records);if(key===lastHistoryKey)return;lastHistoryKey=key;
  if(groupDialog.open)groupDialog.close();
  if(accepted){
   const picker=el('rideGroup'),selected=picker.value;
   fillGroups(picker);
   if([...picker.options].some(o=>o.value===selected))picker.value=selected;
   syncBooking();
  }
  const singles=records.filter(t=>!t.arrangementId).reverse(),groups=[...arrangements().values()].reverse();
  const box=(title,html)=>'<div class="ride-box ride-history"><h3>'+title+'</h3>'+(html||'<p class="muted">None yet.</p>')+'</div>';
  list.innerHTML=box('Multi-trip arrangements',groups.map(arrangementCard).join(''))+box('Single trips',singles.map(rideCard).join(''));
 }
 function populatePricing(r){
   for(const k of rateKeys.filter(k=>k!=='minute'))rates.elements[k].value=r?.[k]??'';
   rates.elements.hourlyRate.value=r?.hourlyRate??'';
   const travel=r?.travelTime??DEFAULT_TRAVEL_TIME;
   rates.elements.travelEnabled.checked=travel.enabled;
   rates.elements.includedMinutesPerMile.value=travel.includedMinutesPerMile;
   rates.elements.travelRatePerMinute.value=travel.ratePerMinute;

   const brackets=r?.mileageBrackets;
   rates.elements.firstLimit.value=brackets?brackets.firstLimit===null?"Unlimited":brackets.firstLimit:10;
   rates.elements.secondLimit.value=brackets?brackets.secondLimit===null?"Unlimited":brackets.secondLimit:30;
   rates.elements.secondRate.value=brackets?.secondRate??r?.mile??'';
   rates.elements.thirdRate.value=brackets?.thirdRate??r?.mile??'';
   updateMileageLabels(true);
 }
 function populateRates(r){
   populatePricing(r);
   rates.elements.defaultAdjustment.value=r?.defaultAdjustment??-(r?.defaultDiscount||0);
   rates.elements.identityMode.value=r?.identityMode||(r?.business?'company':'driver');
   rates.elements.business.value=r?.business||'';
   rates.elements.driver.value=r?.driver||'';
   syncIdentity();
   methodList.replaceChildren();methodsFor(r).forEach(methodRow);
 }
 function refresh(){
  if(lastData!==data){lastData=data;lastRateKey=null;lastHistoryKey=null;clearBooking();quoteForm.reset()}
  const r=getRates(),key=JSON.stringify(r||null);
  if(key!==lastRateKey){
   lastRateKey=key;lastHistoryKey=null;
   const select=el('ridePaymentMethod'),prior=select.value;
   select.replaceChildren(new Option('Select method',''),...methodOptions().map(([v,label])=>new Option(label,v)));
   select.value=Array.from(select.options).some(o=>o.value===prior)?prior:'';
   el('rideAdjustmentValue').defaultValue=r?.defaultAdjustment??-(r?.defaultDiscount||0);el('rideAdjustmentValue').value=r?.defaultAdjustment??-(r?.defaultDiscount||0);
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
 const limitFields=[{field:rates.elements.firstLimit,slider:el('rideFirstSlider'),cap:40},{field:rates.elements.secondLimit,slider:el('rideSecondSlider'),cap:100}];
 function updateMileageLabels(adjustFollowing=false){
  const [first,second]=limitFields;
  const a=parseMileageLimit(first.field.value,first.cap);
  let b=parseMileageLimit(second.field.value,second.cap);
  first.field.setCustomValidity(a===undefined?'Enter a distance from 0 to 40, or Unlimited.':'');
  if(a===undefined)return false;
  first.field.value=a===null?'Unlimited':a;
  first.slider.value=a===null?41:Math.round(a);
  first.slider.setAttribute('aria-valuetext',a===null?'Unlimited':a+' miles');
  const tier2=a!==null;
  el('rideTier2').hidden=!tier2;second.field.disabled=!tier2;second.slider.disabled=!tier2;
  rates.elements.secondRate.disabled=!tier2;
  if(tier2&&adjustFollowing&&b!==undefined&&b!==null)b=followingMileageLimit(a,b);
  const secondValid=!tier2||b!==undefined&&(b===null||b>a);
  second.field.setCustomValidity(secondValid?'':'Enter a distance greater than '+a+' miles, or Unlimited.');
  if(tier2){
   el('rideSecondMileageFrom').textContent='Over '+a+' mi';
   second.slider.min=Math.floor(a)+1;
   if(secondValid){
    second.field.value=b===null?'Unlimited':b;
    second.slider.value=b===null?101:Math.max(Number(second.slider.min),Math.round(b));
    second.slider.setAttribute('aria-valuetext',b===null?'Unlimited':b+' miles');
   }
  }
  const tier3=tier2&&secondValid&&b!==null;
  el('rideTier3').hidden=!tier3;rates.elements.thirdRate.disabled=!tier3;
  if(tier3)el('rideThirdMileageFrom').textContent='Over '+b+' mi';
  return secondValid;
 }
 for(const [i,{field,slider}] of limitFields.entries()){
  field.addEventListener('focus',()=>field.select());
  field.addEventListener('input',()=>field.setCustomValidity(''));
  field.addEventListener('change',()=>updateMileageLabels(i===0));
  field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();updateMileageLabels(i===0);field.reportValidity();field.blur()}});
  slider.addEventListener('input',()=>{field.value=slider.value;updateMileageLabels(i===0)});
 }
 const rateTabs=[el('rideMileageTab'),el('rideHourlyTab')];
 const ratePanels=rateTabs.map(tab=>el(tab.getAttribute('aria-controls')));
 function selectRateTab(index){
  el('rideRateScroll').scrollTop=0;
  rateTabs.forEach((tab,i)=>{
   tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;
   ratePanels[i].hidden=i!==index;
  });
 }
 rateTabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>selectRateTab(i));
  tab.addEventListener('keydown',e=>{
   const next=e.key==='Home'?0:e.key==='End'?1:['ArrowLeft','ArrowRight'].includes(e.key)?1-i:null;
   if(next!==null){e.preventDefault();selectRateTab(next);rateTabs[next].focus()}
  });
 });
 // Keep every setting in the same form. Reveal the first invalid field's tab
 // before native validation attempts to focus it, including on a hidden tab.
 let revealingInvalid=false;
 rates.addEventListener('invalid',e=>{
  if(revealingInvalid)return;
  revealingInvalid=true;queueMicrotask(()=>{revealingInvalid=false});
  const index=ratePanels.findIndex(p=>p.contains(e.target));
  if(index!==-1)selectRateTab(index);
 },true);
 el('ridePricingPreset').onclick=()=>{
  populatePricing(targetRates());
  notifyDebt('Mileage, travel time and hourly rates updated. Save settings to use these prices.');
 };
 el('rideOpenRates').onclick=()=>{
  if(rateDialog.open)return;
  populateRates(getRates());
  selectRateTab(el('rideFareType').value==='hourly'?1:0);
  rateDialog.showModal();
  el('rideRateScroll').scrollTop=0;
 };
 el('rideCloseRates').onclick=el('rideCancelRates').onclick=()=>rateDialog.close();
 rates.addEventListener('change',e=>{if(e.target.name==='identityMode')syncIdentity()});
 rates.addEventListener('submit',e=>{
  e.preventDefault();if(!canWrite())return;
  const limitsValid=updateMileageLabels();if(!rates.reportValidity()||!limitsValid)return;
  const r={...Object.fromEntries(rateKeys.filter(k=>k!=='minute').map(k=>[k,Number(rates.elements[k].value)])),minute:0};
  if(rates.elements.hourlyRate.value!=='')r.hourlyRate=Number(rates.elements.hourlyRate.value);
  r.travelTime={enabled:rates.elements.travelEnabled.checked,includedMinutesPerMile:Number(rates.elements.includedMinutesPerMile.value),ratePerMinute:Number(rates.elements.travelRatePerMinute.value)};
  if(!validTravelTime(r.travelTime))return;
  r.defaultAdjustment=Number(rates.elements.defaultAdjustment.value||0);
  if(!validAdjustment(r.defaultAdjustment)){notifyDebt('Surge/Discount must be a valid percentage of -100% or higher.','error');return}
  if(!rateKeys.every(k=>valid(r[k])))return;
  const a=parseMileageLimit(rates.elements.firstLimit.value,40),b=a===null?null:parseMileageLimit(rates.elements.secondLimit.value,100);
  const readRate=(field,fallback)=>field.value.trim()!==''&&valid(Number(field.value))?Number(field.value):fallback;
  const y=readRate(rates.elements.secondRate,r.mile),z=readRate(rates.elements.thirdRate,y);
  r.mileageBrackets={progressive:true,firstLimit:a,secondLimit:b,secondRate:y,thirdRate:z};
  if(mileageRate(r,1)===null){selectRateTab(0);notifyDebt('Enter increasing mileage limits and rates that stay the same or decrease in each bracket.','error');return}
  r.business=rates.elements.business.value.trim();
  r.identityMode=rates.elements.identityMode.value;r.driver=rates.elements.driver.value.trim();
  if(!r.driver||r.identityMode==='company'&&!r.business){notifyDebt('Enter the driver name and company name if applicable.','error');return}
  r.paymentMethods=readMethods();if(!r.paymentMethods)return;
  r.pricingRevision=273;
  if(savePatch({rideRates:r})){clearBooking();rateDialog.close()}
 });
 quoteForm.addEventListener('input',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('change',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('submit',e=>{
  e.preventDefault();const q=currentQuote();if(!q||!canWrite())return;
  accepted=q;form.reset();fillReturningCustomers();form.elements.date.value=billISO(new Date());el('rideStartNow').hidden=false;booking.hidden=false;
  fillGroups(el('rideGroup'));syncBooking();
  booking.scrollIntoView({block:'nearest',behavior:'smooth'});form.elements.pickup.focus({preventScroll:true});
 });
 el('rideCancel').onclick=clearBooking;
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!accepted||!canWrite()||!form.reportValidity())return;
  const values=Object.fromEntries(['pickup','date','customer','email','phone'].map(k=>[k,form.elements[k].value.trim()]));
  if(!values.pickup||!billDateValid(values.date)){notifyDebt('Enter valid ride details.','error');return}
  const id='R-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
  const bookingRecord={...accepted,...values,id,dropoff:'',dropoffAtEnd:true,requiresTripCompletion:true};
  if(el('rideKind').value==='multi'&&!joinGroup(bookingRecord,el('rideGroup').value))return;
  const startNow=e.submitter===el('rideStartNow');
  const r=startNow?updateTripTiming(bookingRecord,nowTripTime()):bookingRecord;
  if(!r)return;
  if(savePatch({privateRides:[...(data.privateRides||[]),r]})){clearBooking();quoteForm.reset();updateQuote();if(timingAvailable(r))[...list.querySelectorAll('.ride-record .ride-actions')].find(a=>a.dataset.id===id)?.closest('.ride-record')?.scrollIntoView({block:'nearest',behavior:'smooth'})}
 });
 const groupDialog=el('multiDialog'),customerPicker=el('rideCustomerPicker');
 const customerLabel=r=>[r.customer,r.email,r.phone].filter(Boolean).join(' · ');
 function customerChoices(records){
  return [...new Map(records.filter(customerKey).map(r=>[customerKey(r),r])).values()].sort((a,b)=>a.customer.localeCompare(b.customer));
 }
 function fillReturningCustomers(){
  const choices=customerChoices(data.privateRides||[]);
  el('returnRideCustomer').hidden=!choices.length;
  customerPicker.replaceChildren(new Option('New customer',''),...choices.map(r=>new Option(customerLabel(r),customerKey(r))));
 }
 customerPicker.onchange=()=>{
  const r=customerPicker.value&&(data.privateRides||[]).find(t=>customerKey(t)===customerPicker.value);
  for(const k of ['customer','email','phone'])form.elements[k].value=r?.[k]||'';
 };
 const contactKeys=['customer','email','phone'];
 function fillGroups(select,ride){
  select.replaceChildren(new Option('New arrangement',''));
  for(const [id,trips] of arrangements()){
   const first=trips[0];
   if(trips.some(t=>t.settledAt)||ride&&contactKeys.some(k=>ride[k]&&normalizedCustomer(ride[k])!==normalizedCustomer(first[k])))continue;
   select.add(new Option(customerLabel(first)+' · '+id+' · '+trips.length+' trips',id));
  }
 }
 function syncBooking(){
  if(!accepted)return;
  const multi=el('rideKind').value==='multi',select=el('rideGroup');
  select.parentElement.hidden=!multi;
  const first=multi&&arrangements().get(select.value)?.[0];
  customerPicker.disabled=!!first;
  for(const k of contactKeys){
   const field=form.elements[k];
   field.readOnly=!!first;
   if(first)field.value=first[k];
  }
  form.elements.customer.required=multi;
  form.elements.customer.parentNode.firstChild.textContent=multi?'Customer name':'Customer name (optional)';
  const q=accepted.quote;
  el('rideAcceptedAmount').innerHTML='<span>'+(multi?'Before combined payment':(q.fareType==='hourly'?'Estimated fare':'Agreed fare')+' · '+esc(methodName(q)))+'</span><strong>'+money(multi?tripCents(q)/100:q.total)+'</strong>';
 }
 el('rideKind').onchange=el('rideGroup').onchange=syncBooking;
 function joinGroup(ride,id){
  const trips=arrangements().get(id),first=trips?.[0];
  if(id&&(!first||trips.some(t=>t.settledAt)||ride.customer&&normalizedCustomer(ride.customer)!==normalizedCustomer(first.customer))){
   notifyDebt('This arrangement is unavailable. Choose an open arrangement for the same customer.','error');return false;
  }
  if(first)for(const k of contactKeys)ride[k]=first[k];
  if(!ride.customer.trim()){notifyDebt('Enter a customer name for the arrangement.','error');return false}
  ride.arrangementId=id||'M-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,7).toUpperCase();
  ride.quote=deferredQuote(ride.quote);
  return true;
 }
 function paymentTotal(parts){return parts.reduce((n,q)=>n+Math.round(q.total*100),0)/100}
 function prepareReceipt(receipt){
  const pages=receiptLayout(receipt),bytes=pdf(receipt,pages);
  return ()=>{
   if(typeof presentReceipt==='function')presentReceipt('pdf',receipt,pages,bytes);
   else downloadBytes(bytes,'Receipt-'+receipt.id+'.pdf');
  };
 }
 function combinedReceipt(trips,settlement){
  const {business,identityMode,driver,customer,arrangementId}=trips[0];
  return {business,identityMode,driver,customer,trips,id:arrangementId,settlement,quote:{total:paymentTotal(settlement.parts)}};
 }
 const confirmPayment=el('multiPdf'),partList=el('paymentParts'),moveGroup=el('moveGroup'),moveName=el('moveName');
 let checkout;
 function syncMove(){
  const first=arrangements().get(moveGroup.value)?.[0];
  moveName.readOnly=!!first||!!checkout.ride.customer;
  moveName.value=first?.customer||checkout.ride.customer;
  confirmPayment.disabled=!moveName.value.trim();
 }
 moveGroup.onchange=syncMove;
 moveName.oninput=()=>confirmPayment.disabled=!moveName.value.trim();
 function showCheckout(ride,action){
  const moving=action==='move',group=action==='combined';
  if(group!==!!ride.arrangementId||!group&&!editableRide(ride))return;
  const trips=group?arrangements().get(ride.arrangementId).sort(tripOrder):[ride];
  const fare=group?combinedFare(trips):ride.quote;
  if(!moving&&(!fare||!receiptReady(ride)))return;
  const saved=trips.find(t=>t.settlement)?.settlement;
  if(saved){prepareReceipt(combinedReceipt(trips,saved))();return}
  if(!canWrite()||trips.some(t=>t.settledAt))return;
  checkout={ride,trips,group,moving,fare,key:JSON.stringify(data.privateRides),methods:methodsFor(getRates())};
  el('multiTitle').textContent=moving?'Move to multi-trip':group?'Combined payment':'Single trip payment';
  el('multiInfo').textContent=moving?'This trip will share one payment and receipt with the arrangement. Individual fee estimates will be removed.':(ride.customer||'Private ride')+' · '+trips.length+(group?' trips':' trip')+' · '+money(tripCents(fare)/100)+' before fees';
  el('moveFields').hidden=!moving;el('paymentFields').hidden=moving;
  confirmPayment.textContent=moving?'Move trip':'Generate receipt & mark paid';
  if(moving){fillGroups(moveGroup,ride);syncMove()}
  else{partList.replaceChildren();addPart()}
  groupDialog.showModal();groupDialog.querySelector('.multiBody').scrollTop=0;
 }
 function addPart(){
  const {methods,group,ride}=checkout;
  const row=document.createElement('div');
  row.innerHTML='<label>Payment method<select></select></label><label>Amount before fees ($)<input type="number" inputmode="decimal" step=".01" min=".01" required></label><label class="ride-fee-waiver" hidden><input type="checkbox"> Waive credit card fee</label><button type="button" class="secondary">Remove</button>';
  const select=row.querySelector('select');
  select.add(new Option('Choose method',''));
  if(!group&&ride.quote.method)select.add(new Option('As quoted · '+methodName(ride.quote),'quoted'));
  for(const m of methods)select.add(new Option(m.name+(m.fee?' · '+(m.kind==='percent'?m.fee+'%':money(m.fee)):''),m.id));
  if(!partList.children.length&&!group&&ride.quote.method)select.value='quoted';
  row.querySelector('button').onclick=()=>{row.remove();previewPayment()};
  partList.append(row);previewPayment();
 }
 function previewPayment(){
  const {fare,methods,group}=checkout,rows=[...partList.children],split=rows.length>1,parts=[],used=new Set();
  let remaining=tripCents(fare),ok=true;
  for(const [i,row] of rows.entries()){
   const select=row.querySelector('select'),input=row.querySelector('input'),last=i===rows.length-1;
   row.querySelector('button').hidden=!split;
   const quoted=select.querySelector('option[value="quoted"]');
   if(quoted){quoted.disabled=split;if(split&&select.value==='quoted')select.value=''}
   input.parentElement.hidden=!split;input.readOnly=last;
   if(last)input.value=(Math.max(0,remaining)/100).toFixed(2);
   const cents=Math.round(input.valueAsNumber*100),id=select.value;
   if(!id||used.has(id)||!input.checkValidity()||!(cents>0&&cents<=remaining)){ok=false}
   used.add(id);remaining-=cents||0;
   const base=split?{base:cents/100,distance:0,duration:0,extra:0,minimumAdjustment:0}:fare;
   const m=methods.find(v=>v.id===id);
   const selected=id==='quoted'&&!split&&!group?fare:split&&m?.kind==='cash'?applyPayment(base,'custom',m.name):m?chargeMethod(base,id):null;
   const q=feeChoice(selected,row.querySelector('input[type=checkbox]'),id);
   if(!validPayable(q))ok=false;else parts.push(q);
  }
  ok=ok&&remaining===0;
  el('addPart').hidden=rows.length>=methods.length||!group;
  confirmPayment.disabled=!ok;
  const summary=ok?[...paymentAdjustments(parts),...parts.flatMap(q=>q.splitCash?[['Cash',money(q.splitCash)],[q.customMethod,money(amount(q.total-q.splitCash))]]:[[methodName(q),money(q.total)]]),['Total to collect',money(paymentTotal(parts))]]:[[split?'Choose different methods and split the entire fare. The last amount is automatic.':'Choose a payment method.','']];
  el('multiSummary').innerHTML=summary.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('');
  return ok?parts:null;
 }
 el('addPart').onclick=addPart;partList.oninput=partList.onchange=previewPayment;
 el('multiClose').onclick=()=>groupDialog.close();
 confirmPayment.onclick=()=>{
  const {ride,trips,group,moving,key}=checkout;
  if(!groupDialog.open||!canWrite()||JSON.stringify(data.privateRides)!==key)return;
  if(checkout.undo){
   const members=new Set(trips.map(t=>t.id));
   if(savePatch({privateRides:data.privateRides.map(t=>members.has(t.id)?reopenRide(t):t)}))groupDialog.close();
   return;
  }
  if(moving){
   const next={...ride,customer:moveName.value.trim()};
   if(!joinGroup(next,moveGroup.value))return;
   if(savePatch({privateRides:data.privateRides.map(r=>r.id===ride.id?next:r)}))groupDialog.close();
   return;
  }
  const parts=previewPayment();if(!parts)return;
  const at=nowTripTime(),settlement=group?{at,parts}:{at,parts,originalQuote:ride.quote},ids=new Set(trips.map(t=>t.id));
  const records=data.privateRides.map(t=>!ids.has(t.id)?t:{...t,settledAt:at,...(t.id===ride.id?{settlement}:{}),...(!group?{quote:parts[0]}:{})});
  let present;
  try{present=prepareReceipt(group?combinedReceipt(trips,settlement):records.find(t=>t.id===ride.id))}
  catch{notifyDebt('Receipt generation failed. Payment was not saved.','error');return}
  if(!savePatch({privateRides:records}))return;
  groupDialog.close();
  present();
 };
 function downloadBytes(bytes,filename){
  const blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 function download(r){downloadBytes(pdf(r),'Receipt-'+r.id+'.pdf')}
 async function share(r){
  const file=new File([pdf(r)],'Receipt-'+r.id+'.pdf',{type:'application/pdf'});
  if(navigator.share&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:documentTitle(r)})}catch(e){if(e.name!=='AbortError')download(r)}}else download(r);
 }
 function onMethodChange(e){
  const rideForm=e.target.closest('[data-edit-ride-id]');
  if(rideForm){const r=(data.privateRides||[]).find(x=>x.id===rideForm.dataset.editRideId);if(editableRide(r))updateRideEditor(rideForm,r);return}
  const editor=e.target.closest('[data-method-id]');if(!editor)return;
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(editableRide(r))updateMethodEditor(editor,r);
 }
 list.addEventListener('input',onMethodChange);
 list.addEventListener('change',onMethodChange);
 function saveTripTimes(r,start,end){
  const next=updateTripTiming(r,start,end);
  if(!next){notifyDebt('Enter valid trip times. Choose an end time after the start.','error');return false}
  return savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)});
 }
 list.addEventListener('submit',e=>{
  const destination=e.target.closest('[data-dropoff-id]');
  if(destination){
   e.preventDefault();
   const r=(data.privateRides||[]).find(x=>x.id===destination.dataset.dropoffId);
   if(!r||!canWrite())return;
   const field=destination.elements.dropoff,next=setDropoff(r,field.value);
   if(!next){field.focus();notifyDebt('Enter a drop-off address.','error');return}
   savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)});return;
  }
  const tripForm=e.target.closest('[data-trip-id]');
  if(tripForm){
   e.preventDefault();const r=(data.privateRides||[]).find(x=>x.id===tripForm.dataset.tripId);
   if(!timingAvailable(r)||!canWrite()||!tripForm.reportValidity())return;
   const start=fromLocalDateTime(tripForm.elements.tripStart.value),rawEnd=tripForm.elements.tripEnd.value,end=rawEnd?fromLocalDateTime(rawEnd):null;
   if(!start||rawEnd&&!end){notifyDebt('Enter valid trip times.','error');return}
   saveTripTimes(r,start,end);return;
  }
  const rideForm=e.target.closest('[data-edit-ride-id]');
  if(rideForm){
   e.preventDefault();const r=(data.privateRides||[]).find(x=>x.id===rideForm.dataset.editRideId);
   if(!editableRide(r)||!canWrite()||!rideForm.reportValidity())return;
   const next=editCandidate(rideForm,r);if(!next){notifyDebt('Enter valid ride details and rates.','error');return}
   if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)}))rideForm.hidden=true;
   return;
  }
  const editor=e.target.closest('[data-method-id]');if(!editor)return;e.preventDefault();
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(!editableRide(r)||r.arrangementId||!canWrite()||!editor.reportValidity())return;
  const quote=editedQuote(editor,r);if(!validPayable(quote))return;
  if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,quote}:x)}))editor.hidden=true;
 });
 list.addEventListener('click',e=>{
  if(e.target.closest('[data-trip-cancel]')){const f=e.target.closest('[data-trip-id]');f.reset();f.hidden=true;return}
  if(e.target.closest('[data-edit-cancel]')){const f=e.target.closest('[data-edit-ride-id]');f.reset();f.hidden=true;return}
  if(e.target.closest('[data-method-cancel]')){const f=e.target.closest('[data-method-id]');f.reset();f.hidden=true;return}
  const b=e.target.closest('[data-ride]');if(!b)return;
  const r=(data.privateRides||[]).find(r=>r.id===b.parentElement.dataset.id);if(!r)return;
  const action=b.dataset.ride;
  if(action==='single'){
   const single=singleRide(r);
   if(!single||!canWrite()||data.privateRides.some(t=>t.arrangementId===r.arrangementId&&(t.settledAt||t.settlement)))return;
   if(savePatch({privateRides:data.privateRides.map(t=>t===r?single:t)})){
    const card=[...list.querySelectorAll('.ride-record .ride-actions')].find(a=>a.dataset.id===r.id);
    card?.closest('.ride-record')?.scrollIntoView({block:'nearest',behavior:'smooth'});
    notifyDebt('Moved to Single trips. Choose a payment method when generating the receipt.');
   }
   return;
  }
  if(action==='undo'){undoReceipt(r);return}
  if(['move','collect','combined'].includes(action)){showCheckout(r,action);return}
  if(r.arrangementId&&['method','pdf','share','email','sms'].includes(action)||r.settledAt&&!['pdf','share','email','sms'].includes(action))return;
  if(action==='charges'&&r.tripTiming?.startedAt&&editableRide(r)&&canWrite()){
   renderCharges(r);chargeDialog.showModal();return;
  }
  if(['start-trip','complete-trip','edit-times'].includes(action)){
   if(!canWrite()||!timingAvailable(r))return;
   if(action==='start-trip'&&!r.tripTiming)saveTripTimes(r,nowTripTime(),null);
   if(action==='complete-trip'&&tripInProgress(r)&&saveTripTimes(r,r.tripTiming.startedAt,nowTripTime())){
    Array.from(list.querySelectorAll('[data-dropoff-id]')).find(f=>f.dataset.dropoffId===r.id)?.elements.dropoff.focus();
   }
   if(action==='edit-times'){const f=b.closest('.ride-record').querySelector('[data-trip-id]');f.hidden=false;f.elements.tripStart.focus()}
   return;
  }
  if((!receiptReady(r)||editableRide(r))&&['pdf','share','email','sms'].includes(action))return;
  if(action==='edit'&&editableRide(r)&&canWrite()){
   const f=b.closest('.ride-record').querySelector('[data-edit-ride-id]');f.hidden=false;if(r.arrangementId)for(const k of contactKeys)f.elements[k].readOnly=true;updateRideEditor(f,r);(f.elements.dropoff||f.elements.pickup).focus();return;
  }
  if(action==='method'&&editableRide(r)&&canWrite()){
   const editor=b.closest('.ride-record').querySelector('[data-method-id]');editor.hidden=false;updateMethodEditor(editor,r);editor.elements.method.focus();return;
  }
  if(action==='delete'&&canWrite()&&confirm('Delete this saved ride and any historical records associated with it?')){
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

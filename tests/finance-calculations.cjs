const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const original=fs.readFileSync('app1.js','utf8'), billCode=original.slice(original.indexOf('function billISO('),original.indexOf('function renderBills('));
const planner=fs.readFileSync('app5.js','utf8').replace('window.renderPlanner=plannerRender;','window.renderPlanner=plannerRender;window.test={periodModel,weekModel,monthTarget,periodCoverage,goalDeadlineLabel,availableFunds,cashLedger,cashLedgerBreakdown,goalPortion,reservedReimbursements,remainingWorkdays,bounds,debtBills,billRows,billSetPaid,saveBillOccurrence,billAmount,billFullAmount,billScheduledDate,billPaymentDateCorrections,billUseSavedPaymentDates,billValidateDefinitionEdit,billDefinitionDue,billSetDefinitionDue,manualFundsRecord,setManualFunds,plannerExplanations,openPlannerInfo,dashboardMonthlyActivity,dashboardUpcoming,renderFinanceDashboard,billPlanConfiguration,billPlanBalance,billPlanProjection};');
let now='2026-12-18';
class MockDate extends Date{constructor(...args){super(...(args.length?args:[now+'T12:00:00']))}}
const vals={'#payoffFrequency':'weekly','#customPayment':'200','#firstPaymentDate':'2026-12-18','#plannerPeriod':'weekly'},nodes=new Map();
const context={structuredClone,Date:MockDate,console,document:{readyState:'loading',addEventListener(){},querySelector(s){if(!nodes.has(s))nodes.set(s,{value:vals[s]||'',innerHTML:'',addEventListener(){}});return nodes.get(s)}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},balance:c=>c.balance,cardMinimum:()=>25,payoffCurrentCycle:c=>c.cycle||null,payoffBudget:(f,n,b)=>b,dashboardPlanKey:()=>'key',money:x=>'$'+Number(x).toFixed(2),esc:x=>String(x??''),data:{}};
vm.createContext(context);vm.runInContext(billCode+'\n'+planner,context);
const api=context.window.test;
const bill=(name,amount,start,extras={})=>({id:name,name,amount,start,frequency:'once',category:'personal',paid:{},...extras});
function reset(overrides={},cash=0){now='2026-12-18';context.data={bills:[],cards:[],incomes:[],goals:[],workWeek:[0,1,2,3,4,5,6],workDateOverrides:{},...overrides};context.window.dashboardPlan=null;context.window.payoffMinimumSchedule=[];context.data.fundsBalance={manualAmount:cash,date:now};return context.data}
let tests=0;
function test(name,fn){fn();tests++;console.log('PASS',name)}
test('Manual paid confirmation uses historical due date and explicit payment dates remain intact',()=>{
 const b=bill('Rental',425,'2026-05-01',{frequency:'weekly'});
 api.billSetPaid(b,'2026-05-01',true);
 assert.equal(b.cashPaidDates['2026-05-01'],'2026-05-01');
 api.billSetPaid(b,'2026-05-08',true,'2026-05-10');
 assert.equal(b.cashPaidDates['2026-05-08'],'2026-05-10');
 assert.throws(()=>api.billSetPaid(b,'2026-12-25',true),/actual payment date/);
 api.billSetPaid(b,'2026-12-25',true,now);assert.equal(b.cashPaidDates['2026-12-25'],now);
 const c=bill('Gas',50,'2026-06-01',{amountType:'variable'});
 api.saveBillOccurrence(c,'2026-06-01',{amount:60,full:60,paymentDate:'2026-06-03',markPaid:true});
 assert.equal(c.cashPaidDates['2026-06-01'],'2026-06-03');
});
test('Bulk date correction is disabled; undo clears payment and new confirmation uses selected date',()=>{
 const b=bill('Rental',425,'2026-05-01',{frequency:'weekly'});
 api.billSetPaid(b,'2026-05-01',true,'2026-05-03');
 api.billSetPaid(b,'2026-05-08',true,'2026-05-10');
 const before=JSON.stringify(b);
 assert.equal(api.billUseSavedPaymentDates(b),0);assert.equal(JSON.stringify(b),before);
 api.billSetPaid(b,'2026-05-01',false);assert.equal(b.cashPaidDates['2026-05-01'],undefined);api.billSetPaid(b,'2026-05-01',true,'2026-05-05');
 assert.equal(b.cashPaidDates['2026-05-01'],'2026-05-05');
 api.saveBillOccurrence(b,'2026-05-01',{amount:425,full:425,paymentDate:'2026-05-01',actualPaymentDate:'2026-05-04'});
 assert.equal(b.cashPaidDates['2026-05-01'],'2026-05-04');assert.equal(b.cashPaidDates['2026-05-08'],'2026-05-10');
 assert.throws(()=>api.billValidateDefinitionEdit(b,{...b,start:'2026-05-15'}),/protected/);
 assert.throws(()=>api.billValidateDefinitionEdit(b,{...b,category:'business'}),/protected/);
});
test('Shared bill must be paid in full; receipts already in balance count once',()=>{
 reset({bills:[bill('Rental',425,'2026-12-19'),bill('Verizon',153.86,'2026-12-19',{shared:true,fullAmount:438.92,reimbursements:{'2026-12-19':[{amount:285.06,date:'2026-12-18'}]}})]},745.73);
 let m=api.monthTarget();assert.equal(m.weekCoverage.billsGross,863.92);assert.equal(m.weekCoverage.billsGap,118.19);assert.equal(m.reserved,285.06);assert.equal(m.weekCoverage.usable,745.73);
 const w=api.weekModel();w.savingsLeft=518.52;assert.equal(api.periodCoverage(w).incomeNeeded,636.71);
});
test('Weekly floor overrides monthly average when early bills are larger',()=>{
 reset({bills:[bill('Rent',1000,'2026-12-19'),bill('Later',100,'2026-12-31')]});
 const m=api.monthTarget();assert.equal(m.weekNeeded,1000);assert.equal(m.daily,1000);assert.equal(m.timingGap.deadline,now);assert(m.timingGap.amount>0);
});
test('Receipt for future bill remains reserved for that bill',()=>{
 reset({bills:[bill('Rental',425,'2026-12-19'),bill('Next week phone',100,'2026-12-26',{shared:true,fullAmount:400,reimbursements:{'2026-12-26':[{amount:300,date:now}]}})]},500);
 let m=api.monthTarget();assert.equal(m.weekCoverage.usable,200);assert.equal(m.weekCoverage.billsGap,225);assert.equal(m.usable,500);assert.equal(m.incomeNeeded,325);
});
test('Received reimbursement reserves funds but only a manual adjustment changes the balance',()=>{
 const d=reset({bills:[bill('Phone',100,'2026-12-19',{shared:true,fullAmount:400})]},100);
 assert.equal(api.monthTarget().weekCoverage.incomeNeeded,300);
 d.bills[0].reimbursements={'2026-12-19':[{amount:150,date:now}]};
 assert.equal(api.availableFunds(),100);assert.equal(api.reservedReimbursements(),150);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,300);api.setManualFunds(250);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,150);
 d.bills[0].reimbursements['2026-12-19'][0].amount=200;assert.equal(api.availableFunds(),250);api.setManualFunds(300);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,100);
});
test('Paid shared bill releases reimbursement reserve; neither payment nor undo changes manual cash',()=>{
 const d=reset({bills:[bill('Phone',100,'2026-12-19',{shared:true,fullAmount:400,reimbursements:{'2026-12-19':[{amount:300,date:now}]}})]},500);
 const b=d.bills[0];b.paid['2026-12-19']=true;b.cashPaidDates={'2026-12-19':now};
 assert.equal(api.availableFunds(),500);assert.equal(api.reservedReimbursements(),0);assert.equal(api.monthTarget().weekCoverage.billsGross,0);
 delete b.paid['2026-12-19'];assert.equal(api.availableFunds(),500);assert.equal(api.reservedReimbursements(),300);
});
test('Overdue bills and actual estimate changes are reflected automatically',()=>{
 const d=reset({bills:[bill('Gas',50,'2026-12-01',{amountType:'variable'}),bill('Rent',425,'2026-12-19')]},50);
 assert.equal(api.monthTarget().weekCoverage.billsGap,425);
 d.bills[0].actual={'2026-12-01':85};assert.equal(api.monthTarget().weekCoverage.billsGap,460);
});
test('Records dated in the future are not income received today',()=>{
 const d=reset({incomes:[{date:'2026-12-20',amount:200}],bills:[bill('Rent',300,'2026-12-19')]},0);
 assert.equal(api.monthTarget().weekCoverage.incomeNeeded,300);assert.equal(api.weekModel().income,0);
 d.incomes[0].date=now;assert.equal(api.availableFunds(),0);assert.equal(api.weekModel().income,200);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,300);api.setManualFunds(200);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,100);
});
test('Savings contributions fulfill the original period target dollar-for-dollar',()=>{
 const d=reset({goals:[{target:1000,current:100,deadline:'2026-12-26',contributions:[{amount:100,date:now}]}]},0);
 const p=api.weekModel();assert.equal(p.contributed,100);assert.equal(p.savingsLeft,233.34);assert.equal(p.goal,333.34);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,233.34);
 d.goals[0].contributions.push({amount:100,date:now});d.goals[0].current+=100;
 assert.equal(api.availableFunds(),0);assert.equal(api.weekModel().savingsLeft,133.34);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,133.34);
});
test('Verizon example: saving $222.23 leaves $0 this week; manual balance update reconciles the bank outflow',()=>{
 const d=reset({bills:[bill('Rental',425,'2026-12-19'),bill('Verizon',153.86,'2026-12-19',{shared:true,fullAmount:438.92,reimbursements:{'2026-12-19':[{amount:285.06,date:'2026-12-18'}]}})],goals:[{name:'Goal',target:2000,current:0,deadline:'2027-01-13',contributions:[]}]},745.73);
 const before=api.monthTarget();assert.equal(before.weekCoverage.savingsLeft,222.23);assert.equal(before.weekCoverage.billsGap,118.19);assert.equal(before.weekCoverage.incomeNeeded,340.42);
 const g=d.goals[0];g.current=222.23;g.contributions.push({date:now,amount:222.23});
 assert.equal(api.availableFunds(),745.73);assert.equal(api.monthTarget().weekCoverage.savingsLeft,0);assert.equal(api.monthTarget().weekCoverage.billsGap,118.19);api.setManualFunds(523.50);const after=api.monthTarget();assert.equal(api.availableFunds(),523.5);assert.equal(after.weekCoverage.savingsLeft,0);assert.equal(after.weekCoverage.billsGap,340.42);assert.equal(after.weekCoverage.incomeNeeded,340.42);assert.equal(after.incomeNeeded,before.incomeNeeded);assert.equal(after.weekNeeded,before.weekNeeded);
 assert.equal(api.periodModel('daily').savingsLeft,0);assert.equal(api.periodModel('monthly').savingsLeft,Math.round((before.savingsLeft-222.23)*100)/100);
 context.window.renderPlanner();assert(api.plannerExplanations(api.monthTarget()).weekly[1].includes('Savings left: $0.00'));assert(nodes.get('#expensesList').innerHTML.includes('Savings goal remaining</small><strong>$0.00'));
 now='2026-12-19';assert.equal(api.weekModel().savingsLeft,0);assert.equal(api.periodModel('daily').savingsLeft,0);
 now='2026-12-21';assert.equal(api.weekModel().savingsLeft,518.52);
 g.current=0;g.contributions.pop();now='2026-12-18';assert.equal(api.weekModel().savingsLeft,222.23);assert.equal(api.availableFunds(),523.50);api.setManualFunds(745.73);
});
test('Partial savings contributions and undo change the remaining target by exactly the recorded amount',()=>{
 const d=reset({goals:[{target:2000,current:0,deadline:'2027-01-13',contributions:[]}]},500),g=d.goals[0];
 g.current=100;g.contributions.push({date:now,amount:100});assert.equal(api.weekModel().savingsLeft,122.23);
 now='2026-12-19';assert.equal(api.weekModel().savingsLeft,122.23);
 g.current=222.23;g.contributions.push({date:now,amount:122.23});assert.equal(api.weekModel().savingsLeft,0);
 g.current=100;g.contributions.pop();assert.equal(api.weekModel().savingsLeft,122.23);
});
test('Excess savings fulfill the period without generating a negative target or a new target',()=>{
 const d=reset({goals:[{target:2000,current:0,deadline:'2027-01-13',contributions:[]}]},1500),g=d.goals[0];
 g.current=1100;g.contributions.push({date:now,amount:1100});assert.equal(api.weekModel().savingsLeft,0);assert.equal(api.periodModel('monthly').savingsLeft,0);
 now='2026-12-21';assert.equal(api.weekModel().savingsLeft,0);assert.equal(api.periodModel('daily').savingsLeft,0);
 now='2027-01-04';assert(api.weekModel().savingsLeft>0);
});
test('Contributions apply to their own goal, not another goal',()=>{
 const d=reset({goals:[{target:2000,current:0,deadline:'2027-01-13',contributions:[]},{target:1000,current:0,deadline:'2027-01-13',contributions:[]}]},1000);
 assert.equal(api.weekModel().savingsLeft,333.35);
 d.goals[0].current=300;d.goals[0].contributions.push({date:now,amount:300});
 assert.equal(api.weekModel().savingsLeft,111.12);
});
test('Savings requirement in a week across month-end covers the remaining monthly goal',()=>{
 const d=reset({goals:[{target:2000,current:100,deadline:'2027-01-13',contributions:[{date:'2026-12-18',amount:100}]}]},1000);
 now='2026-12-31';assert(api.weekModel().savingsLeft>=api.periodModel('monthly').savingsLeft);
});
test('A week crossing month-end stays funded after its exact displayed target is contributed',()=>{
 const d=reset({goals:[{target:2000,current:1100,deadline:'2027-01-13',contributions:[{date:'2026-12-18',amount:1100}]}]},1500),g=d.goals[0];
 now='2026-12-31';const target=api.weekModel().savingsLeft;assert.equal(target,192.86);
 g.current+=target;g.contributions.push({date:now,amount:target});assert.equal(api.weekModel().savingsLeft,0);
 now='2027-01-01';assert.equal(api.weekModel().savingsLeft,0);assert.equal(api.periodModel('daily').savingsLeft,0);
});
test('Future contribution records do not satisfy today’s savings target',()=>{
 reset({goals:[{target:2000,current:222.23,deadline:'2027-01-13',contributions:[{date:'2026-12-19',amount:222.23}]}]},1000);
 assert.equal(api.weekModel().savingsLeft,222.23);assert.equal(api.availableFunds(),1000);
});
test('Overdue savings goal is entirely due now',()=>{
 reset({goals:[{target:250,current:100,deadline:'2026-12-17'}]});
 assert.equal(api.monthTarget().weekCoverage.savingsLeft,150);
});
test('No workdays remaining still exposes an actual shortage',()=>{
 reset({bills:[bill('Rental',425,'2026-12-19')],workWeek:[0,1,2,3],workDateOverrides:{'2026-12-18':false,'2026-12-19':false,'2026-12-20':false}});
 const m=api.monthTarget();assert.equal(m.weekDays,0);assert.equal(m.weekNeeded,425);assert(m.timingGap);
});
test('Week spanning month boundary includes next-month bills',()=>{
 reset({bills:[bill('January rent',500,'2027-01-02')]});now='2026-12-31';
 const m=api.monthTarget();assert.equal(m.incomeNeeded,0);assert.equal(m.weekNeeded,500);assert.equal(m.weekDays,4);
});
test('Cents and available funds are calculated without binary rounding drift',()=>{
 reset({bills:[bill('a',0.1,'2026-12-18'),bill('b',0.2,'2026-12-18')]},0.3);
 assert.equal(api.monthTarget().weekCoverage.billsGross,0.3);assert.equal(api.monthTarget().weekNeeded,0);
});
test('Payoff projection and unmet card minimum included once',()=>{
 reset({cards:[{id:'a',name:'Card',balance:1000,transactions:[{type:'payment',date:now,amount:20}],cycle:{due:new MockDate('2026-12-19T12:00:00'),remaining:100,satisfied:false}}]});
 context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:'2026-12-19',payment:60}];
 let w=api.weekModel();assert.equal(w.categories.debt,100);assert.equal(api.periodCoverage(w).billsGross,100);
 context.window.payoffMinimumSchedule[0].payment=100;assert.equal(api.monthTarget().weekCoverage.billsGross,100);
});
test('Unpaid reimbursed bill survives schedule edit and does not leave cash permanently reserved',()=>{
 reset({bills:[bill('Phone',100,'2027-01-19',{shared:true,fullAmount:400,frequency:'monthly',reimbursements:{'2026-12-19':[{date:now,amount:300}]}})]},300);
 assert.equal(api.monthTarget().weekCoverage.billsGross,400);assert.equal(api.monthTarget().weekCoverage.incomeNeeded,100);
});
test('Planner and dashboard display the same weekly target and overdue obligations',()=>{
 reset({bills:[bill('Past due',51,'2026-12-10'),bill('Rent',425,'2026-12-19')]},100);
 context.window.renderPlanner();
 assert(nodes.get('#plannerSummary').innerHTML.includes('$376.00'));
 assert(nodes.get('#dashboardFinance').innerHTML.includes('$376.00'));
 assert(nodes.get('#expensesList').innerHTML.includes('Overdue before this period'));
 assert(nodes.get('#expensesList').innerHTML.includes('Past due'));
});
test('Fallback payoff budget cannot omit a minimum due before the first planned payment',()=>{
 reset({cards:[{id:'c',name:'Card',balance:1000,cycle:{due:new MockDate('2026-12-19T12:00:00'),remaining:100,satisfied:false}}]});
 vals['#firstPaymentDate']='2026-12-21';assert.equal(api.periodCoverage(api.weekModel()).billsGross,100);assert.equal(api.monthTarget().weekCoverage.billsGross,100);vals['#firstPaymentDate']='2026-12-18';
});
function editOccurrence(b,key,paymentDate,amount,options={}){
 api.saveBillOccurrence(b,key,{paymentDate,amount,full:amount,futureAmount:false,futureDate:false,...options});
}
test('Reschedule only the missed Monday rental to Friday, preserving next Monday and cash balance',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly'});
 reset({bills:[b]},523.50);
 editOccurrence(b,'2026-12-14','2026-12-18',425);
 assert.equal(api.billRows('2026-12-14','2026-12-14').length,0);
 assert.equal(api.billRows('2026-12-18','2026-12-18')[0].occurrenceDate,'2026-12-14');
 assert.equal(api.billRows('2026-12-21','2026-12-21').length,1);
 assert.equal(api.availableFunds(),523.5);
 api.billSetPaid(b,'2026-12-14',true,'2026-12-18');
 assert.equal(api.availableFunds(),523.5);
 assert.equal(api.billRows('2026-12-18','2026-12-18')[0].paid,true);
 api.billSetPaid(b,'2026-12-14',false);
 assert.equal(api.availableFunds(),523.5);assert.equal(api.billRows('2026-12-18','2026-12-18')[0].paid,false);
});
test('Move Monday Dec 21 and following rentals to Thursdays without changing earlier payments',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly',paid:{'2026-12-14':true},actual:{'2026-12-14':425}});
 reset({bills:[b]},523.5);
 editOccurrence(b,'2026-12-21','2026-12-24',425,{futureDate:true});
 assert.equal(api.billRows('2026-12-14','2026-12-14')[0].paid,true);
 assert.equal(api.billRows('2026-12-21','2026-12-21').length,0);
 assert.equal(api.billRows('2026-12-24','2026-12-24')[0].occurrenceDate,'2026-12-21');
 assert.equal(api.billRows('2026-12-31','2026-12-31')[0].occurrenceDate,'2026-12-28');
 assert.equal(api.billRows('2027-01-07','2027-01-07')[0].occurrenceDate,'2027-01-04');
 assert.equal(api.availableFunds(),523.5);
});
test('Update one amount or future amounts independently without modifying past amounts',()=>{
 const b=bill('Rental',425,'2026-12-07',{frequency:'weekly',paid:{'2026-12-07':true}});
 reset({bills:[b]},1000);
 editOccurrence(b,'2026-12-14','2026-12-14',390);
 assert.equal(api.billAmount(b,'2026-12-14'),390);assert.equal(api.billAmount(b,'2026-12-21'),425);
 editOccurrence(b,'2026-12-21','2026-12-21',450,{futureAmount:true});
 assert.equal(api.billAmount(b,'2026-12-07'),425);assert.equal(api.billAmount(b,'2026-12-14'),390);assert.equal(api.billAmount(b,'2026-12-21'),450);assert.equal(api.billAmount(b,'2026-12-28'),450);
 assert.equal(b.amount,425);assert.equal(api.availableFunds(),1000);
 editOccurrence(b,'2026-12-28','2026-12-28',400,{futureAmount:true});assert.equal(api.billAmount(b,'2026-12-21'),450);assert.equal(api.billAmount(b,'2027-01-04'),400);
});
test('Rescheduling across a month removes the original obligation and counts the new date once',()=>{
 const b=bill('Rent',500,'2026-12-31',{frequency:'monthly'});
 reset({bills:[b]},1000);
 editOccurrence(b,'2026-12-31','2027-01-03',500);
 assert.equal(api.billRows('2026-12-01','2026-12-31').length,0);
 assert.equal(api.monthTarget().remaining,0);
 assert.equal(api.billRows('2027-01-01','2027-01-31').length,2);
 now='2027-01-01';assert.equal(api.weekModel().rows.filter(x=>x.b===b).length,1);assert.equal(api.monthTarget().remaining,1000);
});
test('Monthly future date change keeps the new day of month and clamps short months',()=>{
 const b=bill('Rent',500,'2026-12-31',{frequency:'monthly'});
 reset({bills:[b]});editOccurrence(b,'2026-12-31','2027-01-30',500,{futureDate:true});
 assert.equal(api.billRows('2027-01-30','2027-01-30').length,1);
 assert.equal(api.billRows('2027-02-28','2027-02-28').length,1);
 assert.equal(api.billRows('2027-03-30','2027-03-30').length,1);
 assert.equal(api.billRows('2027-03-31','2027-03-31').length,0);
});
test('Moving a future original date backward is included in the correct current period',()=>{
 const b=bill('Rent',500,'2026-12-31',{frequency:'monthly'});
 reset({bills:[b]});editOccurrence(b,'2026-12-31','2026-12-18',500,{futureDate:true});
 assert.equal(api.weekModel().rows[0].date,'2026-12-18');assert.equal(api.weekModel().rows[0].occurrenceDate,'2026-12-31');
 assert.equal(api.monthTarget().weekCoverage.billsGross,500);
});
test('Two occurrences on the same rescheduled date keep independent amounts and paid status',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly'});
 reset({bills:[b]},1000);editOccurrence(b,'2026-12-14','2026-12-21',390);
 const rows=api.billRows('2026-12-21','2026-12-21');assert.equal(rows.length,2);assert.deepEqual(Array.from(rows,x=>x.amount),[390,425]);
 api.billSetPaid(b,'2026-12-14',true,'2026-12-18');assert.equal(api.availableFunds(),1000);
 assert.equal(api.billRows('2026-12-21','2026-12-21').filter(x=>x.paid).length,1);
});
test('Shared reimbursement stays attached to a moved occurrence and future amount changes preserve it',()=>{
 const b=bill('Phone',100,'2026-12-18',{frequency:'weekly',shared:true,fullAmount:400,reimbursements:{'2026-12-25':[{date:'2026-12-18',amount:300}]}});
 reset({bills:[b]},500);
 editOccurrence(b,'2026-12-18','2026-12-18',110,{full:410,futureAmount:true});
 assert.equal(api.billFullAmount(b,'2026-12-25'),400);assert.equal(api.billAmount(b,'2026-12-25'),100);
 assert.equal(api.billFullAmount(b,'2027-01-01'),410);assert.equal(api.billAmount(b,'2027-01-01'),110);
 editOccurrence(b,'2026-12-25','2026-12-20',100,{full:400});
 assert.equal(api.reservedReimbursements(),300);assert.equal(api.monthTarget().weekCoverage.billsGross,810);
 api.billSetPaid(b,'2026-12-25',true,'2026-12-18');assert.equal(api.availableFunds(),500);assert.equal(api.reservedReimbursements(),0);
});
test('Editing a paid occurrence date preserves its original cash payment date and ledger',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly',actual:{'2026-12-14':425},paid:{'2026-12-14':true},paidDates:{'2026-12-14':'2026-12-14'}});
 reset({bills:[b]},1000);editOccurrence(b,'2026-12-14','2026-12-22',425);
 assert.equal(api.availableFunds(),1000);assert.equal(b.cashPaidDates['2026-12-14'],'2026-12-14');
 assert.equal(api.billRows('2026-12-14','2026-12-14').length,0);assert.equal(api.billRows('2026-12-22','2026-12-22')[0].paid,true);
});
test('Payment changes survive data reload and invalid changes leave the bill untouched',()=>{
 const b=bill('Shared',100,'2026-12-18',{frequency:'weekly',shared:true,fullAmount:400,reimbursements:{'2026-12-18':[{date:'2026-12-18',amount:300}]}});
 const d=reset({bills:[b]},500),original=JSON.stringify(b);
 assert.throws(()=>editOccurrence(b,'2026-12-18','2026-12-20',100,{full:200,futureAmount:true,futureDate:true}));assert.equal(JSON.stringify(b),original);
 editOccurrence(b,'2026-12-18','2026-12-20',110,{full:410,futureAmount:true,futureDate:true});
 context.data=JSON.parse(JSON.stringify(d));assert.equal(api.billRows('2026-12-20','2026-12-20')[0].amount,110);
 assert.equal(api.billRows('2026-12-27','2026-12-27')[0].amount,110);assert.equal(api.reservedReimbursements(),300);
});
test('Legacy confirmed rental amount on a retired Monday does not create a duplicate Tuesday bill',()=>{
 const b=bill('Limousine Car Rental',425,'2026-12-15',{frequency:'weekly',amountType:'variable',actual:{'2026-12-14':390},fullActual:{'2026-12-14':390}});
 reset({bills:[b]},523.50);
 const rows=api.billRows('2026-12-14','2026-12-20');
 assert.equal(rows.length,1);assert.equal(rows[0].date,'2026-12-15');assert.equal(rows[0].estimated,true);
 assert.equal(api.monthTarget().weekCoverage.billsGross,425);
 assert.equal(api.billRows('2026-12-01','2026-12-31').length,3);
 assert.equal(b.actual['2026-12-14'],390);assert.equal(b.fullActual['2026-12-14'],390);
});
test('Actual amount override on the active schedule still counts, and paid or rescheduled old dates survive',()=>{
 const b=bill('Rental',425,'2026-12-15',{frequency:'weekly',amountType:'variable',actual:{'2026-12-08':410,'2026-12-14':390,'2026-12-15':400,'2026-12-01':380},paid:{'2026-12-08':true},paymentDates:{'2026-12-01':'2026-12-18'}});
 reset({bills:[b]},1000);
 const rows=api.billRows('2026-12-01','2026-12-20');
 assert.deepEqual(Array.from(rows,x=>[x.date,x.amount,x.paid]),[['2026-12-08',410,true],['2026-12-15',400,false],['2026-12-18',380,false]]);
 assert.equal(api.monthTarget().weekCoverage.billsGross,780);
});
test('Separate bills with the same name are never merged',()=>{
 reset({bills:[bill('Rental',425,'2026-12-15',{id:'a'}),bill('Rental',390,'2026-12-15',{id:'b'})]});
 assert.equal(api.billRows('2026-12-14','2026-12-20').length,2);assert.equal(api.monthTarget().weekCoverage.billsGross,815);
});
test('A schedule-only edit cannot change thousands of dollars in historical paid rental cash',()=>{
 const b=bill('Limousine Car Rental',425,'2026-06-19',{frequency:'weekly',amountType:'variable'});
 reset({bills:[b]},523.50);
 const keys=api.billRows('2026-06-19','2026-12-11').map(x=>x.occurrenceDate);
 for(const k of keys)b.paid[k]=true; // historical data without per-payment amounts
 api.setManualFunds(523.50);
 const before=api.cashLedger(),paid=JSON.stringify(b.paid),start=b.start;
 assert(before<-10000);
 editOccurrence(b,'2026-12-18','2026-12-19',390,{futureAmount:true,futureDate:true});
 assert.equal(api.cashLedger(),before);assert.equal(api.availableFunds(),523.50);
 assert.equal(JSON.stringify(b.paid),paid);assert.equal(b.start,start);assert.equal(b.amount,425);
 assert.equal(api.billRows('2026-12-18','2026-12-20').length,1);assert.equal(api.billRows('2026-12-19','2026-12-19')[0].amount,390);
 assert.equal(api.billRows('2026-12-26','2026-12-26')[0].amount,390);
 assert.equal(Object.keys(b.cashPaidAmounts).length,keys.length);
});
test('Previously saved paid date is displayed instead of the original recurrence key',()=>{
 const b=bill('Rental',425,'2026-12-14',{paid:{'2026-12-14':true},paidDates:{'2026-12-14':'2026-12-18'}});
 reset({bills:[b]},523.50);
 assert.equal(api.billRows('2026-12-14','2026-12-14').length,0);const row=api.billRows('2026-12-18','2026-12-18')[0];assert.equal(row.date,'2026-12-18');
 assert.equal(api.cashLedger('2026-12-17'),0);assert.equal(api.cashLedger('2026-12-18'),-425);
 const previous=api.availableFunds();
 editOccurrence(b,'2026-12-14','2026-12-20',425);
 assert.equal(api.availableFunds(),previous);assert.equal(b.cashPaidDates['2026-12-14'],'2026-12-18');
 assert.equal(api.billRows('2026-12-20','2026-12-20')[0].paid,true);
});
test('A corrected paid amount changes only historical ledger; manual cash never changes',()=>{
 const b=bill('Rental',425,'2026-12-07',{frequency:'weekly'});
 reset({bills:[b]},1000);
 api.billSetPaid(b,'2026-12-07',true,'2026-12-07');api.billSetPaid(b,'2026-12-14',true,'2026-12-14');
 assert.equal(api.availableFunds(),1000);assert.equal(api.cashLedger(),-850);
 editOccurrence(b,'2026-12-14','2026-12-18',390,{futureDate:true,futureAmount:true});
 assert.equal(api.availableFunds(),1000);assert.equal(api.cashLedger(),-815);
 assert.equal(b.cashPaidAmounts['2026-12-07'],425);assert.equal(b.cashPaidAmounts['2026-12-14'],390);
 assert.equal(b.cashPaidDates['2026-12-14'],'2026-12-14');
 assert.equal(api.billRows('2026-12-25','2026-12-25')[0].amount,390);
 api.billSetPaid(b,'2026-12-14',true,'2026-12-18');assert.equal(api.availableFunds(),1000);assert.equal(api.cashLedger(),-815);
});
test('Balance calculation details reconcile with net cash without mutating financial data',()=>{
 const b=bill('Phone',100,'2026-12-18',{shared:true,fullAmount:400,paid:{'2026-12-18':true},reimbursements:{'2026-12-18':[{amount:300,date:now}]}});
 const d=reset({bills:[b],incomes:[{amount:100,date:now}],goals:[{target:200,current:50,deadline:'2027-01-13',contributions:[{amount:50,date:now}]}],cards:[{id:'c',balance:100,transactions:[{type:'payment',amount:25,date:now}]}]},100);
 const before=JSON.stringify(d),l=api.cashLedgerBreakdown();
 assert.equal(l.income,100);assert.equal(l.reimbursements,300);assert.equal(l.billPayments,400);assert.equal(l.cardPayments,25);assert.equal(l.savings,50);assert.equal(l.net,-75);
 assert.equal(api.availableFunds(),100);assert.equal(JSON.stringify(d),before);
});
test('Future amount change does not revive the matching legacy planner expense',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly'});
 reset({bills:[b],expenses:[{name:'Rental',amount:425,frequency:'weekly'}]},500);
 assert.equal(api.weekModel().legacyTotal,0);
 editOccurrence(b,'2026-12-14','2026-12-18',390,{futureAmount:true});
 assert.equal(api.weekModel().legacyTotal,0);assert.equal(api.availableFunds(),500);
});
test('An older generated identity-date override never masks a manually saved paid date',()=>{
 const b=bill('Limousine Car Rental',425,'2026-11-27',{frequency:'weekly',paid:{'2026-11-27':true},paidDates:{'2026-11-27':'2026-11-30'},paymentDates:{'2026-11-27':'2026-11-27'},cashPaidDates:{'2026-11-27':'2026-11-29'},actual:{'2026-11-27':425}});
 reset({bills:[b]},523.50);
 const before=JSON.stringify(b);assert.equal(api.billRows('2026-11-27','2026-11-27').length,0);
 const row=api.billRows('2026-11-30','2026-11-30')[0];assert.equal(row.date,'2026-11-30');assert.equal(row.paid,true);assert.equal(row.amount,425);
 assert.equal(api.cashLedger('2026-11-28'),0);assert.equal(api.cashLedger('2026-11-29'),-425);
 assert.equal(JSON.stringify(b),before);assert.equal(api.availableFunds(),523.50);
 editOccurrence(b,'2026-12-18','2026-12-19',450,{futureDate:true,futureAmount:true});
 assert.equal(api.billRows('2026-11-30','2026-11-30')[0].date,'2026-11-30');assert.equal(api.availableFunds(),523.50);
 api.billSetPaid(b,'2026-11-27',false);
 assert.equal(api.billRows('2026-11-30','2026-11-30')[0].paid,false);
 assert.equal(api.availableFunds(),523.50);
});
test('A manually changed paid date persists through save, reload and future schedule changes',()=>{
 const b=bill('Rental',425,'2026-11-27',{frequency:'weekly',paid:{'2026-11-27':true},paidDates:{'2026-11-27':'2026-11-27'}});
 const d=reset({bills:[b]},523.50);
 editOccurrence(b,'2026-11-27','2026-11-29',425);
 assert.equal(b.paidDates['2026-11-27'],'2026-11-29');assert.equal(b.paymentDates['2026-11-27'],'2026-11-29');
 context.data=JSON.parse(JSON.stringify(d));const r=context.data.bills[0];
 editOccurrence(r,'2026-12-18','2026-12-20',425,{futureDate:true});
 assert.equal(api.billRows('2026-11-29','2026-11-29')[0].date,'2026-11-29');
 assert.equal(api.cashLedger('2026-11-27'),-425);assert.equal(api.availableFunds(),523.50);
});
test('Legacy offset migration preserves the exact previously displayed balance and the last adjustment date',()=>{
 const d=reset({incomes:[{amount:3066.95,date:now}],bills:[bill('Historical expenses',14354.60,'2026-12-01',{paid:{'2026-12-01':true}}),bill('Shared phone',153.86,'2026-12-20',{shared:true,fullAmount:438.92,reimbursements:{'2026-12-20':[{amount:285.06,date:now}]}})],cards:[{transactions:[{type:'payment',amount:1584.81,date:now}]}],goals:[{contributions:[{amount:222.23,date:now}]}]});
 d.fundsBalance={offset:13333.13,date:'2026-12-15'};
 assert.equal(api.manualFundsRecord(d).manualAmount,523.50);
 d.fundsBalance=api.manualFundsRecord(d);assert.equal(d.fundsBalance.date,'2026-12-15');assert.equal(api.availableFunds(),523.50);assert.equal('offset' in d.fundsBalance,false);
 d.incomes.push({amount:1000,date:now});d.bills[0].actual={'2026-12-01':14000};
 assert.equal(api.manualFundsRecord(d).manualAmount,523.50);
 context.data=JSON.parse(JSON.stringify(d));assert.equal(api.availableFunds(),523.50);
 now='2026-12-19';assert.equal(api.availableFunds(),523.50);
});
test('Only a valid manual balance entry changes the amount or its last update date',()=>{
 const d=reset({},523.50);now='2026-12-19';assert.equal(api.setManualFunds(''),false);assert.equal(api.setManualFunds('bad'),false);assert.equal(api.setManualFunds(null),false);assert.equal(d.fundsBalance.date,'2026-12-18');assert.equal(api.availableFunds(),523.50);
 assert.equal(api.setManualFunds('0'),true);assert.equal(api.availableFunds(),0);assert.equal(d.fundsBalance.date,now);
 assert.equal(api.setManualFunds('-25.75'),true);assert.equal(api.availableFunds(),-25.75);
 assert.equal(api.setManualFunds('987.65'),true);assert.equal(api.availableFunds(),987.65);
});
test('All recorded activity and calendar changes preserve the manually entered balance',()=>{
 const b=bill('Rental',425,'2026-12-14',{frequency:'weekly'});
 const d=reset({bills:[b],goals:[{target:2000,current:0,deadline:'2027-01-13',contributions:[]}]},523.50);
 const old=JSON.stringify(d.fundsBalance);
 d.incomes.push({date:now,amount:500});
 editOccurrence(b,'2026-12-14','2026-12-19',390,{futureDate:true,futureAmount:true});
 api.billSetPaid(b,'2026-12-14',true,now);
 d.bills.push(bill('Shared',100,'2026-12-20',{shared:true,fullAmount:300,reimbursements:{'2026-12-20':[{date:now,amount:200}]}}));
 d.cards.push({transactions:[{type:'payment',date:now,amount:100}]});
 d.goals[0].current=222.23;d.goals[0].contributions.push({amount:222.23,date:now});
 assert.equal(api.availableFunds(),523.50);assert.equal(api.reservedReimbursements(),200);
 api.billSetPaid(b,'2026-12-14',false);d.incomes=[];d.cards=[];d.goals[0].contributions=[];d.goals[0].current=0;
 now='2026-12-20';assert.equal(api.availableFunds(),523.50);assert.equal(JSON.stringify(d.fundsBalance),old);
});
test('Unset funds stay unset until manually entered; legacy and new records survive normalization',()=>{
 const d=reset({},0);d.fundsBalance=null;assert.equal(api.manualFundsRecord(d),null);assert.equal(api.availableFunds(),null);
 d.incomes.push({date:now,amount:200});assert.equal(api.availableFunds(),null);
 // Exercise the real app3 normalizer, which runs on local load, import and cloud sync.
 const sync=fs.readFileSync('app3.js','utf8');context.uid=()=> 'generated';vm.runInContext(sync.slice(sync.indexOf('function validateFinancialData('),sync.indexOf('function changed(){')),context);
 d.fundsBalance={offset:323.50,date:now};assert.equal(vm.runInContext('normalize()',context),true);
 assert.equal(api.availableFunds(),523.50);
 context.data.incomes.push({date:now,amount:400});assert.equal(vm.runInContext('normalize()',context),false);assert.equal(api.availableFunds(),523.50);
 assert.equal(context.data.fundsBalance.date,now);
});
test('All seven grouped planner values have an accessible information button; explanation is on demand',()=>{
 reset({},523.50);context.window.renderPlanner();const html=nodes.get('#plannerSummary').innerHTML;
 assert.equal((html.match(/data-planner-info=/g)||[]).length,7);assert.equal((html.match(/<section class="planner-column planner-overview-group/g)||[]).length,2);
 const sections=['Monthly overview','Income targets'];assert(sections.every(t=>html.includes('<h3>'+t+'</h3>')));assert.equal((html.match(/class="planner-metric-edit"/g)||[]).length,2);
 assert(!html.includes('Last updated'));assert(!html.includes('planner-target-detail'));assert(!html.includes('The exact bank balance you enter manually'));assert.equal((html.match(/<small>/g)||[]).length,7);assert.equal((html.match(/<strong>/g)||[]).length,7);assert.equal(typeof nodes.get('#adjustFunds').onclick,'function');assert.equal(typeof nodes.get('#manageWorkSchedule').onclick,'function');
 const dialog={showModal(){this.open=true}};nodes.set('#plannerInfoDialog',dialog);
 api.openPlannerInfo('funds',api.monthTarget());assert.equal(dialog.open,true);
 assert.equal(nodes.get('#plannerInfoTitle').textContent,'Available funds');
 assert(nodes.get('#plannerInfoText').textContent.includes('Recording income, bills, reimbursements or savings does not change it'));assert(nodes.get('#plannerInfoText').textContent.includes('Last updated 2026-12-18'));
 assert.equal(nodes.get('.planner-target-note').hidden,true);
});
test('Planner cards show title and value only; all operational details remain in information dialogs',()=>{
 reset({bills:[bill('Rent',1000,'2026-12-18'),bill('Phone',100,'2026-12-20',{shared:true,fullAmount:400,reimbursements:{'2026-12-20':[{amount:300,date:now}]}})]},523.50);
 const m=api.monthTarget();assert(m.timingGap);context.window.renderPlanner();
 const html=nodes.get('#plannerSummary').innerHTML;
 for(const detail of ['Reserved ','Unreserved ','Last updated','Others’ share','workdays left','Bills gap','Savings left','Monday – Sunday','schedule-card-icon'])assert(!html.includes(detail),detail);
 const help=api.plannerExplanations(m);assert(help.work[1].includes('Monday – Sunday'));assert(help.funds[1].includes('Reserved: $300.00'));assert(help.daily[1].includes('3 workdays'));assert(help.weekly[1].includes('Bills gap:'));assert(help.weekly[1].includes('Funding deadline passed'));
 assert.equal(nodes.get('.planner-target-note').hidden,true);
 assert.equal(api.availableFunds(),523.50);
});
test('Shift re-saved December rental replaces already saved future unpaid overrides, preserves records',()=>{
 const b=bill('Rental',425,'2026-12-01',{frequency:'weekly',paid:{'2026-12-08':true,'2027-01-12':true},actual:{'2026-12-08':400,'2026-12-22':390,'2027-01-12':375},paymentDates:{'2026-12-08':'2026-12-09','2026-12-15':'2026-12-21','2026-12-22':'2026-12-22','2026-12-29':'2026-12-30','2027-01-12':'2027-01-13','2026-12-20':'2026-12-20'},paidDates:{'2026-12-08':'2026-12-09','2027-01-12':'2027-01-13'},cashPaidDates:{'2026-12-08':'2026-12-08','2027-01-12':'2026-12-18'},cashPaidAmounts:{'2026-12-08':400,'2027-01-12':375},recurringDates:{'2026-12-15':'2026-12-21'}});
 reset({bills:[b]},523.5);
 const paid=JSON.stringify(b.paid),dates=JSON.stringify(b.cashPaidDates),amounts=JSON.stringify(b.cashPaidAmounts);
 editOccurrence(b,'2026-12-15','2026-12-21',425,{futureDate:true});
 assert.deepEqual(Array.from(api.billRows('2026-12-21','2027-01-11'),r=>[r.occurrenceDate,r.date,r.amount]),[['2026-12-15','2026-12-21',425],['2026-12-22','2026-12-28',390],['2026-12-29','2027-01-04',425],['2027-01-05','2027-01-11',425]]);
 assert.equal(api.billScheduledDate(b,'2026-12-08'),'2026-12-09');assert.equal(api.billScheduledDate(b,'2027-01-12'),'2027-01-13');
 assert.equal(JSON.stringify(b.paid),paid);assert.equal(JSON.stringify(b.cashPaidDates),dates);assert.equal(JSON.stringify(b.cashPaidAmounts),amounts);
 assert.equal(b.paymentDates['2026-12-20'],'2026-12-20');assert.equal(b.start,'2026-12-01');assert.equal(api.availableFunds(),523.5);
 const saved=JSON.parse(JSON.stringify(b));reset({bills:[saved]},523.5);
 assert.equal(api.billRows('2026-12-28','2026-12-28')[0].amount,390);
 assert.equal(api.billRows('2026-12-22','2026-12-22').length,0);
});
test('Single occurrence edit does not clear other unpaid overrides',()=>{
 const b=bill('Rental',425,'2026-12-01',{frequency:'weekly',paymentDates:{'2026-12-22':'2026-12-23'}});
 reset({bills:[b]});editOccurrence(b,'2026-12-15','2026-12-21',425);
 assert.equal(api.billScheduledDate(b,'2026-12-22'),'2026-12-23');
});
test('All previously excluded bills are included, including overdue and legacy duplicate matching',()=>{
 const a=bill('Rental',425,'2026-12-18',{includePlanner:false,frequency:'monthly'}),b=bill('Old',100,'2026-11-18',{includePlanner:false}),c=bill('Shared',50,'2026-12-19',{includePlanner:false,shared:true,fullAmount:200});
 reset({bills:[a,b,c],expenses:[{name:'Rental',amount:425,frequency:'monthly'}]});
 const m=api.periodModel('weekly');assert.equal(m.rows.filter(r=>r.b===a).length,1);assert.equal(m.overdue.filter(r=>r.b===b).length,1);assert.equal(m.rows.filter(r=>r.b===c).length,1);
 assert.equal(m.legacyTotal,0);assert.equal(api.periodCoverage(m).billsGross,725);
});
test('Recurring amount applies to previously confirmed unpaid overrides, never paid or retired records',()=>{
 const b=bill('Rental',425,'2026-12-04',{frequency:'weekly',paid:{'2026-12-04':true,'2026-12-25':true},actual:{'2026-12-04':375,'2026-12-18':410,'2026-12-25':390,'2027-01-01':500,'2027-01-02':123},fullActual:{'2027-01-01':500},cashPaidDates:{'2026-12-04':'2026-12-04','2026-12-25':'2026-12-18'},cashPaidAmounts:{'2026-12-04':375,'2026-12-25':390}});
 reset({bills:[b]});
 editOccurrence(b,'2026-12-18','2026-12-18',450,{futureAmount:true});
 assert.equal(api.billAmount(b,'2026-12-04'),375);assert.equal(api.billAmount(b,'2026-12-25'),390);assert.equal(api.billAmount(b,'2027-01-01'),450);assert.equal(api.billFullAmount(b,'2027-01-01'),450);assert.equal(b.actual['2027-01-02'],123);assert.equal(b.cashPaidDates['2026-12-25'],'2026-12-18');
 assert.equal(api.billAmount(b,'2027-01-08'),450);
});
test('Definition due date changes upcoming unpaid recurrence and preserves historical due and cash dates',()=>{
 const b=bill('Rental',425,'2026-12-04',{frequency:'weekly',paid:{'2026-12-04':true,'2026-12-11':true,'2026-12-25':true},paidDates:{'2026-12-04':'2026-12-05','2026-12-11':'2026-12-11','2026-12-25':'2026-12-25'},cashPaidDates:{'2026-12-04':'2026-12-06','2026-12-11':'2026-12-11','2026-12-25':'2026-12-18'},cashPaidAmounts:{'2026-12-04':425,'2026-12-11':425,'2026-12-25':425},paymentDates:{'2027-01-01':'2027-01-02'}});
 reset({bills:[b]});const selection=api.billDefinitionDue(b);assert.equal(selection.key,'2026-12-18');assert.equal(selection.date,'2026-12-18');
 api.billSetDefinitionDue(b,selection,'2026-12-21');
 assert.equal(b.start,'2026-12-04');assert.equal(api.billScheduledDate(b,'2026-12-18'),'2026-12-21');assert.equal(api.billScheduledDate(b,'2027-01-01'),'2027-01-04');
 assert.equal(api.billScheduledDate(b,'2026-12-04'),'2026-12-05');assert.equal(api.billScheduledDate(b,'2026-12-25'),'2026-12-25');assert.equal(b.cashPaidDates['2026-12-25'],'2026-12-18');
});
test('One-time unpaid date changes preserve key; paid one-time date is protected',()=>{
 const b=bill('One-time',50,'2026-12-01');reset({bills:[b]});const sel=api.billDefinitionDue(b);assert.equal(sel.editable,true);
 api.billSetDefinitionDue(b,sel,'2026-12-20');assert.equal(api.billRows('2026-12-20','2026-12-20')[0].occurrenceDate,'2026-12-01');api.billSetPaid(b,'2026-12-01',true,now);
 assert.equal(api.billDefinitionDue(b).editable,false);assert.throws(()=>api.billSetDefinitionDue(b,api.billDefinitionDue(b),'2026-12-21'),/paid/i);
});
test('Info windows use current monthly and weekly workday counts, including singular and zero',()=>{
 const d=reset({bills:[bill('Rent',1000,'2026-12-18')]});d.workDateOverrides={'2026-12-19':false,'2026-12-20':false};
 let m=api.monthTarget(),h=api.plannerExplanations(m);
 assert.equal(m.weekDays,1);assert(h.income[1].includes(m.monthDays+' workdays left this month'));assert(h.daily[1].includes('÷ 1 workday ='));assert(h.weekly[1].includes('1 workday left this week'));
 d.workDateOverrides[now]=false;m=api.monthTarget();h=api.plannerExplanations(m);
 assert.equal(m.weekDays,0);assert(h.daily[1].includes('no workdays left this week'));assert(h.daily[1].includes('needed now'));assert(h.weekly[1].includes('0 workdays left this week'));
 api.openPlannerInfo('income',m);assert(nodes.get('#plannerInfoText').textContent.includes(m.monthDays+' workdays left this month'));
 context.window.renderPlanner();const html=nodes.get('#plannerSummary').innerHTML;assert(!html.includes('workdays left'));assert.equal((html.match(/<strong>/g)||[]).length,7);
 for(const [,text] of Object.values(h))assert(text.length<350);
});
test('Grouped planner uses stacked sections, centered controls, a narrow layout and full-width desktop columns',()=>{
 const html=fs.readFileSync('index.html','utf8'),css=html.match(/<style id="planner-grouped-v184">([\s\S]*?)<\/style>/)?.[1];
 assert(css);assert(html.includes('id="plannerSummary" class="planner-grouped-summary"'));assert(css.includes('grid-template-columns:minmax(0,1fr)!important'));assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));assert(css.includes('align-items:center'));assert(css.includes('@container income-planner (max-width:310px)'));assert(css.includes('width:32px!important;height:32px!important'));assert(css.includes('@container income-planner (min-width:1050px)'));assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))!important'));assert(html.includes('white-space:pre-line'));assert(!css.includes('position:absolute'));
});
test('Planner groups share equal height, aligned footers and consistent value typography at all widths',()=>{
 const html=fs.readFileSync('index.html','utf8'),css=html.match(/<style id="planner-grouped-v184">([\s\S]*?)<\/style>/)[1],base=css.split('@container income-planner (min-width:1050px)')[0];
 assert(base.includes('align-items:stretch;grid-auto-rows:1fr'));assert(base.includes('min-height:230px'));
 assert(base.includes(':is(.planner-metric-income,.planner-metric-work){flex:0 0 56px;min-height:56px;height:56px;box-sizing:border-box;margin-top:auto'));
 assert(base.includes('.planner-overview-targets .planner-target-pair{flex:1;align-items:center}'));
 const valueRules=[...css.matchAll(/[^{}]*strong[^{}]*\{([^{}]*)\}/g)].map(m=>m[1]);
 assert.equal(valueRules.filter(r=>r.includes('font-size:')).length,1);
 assert.equal(valueRules.filter(r=>r.includes('font-weight:')).length,1);
 assert(css.includes('font-size:clamp(15px,4.6cqi,18px)!important;font-weight:700!important;font-family:inherit!important;letter-spacing:normal!important'));
 assert(!css.includes('font-size:22px!important'));
});
test('Dashboard monthly activity uses actual recorded cash dates, shared full payments and reimbursement receipts',()=>{
 const d=reset({bills:[
  bill('Prior month rent',100,'2026-11-28',{paid:{'2026-11-28':true},cashPaidDates:{'2026-11-28':'2026-12-02'},cashPaidAmounts:{'2026-11-28':110},cashPaidSources:{'2026-11-28':'explicit'}}),
  bill('Shared phone',50,'2026-12-03',{shared:true,fullAmount:200,paid:{'2026-12-03':true},cashPaidDates:{'2026-12-03':'2026-12-04'},cashPaidAmounts:{'2026-12-03':200},cashPaidSources:{'2026-12-03':'explicit'},reimbursements:{'2026-12-03':[{date:'2026-12-05',amount:100},{date:'2026-12-22',amount:50}]}}),
  bill('Rental',425,'2026-12-10',{category:'business',paid:{'2026-12-10':true},cashPaidDates:{'2026-12-10':'2026-12-11'},cashPaidAmounts:{'2026-12-10':425},cashPaidSources:{'2026-12-10':'explicit'}}),
  bill('Paid earlier',75,'2026-12-01',{paid:{'2026-12-01':true},cashPaidDates:{'2026-12-01':'2026-11-30'},cashPaidAmounts:{'2026-12-01':75}}),
  bill('Unpaid estimate',500,'2026-12-17',{amountType:'variable'}),bill('Legacy paid',20,'2026-12-06',{paid:{'2026-12-06':true}})],
  cards:[{id:'c',name:'Card',balance:300,transactions:[{type:'payment',date:'2026-12-08',amount:120},{type:'purchase',date:'2026-12-09',amount:80},{type:'payment',date:'2026-12-20',amount:90},{type:'payment',date:'2026-11-30',amount:70}]}],
  incomes:[{date:'2026-12-04',amount:1500},{date:'2026-12-21',amount:600},{date:'2026-11-30',amount:100}],
  goals:[{current:60,contributions:[{date:'2026-12-08',amount:30},{date:'2026-12-21',amount:30}]}]},850);
 const before=JSON.stringify(d),a=api.dashboardMonthlyActivity();
 assert.equal(a.income,1500);assert.equal(a.reimbursements,100);assert.equal(a.personal,330);assert.equal(a.business,425);assert.equal(a.debt,120);assert.equal(a.savings,30);
 assert.equal(a.total,905);assert.equal(a.net,695);assert.equal(a.inferred,1);assert.equal(JSON.stringify(d),before);
});
test('Dashboard upcoming lists full shared cash, overdue and dated projected credit card payments only once',()=>{
 const d=reset({bills:[bill('Old',40,'2026-12-10'),bill('This week overdue',30,'2026-12-15'),bill('Shared',50,'2026-12-19',{shared:true,fullAmount:200}),bill('Next week',75,'2026-12-21'),bill('Outside range',99,'2026-12-25'),bill('Paid',90,'2026-12-19',{paid:{'2026-12-19':true},cashPaidDates:{'2026-12-19':now},cashPaidAmounts:{'2026-12-19':90}})],cards:[{id:'a',name:'Alpha',balance:300},{id:'b',name:'Beta',balance:400}]});
 context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:'2026-12-19',payment:100},{cardId:'b',date:'2026-12-19',payment:150}];
 const before=JSON.stringify(d),u=api.dashboardUpcoming(api.weekModel());
 assert.equal(u.overdue,70);assert.equal(u.dueThisWeek,450);
 assert.deepEqual(Array.from(u.rows,r=>r.name),['Old','This week overdue','Shared','Alpha payment','Beta payment','Next week']);
 assert.equal(u.rows.reduce((s,r)=>s+r.amount,0),595);
 assert.equal(JSON.stringify(d),before);
});
test('Dashboard does not repeat minimums already covered by the plan; only uncovered gap is included',()=>{
 reset({cards:[{id:'a',name:'Alpha',balance:300,cycle:{due:new MockDate('2026-12-19T12:00:00'),remaining:100,satisfied:false}}]});
 context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:'2026-12-19',payment:60}];
 const u=api.dashboardUpcoming(api.weekModel());
 assert.equal(u.dueThisWeek,100);assert.deepEqual(Array.from(u.rows,r=>r.amount),[60,40]);
});
test('Dashboard layout is closed by default, preserves manually opened sections and separates paid from planned',()=>{
 const d=reset({cards:[{id:'a',name:'Alpha',balance:300}],incomes:[{date:now,amount:500}]},100);
 context.window.dashboardPlan={key:'key',current:{budget:300,actual:175,start:'2026-12-14',frequency:'weekly',recorded:[{card:'Alpha',date:'2026-12-15',amount:175}],rows:[{card:'Alpha',date:'2026-12-19',payment:125}]}};
 context.window.payoffMinimumSchedule=[{cardId:'a',date:'2026-12-19',payment:125}];
 const host=context.document.querySelector('#dashboardFinance');host.querySelectorAll=()=>[];
 const before=JSON.stringify(d);context.window.renderPlanner();assert.equal((host.innerHTML.match(/data-dash-section="[^"]+" open/g)||[]).length,0);
 assert(host.innerHTML.includes('Dec 15 · Paid'));assert(host.innerHTML.includes('Dec 19 · Planned'));assert(host.innerHTML.includes('Income minus payments'));assert(host.innerHTML.includes('Total paid'));
 host.querySelectorAll=()=>[{dataset:{dashSection:'plan'},open:true}];context.window.renderPlanner();assert(host.innerHTML.includes('data-dash-section="plan" open'));assert(!host.innerHTML.includes('data-dash-section="activity" open'));
 host.querySelectorAll=()=>[];assert.equal(JSON.stringify(d),before);
});
test('Empty dashboard keeps unset funds distinct from zero and all sections show safe empty states',()=>{
 const d=reset();delete d.fundsBalance;context.window.renderPlanner();const h=nodes.get('#dashboardFinance').innerHTML;
 assert(h.includes('Not set'));assert(h.includes('No outstanding credit card debt.'));assert(h.includes('No unpaid payments due in the next 7 days.'));assert(!h.includes('NaN'));
});
test('Desktop dashboard uses stacked sections, four credit metrics and a responsive payment table without omitting labels',()=>{
 const d=reset({bills:[bill('Gas',280,'2026-12-19',{category:'business',amountType:'variable'}),bill('Late bill',40,'2026-12-10')]},100);
 context.window.renderPlanner();const h=nodes.get('#dashboardFinance').innerHTML;
 assert(h.includes('class="finance-dash-payments"'));assert(h.includes('class="finance-dash-payment-list"'));assert(h.includes('Business · Estimated'));assert(h.includes('Personal · Overdue'));
 assert(h.includes('finance-dash-metrics four'));assert(h.indexOf('data-dash-section="bills"')<h.indexOf('data-dash-section="credit"'));assert(h.indexOf('data-dash-section="credit"')<h.indexOf('data-dash-section="plan"'));assert(h.indexOf('data-dash-section="plan"')<h.indexOf('data-dash-section="activity"'));
 const css=fs.readFileSync('index.html','utf8').match(/<style id="finance-dashboard-v180">([\s\S]*?)<\/style>/)[1];
 assert(css.includes('#dashboard.tab-panel{width:100%;max-width:none;margin-left:0;margin-right:0;min-width:0}'));assert(!css.includes('max-width:1180px'));assert(css.includes('.finance-dash-grid{display:grid;grid-template-columns:minmax(0,1fr)'));assert(css.includes('.finance-dash-metrics.four{grid-template-columns:repeat(4'));assert(css.includes('.finance-dash-payments{display:none!important}'));assert(css.includes('.finance-dash-payment-list{display:block}'));
});
test('Only imminent unpaid minimums and near-term projected shortages appear in dashboard alerts',()=>{
 const code=original.slice(original.indexOf('function dashboardCreditNotices('),original.indexOf('function billISO('));
 const alertsVM={Date:MockDate,localPayoffISO:d=>d.toISOString().slice(0,10),balance:c=>c.balance,payoffCurrentCycle:c=>c.cycle||null,data:{minimumAmountOverrides:{'confirmed':25}}};
 vm.createContext(alertsVM);vm.runInContext(code,alertsVM);
 const cycle=(key,date,satisfied=false)=>({key,due:new MockDate(date+'T12:00:00'),remaining:25,satisfied});
 const cards=[{name:'High but paid',dueDay:18,balance:980,cycle:cycle('paid','2026-12-18',true)},{name:'Urgent',dueDay:19,balance:100,cycle:cycle('confirmed','2026-12-19')},{name:'Future',dueDay:16,balance:100,cycle:cycle('future','2027-01-16')},{name:'Missing date',balance:100},{name:'Zero balance',dueDay:18,balance:0,cycle:cycle('zero','2026-12-18')}];
 const plan={warnings:['Urgent — $25 projected short by 2026-12-19','Future — $25 projected short by 2027-01-16']};
 const n=alertsVM.dashboardCreditNotices(cards,new MockDate('2026-12-18T12:00:00'),plan);
 assert.deepEqual(Array.from(n.urgent,x=>x.name),['Urgent']);assert.deepEqual(Array.from(n.missing,x=>x.name),['Future']);assert.deepEqual(Array.from(n.dueDates),['Missing date']);assert.equal(n.projected.length,1);
 const empty=alertsVM.dashboardCreditNotices([cards[0],cards[2]],new MockDate('2026-12-18T12:00:00'),{warnings:[plan.warnings[1]]});
 assert.equal(empty.urgent.length,0);assert.equal(empty.projected.length,0);
});
test('Sunday excludes next Monday and later obligations from weekly targets',()=>{
 const d=reset({bills:[bill('Limousine Car Rental',425,'2026-12-21',{category:'business'}),bill('Gas',280,'2026-12-21',{category:'business',amountType:'variable'}),bill('Pest Control',43,'2026-12-21'),bill('Tuesday',170,'2026-12-22'),bill('Other later bills',1829.83,'2026-12-31')],maximumDailyIncome:200},167.91);
 now='2026-12-20';const before=JSON.stringify(d),m=api.monthTarget();
 assert.equal(m.weekCoverage.billsGross,0);assert.equal(m.incomeNeeded,2579.92);assert.equal(m.monthDays,12);assert.equal(m.weekDays,1);assert.equal(m.monthlyDaily,215);assert.equal(m.daily,0);assert.equal(m.weekNeeded,0);
 assert.equal(m.timingGap,null);
 context.window.renderPlanner();const h=nodes.get('#plannerSummary').innerHTML;assert(h.includes('$0.00'));for(const removed of ['Income forecast','Maximum daily income','Expected shortage'])assert(!h.includes(removed));
 assert.equal(JSON.stringify(d),before);
 now='2026-12-21';const next=api.monthTarget();assert(next.weekCoverage.billsGross>=748);assert(next.weekNeeded>=580.09);
});
test('Income received uses the same section, header and list styles as Linked bills and Goals',()=>{
 const html=fs.readFileSync('index.html','utf8');
 for(const [heading,buttonId,listId] of [['Linked bills','addExpenseBtn','expensesList'],['Goals','addGoalBtn','goalsList'],['Income received','addOneTimeBtn','oneTimeExpensesList']]){
  const expected='<div class="planner-column"><div class="planner-section-head"><h3>'+heading+'</h3><button class="primary" id="'+buttonId+'" type="button">';
  assert(html.includes(expected));
  assert(html.includes('<div id="'+listId+'" class="planner-list"></div>'));
 }
 assert(!html.includes('planner-one-time'));
 assert(!html.includes('Record Uber, Lyft, limousine and other earnings here.'));
 assert(html.includes('.planner-income-total{display:flex;align-items:center;justify-content:space-between'));
});
test('Remaining editable settings submit and persist; all seven info buttons still work',()=>{
 const d=reset({bills:[bill('Rental',425,'2026-12-21'),bill('Gas',280,'2026-12-21'),bill('Pest',43,'2026-12-21')],payoffSettings:{frequency:'weekly',payment:'200',startDate:'2026-12-18'}},77.91);
 now='2026-12-20';
 const storage=new Map();let hidden=true;
 context.navigator={userAgent:''};context.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 context.notifyDebt=()=>{};context.setStatus=()=>{};context.$=s=>context.document.querySelector(s);context.render=context.window.renderPlanner;context.closeModal=()=>{hidden=true};
 const sync=fs.readFileSync('app3.js','utf8');
 vm.runInContext(sync.slice(0,sync.indexOf('function toast('))+sync.slice(sync.indexOf('function normalize()'),sync.indexOf('function cloudRef(')),context);
 context.window.renderPlanner();const modal=nodes.get('#modal')||context.document.querySelector('#modal');
 modal.classList={remove(){hidden=false}};
 const cancelButton={};context.document.querySelector('#modalForm').querySelector=selector=>{assert.equal(selector,'[data-close-modal]');return cancelButton};
 // Extract the real generated input name and attributes, so an incorrectly wired form cannot pass.
 context.FormData=class{constructor(form){this.map=new Map();for(const match of form.innerHTML.matchAll(/<input name="([^"]*)" type="([^"]*)" value="([^"]*)" ([^>]*)>/g)){this.map.set(match[1],form.entered??match[3])}}has(k){return this.map.has(k)}get(k){return this.map.get(k)??null}};
 const submit=(form,value)=>{form.entered=value;form.onsubmit({target:form,preventDefault(){}})};
 let form;
 nodes.get('#adjustFunds').onclick();assert(!hidden);form=nodes.get('#modalForm');assert(form.innerHTML.includes('name="amount" type="number" value="77.91"'));const beforeCancel=JSON.stringify(context.data);form.entered='999';cancelButton.onclick();assert(hidden);assert.equal(JSON.stringify(context.data),beforeCancel);assert.equal(api.availableFunds(),77.91);nodes.get('#adjustFunds').onclick();assert(!hidden);submit(form,'167.91');assert(hidden);assert.equal(api.availableFunds(),167.91);assert.equal(JSON.parse(storage.get('creditCardManagerDatabaseV2')).fundsBalance.manualAmount,167.91);
 const scheduleNodes=new Map(),schedule={querySelector(k){if(!scheduleNodes.has(k))scheduleNodes.set(k,{});return scheduleNodes.get(k)},showModal(){this.open=true},close(){this.open=false}};
 nodes.set('#workScheduleDialog',schedule);context.toast=()=>{};nodes.get('#manageWorkSchedule').onclick();assert(schedule.open);const count=schedule.querySelector('[data-schedule-regular-count]');assert.equal(count.value,'7');count.value='6';count.onchange();schedule.querySelector('form').onsubmit({preventDefault(){}});assert(!schedule.open);assert.equal(context.data.workWeek.length,6);assert.equal(JSON.parse(storage.get('creditCardManagerDatabaseV2')).workWeek.length,6);
 const infoDialog={showModal(){this.open=true}};nodes.set('#plannerInfoDialog',infoDialog);for(const [key,title] of [['monthly','Monthly required'],['remaining','Remaining to cover'],['funds','Available funds'],['income','Income still needed'],['daily','Daily required income'],['weekly','Remaining this week'],['work','Work schedule']]){infoDialog.open=false;nodes.get('#plannerSummary').onclick({target:{closest(){return {dataset:{plannerInfo:key}}}}});assert(infoDialog.open);assert.equal(nodes.get('#plannerInfoTitle').textContent,title)}

});
test('The original current-week calculation covers full shared cash and honors days off across month boundaries',()=>{
 reset({bills:[bill('Shared rent',200,'2027-01-01',{shared:true,fullAmount:600})],workWeek:[0,1,2,3,4,5,6],workDateOverrides:{'2026-12-31':false}},100);
 now='2026-12-30';const m=api.monthTarget();assert.equal(m.incomeNeeded,0);assert.equal(m.weekCoverage.billsGross,600);assert.equal(m.weekCoverage.billsGap,500);assert.equal(m.weekNeeded,500);assert.equal(m.weekDays,4);assert.equal(m.daily,500);assert.equal(m.timingGap.deadline,'2026-12-31');
});
test('The original weekly calculation still includes overdue bills and bills due today',()=>{
 reset({bills:[bill('Old',100,'2026-12-15'),bill('Today',150,'2026-12-18')]},25);
 const m=api.monthTarget();assert.equal(m.weekCoverage.billsGross,250);assert.equal(m.weekCoverage.billsGap,225);assert.equal(m.weekNeeded,225);assert.equal(m.daily,225);assert(m.timingGap.missed);
});
test('Finite installment projects final partial payment, excludes dates after payoff and updates after paid/undo',()=>{
 const b=bill('Klarna',140.02,'2026-12-24',{amountType:'installment',frequency:'monthly'});
 reset({bills:[b]});b.installment=api.billPlanConfiguration(b,500,'included',0);
 const project=()=>api.billRows('2026-12-01','2028-01-01');
 assert.deepEqual(Array.from(project(),r=>r.amount),[140.02,140.02,140.02,79.94]);
 assert.equal(api.billPlanBalance(b),500);const original=JSON.stringify(b);project();assert.equal(JSON.stringify(b),original);
 api.billSetPaid(b,'2026-12-24',true,now);assert.equal(api.billPlanBalance(b),359.98);assert.deepEqual(Array.from(project(),r=>r.amount),[140.02,140.02,140.02,79.94]);assert.equal(project()[0].paid,true);
 api.billSetPaid(b,'2026-12-24',false);assert.equal(api.billPlanBalance(b),500);assert.deepEqual(Array.from(project(),r=>r.amount),[140.02,140.02,140.02,79.94]);
 api.saveBillOccurrence(b,'2026-12-24',{paymentDate:'2026-12-24',cashDate:now,amount:500,full:500,markPaid:true});assert.equal(api.billPlanBalance(b),0);assert.equal(project().length,1);assert.equal(project()[0].amount,500);
});
test('Existing paid records are not subtracted twice when entering a lender balance or editing it',()=>{
 const b=bill('Medical',100,'2026-10-01',{frequency:'monthly',amountType:'installment',paid:{'2026-10-01':true,'2026-11-01':true},actual:{'2026-10-01':100,'2026-11-01':100},cashPaidAmounts:{'2026-10-01':100,'2026-11-01':100},cashPaidDates:{'2026-10-01':'2026-10-01','2026-11-01':'2026-11-01'}});
 reset({bills:[b]});b.installment=api.billPlanConfiguration(b,350,'none',0);assert.equal(api.billPlanBalance(b),350);
 assert.deepEqual(Array.from(api.billRows('2026-12-01','2027-06-01'),r=>r.amount),[100,100,100,50]);
 api.billSetPaid(b,'2026-12-01',true,now);assert.equal(api.billPlanBalance(b),250);
 b.installment=api.billPlanConfiguration(b,200,'none',0);assert.equal(api.billPlanBalance(b),200);
 api.billSetPaid(b,'2026-12-01',false);assert.equal(api.billPlanBalance(b),300);assert.equal(b.cashPaidAmounts['2026-10-01'],100);assert.equal(b.cashPaidDates['2026-11-01'],'2026-11-01');
});
test('APR estimates use simple daily interest and payments reduce accrued interest before principal',()=>{
 const b=bill('Loan',100,'2027-01-18',{frequency:'monthly',amountType:'installment'});reset({bills:[b]});b.installment=api.billPlanConfiguration(b,1000,'apr',12);
 now='2027-01-18';assert.equal(api.billPlanBalance(b),1010.19);
 const rows=api.billRows('2027-01-18','2029-12-31');assert(rows.length>10);assert(rows.length<15);assert(rows.every(r=>r.estimated));assert(rows.at(-1).amount<100);
 api.billSetPaid(b,'2027-01-18',true,now);assert.equal(api.billPlanBalance(b),910.19);assert.equal(b.cashPaidAmounts['2027-01-18'],100);
 const future=api.billRows('2027-02-01','2029-12-31');assert(future.length<rows.length);assert(future.every(r=>!r.paid));
});
test('Installment schedule shifts and future payment changes preserve paid amounts and dates',()=>{
 const b=bill('Plan',100,'2026-12-18',{frequency:'weekly',amountType:'installment'});reset({bills:[b]});b.installment=api.billPlanConfiguration(b,350,'none',0);api.billSetPaid(b,now,true,now);
 api.saveBillOccurrence(b,'2026-12-25',{paymentDate:'2026-12-27',amount:75,full:75,futureAmount:true,futureDate:true});
 assert.equal(b.cashPaidAmounts[now],100);assert.equal(b.cashPaidDates[now],now);assert.equal(api.billPlanBalance(b),250);
 const rows=api.billRows('2026-12-19','2027-03-01');assert.deepEqual(Array.from(rows,r=>r.amount),[75,75,75,25]);assert.equal(rows[0].date,'2026-12-27');assert.equal(rows[1].date,'2027-01-03');
});
test('Cumulative deadlines respect workday overrides and do not count funds twice',()=>{
 const state=reset({bills:[bill('Tuesday',400,'2026-12-22'),bill('Thursday',200,'2026-12-24'),bill('Sunday',500,'2026-12-27'),bill('Next Monday',100,'2026-12-28'),bill('Next Tuesday',900,'2026-12-29')],workWeek:[0,1,2,3,4,5,6],workDateOverrides:{'2026-12-22':false}},100);
 now='2026-12-21';const before=JSON.stringify(state),m=api.monthTarget();
 assert.equal(m.weekCoverage.billsGross,1100);assert.equal(m.weekNeeded,1000);assert.equal(m.weekDays,6);
 assert.equal(m.daily,300);assert.equal(m.timingGap.deadline,'2026-12-21');assert.equal(m.timingGap.need,300);
 assert.deepEqual(Array.from(api.weekModel().rows,r=>r.date),['2026-12-22','2026-12-24','2026-12-27']);
 assert.equal(JSON.stringify(state),before);
});
test('Next Monday shared cash and debt are excluded Sunday; reimbursements remain reserved',()=>{
 const state=reset({bills:[bill('Shared Monday',100,'2026-12-21',{shared:true,fullAmount:400,reimbursements:{'2026-12-21':[{date:'2026-12-18',amount:300}]}}),bill('Already paid',250,'2026-12-21',{paid:{'2026-12-21':true},cashPaidDates:{'2026-12-21':'2026-12-19'},cashPaidAmounts:{'2026-12-21':250}}),bill('Tuesday',800,'2026-12-22')],cards:[{id:'a',name:'Card',balance:500}]},350);
 now='2026-12-20';context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:'2026-12-21',payment:100},{cardId:'a',date:'2026-12-22',payment:200}];
 const before=JSON.stringify(state),m=api.monthTarget();assert.equal(m.weekCoverage.billsGross,0);assert.equal(m.weekCoverage.usable,50);assert.equal(m.weekCoverage.billsGap,0);assert.equal(m.weekNeeded,0);assert.equal(m.daily,0);
 assert.equal(JSON.stringify(state),before);
});
test('No scheduled workday before a funding deadline is reported explicitly',()=>{
 reset({bills:[bill('Tomorrow',300,'2026-12-22')],workDateOverrides:{'2026-12-21':false}},50);
 now='2026-12-21';const m=api.monthTarget();assert.equal(m.timingGap.workdays,0);assert.equal(m.timingGap.deadline,'2026-12-21');assert.equal(m.daily,250);
 assert.match(api.plannerExplanations(m).daily[1],/no workdays remain before this deadline/);
});
test('Every planner period excludes the first due date after its end',()=>{
 const state=reset({bills:[bill('Today',25,'2026-12-21'),bill('Tomorrow',100,'2026-12-22'),bill('Day after',200,'2026-12-23'),bill('Next Monday',300,'2026-12-28'),bill('Next Tuesday',400,'2026-12-29'),bill('January rent',1200,'2027-01-01'),bill('January 2',600,'2027-01-02')],incomes:[{date:'2026-12-21',amount:50},{date:'2026-12-22',amount:100}],goals:[]},100);
 now='2026-12-21';const before=JSON.stringify(state);
 const daily=api.periodModel('daily'),weekly=api.weekModel(),monthly=api.periodModel('monthly'),yearly=api.periodModel('yearly');
 assert.equal(daily.billEnd,'2026-12-21');assert.equal(daily.categories.personal,25);assert.equal(daily.income,50);
 assert.equal(weekly.billEnd,'2026-12-27');assert.equal(weekly.categories.personal,325);
 assert.equal(monthly.billEnd,'2026-12-31');assert.equal(monthly.categories.personal,1025);
 assert.equal(yearly.billEnd,'2026-12-31');assert.equal(yearly.categories.personal,1025);
 const m=api.monthTarget();assert.equal(m.required,1025);assert.equal(m.remaining,1025);assert.equal(m.incomeNeeded,925);assert.equal(m.monthDays,11);
 assert.equal(m.weekCoverage.billsGross,325);assert.equal(m.weekDays,7);
 assert.equal(api.billRows('2026-12-01','2026-12-31').some(r=>r.b.name==='January rent'),false);
 nodes.get('#plannerPeriod').value='monthly';context.window.renderPlanner();assert.doesNotMatch(nodes.get('#expensesList').innerHTML,/January rent|January 2/);assert.match(nodes.get('#plannerPeriodRange').textContent,/2026-12-01 to 2026-12-31/);
 nodes.get('#plannerPeriod').value='weekly';assert.equal(JSON.stringify(state),before);
});
test('First-of-next-month bills and credit plan are excluded from the current month even if paid early',()=>{
 const state=reset({bills:[bill('January rent',1000,'2027-01-01',{paid:{'2027-01-01':true},cashPaidDates:{'2027-01-01':'2026-12-18'},cashPaidAmounts:{'2027-01-01':1000}}),bill('Shared Jan 1',100,'2027-01-01',{shared:true,fullAmount:400,reimbursements:{'2027-01-01':[{date:'2026-12-18',amount:300}]}})],cards:[{id:'a',name:'Card',balance:1000}]},350);
 context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:'2027-01-01',payment:150},{cardId:'a',date:'2027-01-02',payment:200}];
 const before=JSON.stringify(state),m=api.monthTarget();assert.equal(m.required,0);assert.equal(m.remaining,0);assert.equal(m.billsGross,0);assert.equal(m.incomeNeeded,0);
 assert.equal(api.periodModel('monthly').categories.debt,0);assert.equal(JSON.stringify(state),before);
});
test('Linked cards show unpaid amounts, keep paid rows, and restore amounts when payment is undone',()=>{
 const rent=bill('Limousine Car Rental',425,'2026-12-21',{category:'business'});
 const pest=bill('Pest Control Monthly',43,'2026-12-21');
 const flight=bill('Flight to Morocco',140.02,'2026-12-24');
 const earlier=bill('Earlier overdue',50,'2026-12-20');
 const next=bill('Next week',99,'2026-12-28');
 reset({bills:[rent,pest,flight,earlier,next],cards:[{id:'a',name:'Card',balance:500,transactions:[{type:'payment',date:'2026-12-22',amount:30}]}]});
 now='2026-12-23';context.window.dashboardPlan={key:'key'};context.window.payoffMinimumSchedule=[{cardId:'a',date:now,payment:170}];
 assert.equal(api.weekModel().categories.personal,183.02);
 assert.equal(api.weekModel().categories.business,425);
 api.billSetPaid(rent,'2026-12-21',true,'2026-12-21');
 api.billSetPaid(pest,'2026-12-21',true,'2026-12-21');
 const w=api.weekModel();assert.equal(w.categories.personal,140.02);assert.equal(w.categories.business,0);assert.equal(w.categories.debt,170);
 assert.equal(w.rows.filter(x=>x.paid).length,3);assert.equal(w.overdue.length,1);
 assert.equal(api.periodModel('daily').categories.personal,0);
 assert.equal(api.periodModel('monthly').categories.personal,289.02);
 assert.equal(api.periodModel('yearly').categories.personal,289.02);
 nodes.get('#plannerPeriod').value='weekly';
 context.window.renderPlanner();const html=nodes.get('#expensesList').innerHTML;
 assert(html.includes('Personal remaining</small><strong>$140.02'));
 assert(html.includes('Business remaining</small><strong>$0.00'));
 assert(html.includes('Credit cards remaining</small><strong>$170.00'));
 assert(html.includes('Limousine Car Rental')&&html.includes('✓ Paid'));
 api.billSetPaid(rent,'2026-12-21',false);
 assert.equal(api.weekModel().categories.business,425);
});
test('Goals display calendar-day countdowns, due today, overdue and completed status',()=>{
 const g={name:'Trip Overseas',target:3500,current:317.23,deadline:'2027-01-13'};
 reset({goals:[g]});now='2026-12-23';
 assert.equal(api.goalDeadlineLabel(g),'21 days left');
 context.window.renderPlanner();assert.match(nodes.get('#goalsList').innerHTML,/2027-01-13 · 21 days left/);
 now='2027-01-12';assert.equal(api.goalDeadlineLabel(g),'1 day left');
 now='2027-01-13';assert.equal(api.goalDeadlineLabel(g),'Due today');
 now='2027-01-14';assert.equal(api.goalDeadlineLabel(g),'1 day overdue');
 now='2027-01-16';assert.equal(api.goalDeadlineLabel(g),'3 days overdue');
 assert.equal(api.goalDeadlineLabel({...g,current:3500}),'Goal reached');
 assert.equal(api.goalDeadlineLabel({...g,deadline:''}),'No deadline');
 assert.equal(api.goalDeadlineLabel({...g,deadline:'invalid'}),'No deadline');
});
test('Daily target info explains weekly average and cumulative earlier bill deadline using current values',()=>{
 reset({bills:[bill('Credit card plan',170,'2026-12-23'),bill('Klarna',140.02,'2026-12-24')],goals:[{name:'Trip',target:791.54,current:0,deadline:'2026-12-27',contributions:[]}]},40.40);
 now='2026-12-23';const m=api.monthTarget(),h=api.plannerExplanations(m).daily[1];
 assert.equal(m.weekNeeded,1061.16);assert.equal(m.weekDays,5);assert.equal(m.daily,269.62);
 assert(h.includes('$1061.16 ÷ 5 workdays = $212.24'));
 assert(h.includes('Bills through 2026-12-24: $310.02 − $40.40 funds'));
 assert(h.includes('By 2026-12-23: $269.62 (1 workday)'));
 assert(h.includes('Daily target: $269.62 (higher amount).'));
 assert(h.split('\n').length<=5);assert(h.length<240);
 api.openPlannerInfo('daily',m);assert.equal(nodes.get('#plannerInfoText').textContent,h);
});
test('Daily target info identifies the weekly average when deadline needs are lower',()=>{
 reset({bills:[bill('Friday bill',100,'2026-12-25')],goals:[{target:900,current:0,deadline:'2026-12-27'}]},0);
 now='2026-12-23';const m=api.monthTarget(),h=api.plannerExplanations(m).daily[1];
 assert.equal(m.weekNeeded,1000);assert.equal(m.daily,200);assert.equal(m.priority,null);
 assert(h.includes('$1000.00 ÷ 5 workdays = $200.00'));
 assert(h.includes('$100.00 ÷ 2 workdays = $50.00'));
 assert(h.includes('Daily target: $200.00'));
});
test('Recurring gas occurrence deletion preserves May payment and all subsequent scheduling',()=>{
 const dates=['2026-01-31','2026-02-28','2026-03-31','2026-04-30','2026-05-31'];
 const b=bill('Business Vehicle Gas',0,dates[0],{category:'business',frequency:'monthly',amountType:'variable',paid:Object.fromEntries(dates.map(d=>[d,true])),actual:Object.fromEntries(dates.map((d,i)=>[d,i===4?303.89:0])),cashPaidAmounts:Object.fromEntries(dates.map((d,i)=>[d,i===4?303.89:0])),cashPaidDates:Object.fromEntries(dates.map(d=>[d,d]))});
 const before=JSON.stringify(b),preview=context.billOccurrenceDeletionPreview(b,'2026-01-01','2026-04-30');
 assert.equal(preview.length,4);assert(preview.every(r=>r.paid&&r.amount===0));
 const next=context.billOccurrenceDeletionBuild(b,'2026-01-01','2026-04-30');
 assert.equal(JSON.stringify(b),before);
 assert.deepEqual(Object.keys(next.deletedOccurrences),dates.slice(0,4));
 assert.deepEqual(Object.keys(next.paid),[dates[4]]);
 assert.equal(context.billCashAmount(next,dates[4]),303.89);
 assert.equal(context.billCashDate(next,dates[4]),dates[4]);
 assert.equal(next.start,b.start);assert.equal(next.frequency,b.frequency);
 assert.deepEqual(Array.from(api.billRows('2026-01-01','2026-07-31',[JSON.parse(JSON.stringify(next))]),r=>r.date),['2026-05-31','2026-06-30','2026-07-31']);
 assert.equal(context.billOccurrenceDeletionPreview(next,'2026-01-01','2026-04-30').length,0);
 assert.throws(()=>context.billSetPaid(next,dates[0],true),/deleted/);
 assert.throws(()=>context.billValidateDefinitionEdit(next,{...next,start:'2026-05-31'}),/deleted occurrences/);
 assert.throws(()=>context.billOccurrenceDeletionBuild(b,'2026-05-01','2026-04-30'),/valid start/);
 const linked={...b,reimbursements:{[dates[1]]:[{amount:10,date:dates[1]}]}};
 assert.throws(()=>context.billOccurrenceDeletionBuild(linked,'2026-01-01','2026-04-30'),/linked reimbursements/);
 assert.equal(linked.paid[dates[1]],true);
 assert.throws(()=>context.billOccurrenceDeletionBuild({...b,frequency:'once'},dates[0],dates[0]),/not recurring/);
 const shifted={...b,paymentDates:{[dates[0]]:'2026-02-01'}};
 assert.equal(context.billOccurrenceDeletionPreview(shifted,'2026-01-01','2026-01-31').length,0);
 assert.equal(context.billOccurrenceDeletionPreview(shifted,'2026-02-01','2026-02-01')[0].key,dates[0]);
});
test('Extra tax payments preserve schedule, support same-date payments and appear in statements',()=>{
 const b=bill('Income Tax Payment Plan',200,'2026-04-10',{frequency:'monthly'});
 context.billSetPaid(b,'2026-04-10',true,'2026-04-10');
 const before=JSON.stringify(b);
 const a=context.billExtraPaymentBuild(b,{date:'2026-04-14',full:217,own:217,comment:'2025 income tax'});
 assert.equal(JSON.stringify(b),before);
 const more=context.billExtraPaymentBuild(a.next,{date:'2026-04-10',full:15,own:15,comment:'Another payment'});
 const same=context.billExtraPaymentBuild(more.next,{date:'2026-04-10',full:7,own:7,comment:'Same date again'});
 assert.notEqual(more.key,same.key);
 const loaded=JSON.parse(JSON.stringify(same.next));
 assert(context.billExtraKeyValid(loaded,a.key));
 assert.equal(context.billCashDate(loaded,a.key),'2026-04-14');
 assert.equal(context.billCashAmount(loaded,a.key),217);
 assert.equal(context.billPaymentComment(loaded,a.key),'2025 income tax');
 assert.equal(context.billCashAmount(loaded,'2026-04-10'),200);
 assert.equal(loaded.frequency,'monthly');assert.equal(loaded.start,'2026-04-10');
 const rows=api.billRows('2026-04-01','2026-05-31',[loaded]);
 assert.deepEqual(Array.from(rows,r=>[r.date,r.amount,r.paid]),[['2026-04-10',200,true],['2026-04-10',15,true],['2026-04-10',7,true],['2026-04-14',217,true],['2026-05-10',200,false]]);
 const state=reset({bills:[a.next]});
 const statements=fs.readFileSync('app6.js','utf8');
 vm.runInContext(statements.slice(0,statements.indexOf('window.financeStatements={'))+'window.extraTest={collect,buildReport};})();',context);
 const report=context.window.extraTest.collect(state,{type:'bills',from:'2026-04-01',to:'2026-04-30'},now,(f,t)=>api.billRows(f,t,state.bills));
 assert.equal(report.groups.length,1);assert.equal(report.groups[0].paymentCount,2);assert.equal(report.totals.grossPaid,41700);assert.equal(report.totals.unpaid,0);
 assert(JSON.stringify(context.window.extraTest.buildReport(report)).includes('2025 income tax'));
 const sync=fs.readFileSync('app3.js','utf8');
 vm.runInContext(sync.slice(sync.indexOf('function validateFinancialData('),sync.indexOf('function changed(){')),context);
 assert.doesNotThrow(()=>context.validateFinancialData(state));
 assert.throws(()=>context.validateFinancialData({...state,bills:[{...a.next,extraPayments:{}}]}),/Invalid paid occurrence/);
 context.saveBillOccurrence(loaded,a.key,{amount:218,full:218,paymentDate:'2026-04-15',actualPaymentDate:'2026-04-15',comment:'Corrected'});
 assert.equal(context.billCashAmount(loaded,a.key),218);assert.equal(context.billScheduledDate(loaded,a.key),'2026-04-15');
 assert.equal(context.billCashAmount(loaded,'2026-04-10'),200);
 context.billSetPaid(loaded,a.key,false);
 assert(!api.billRows('2026-04-01','2026-04-30',[loaded]).some(r=>r.occurrenceDate===a.key));
 assert.equal(context.billCashAmount(loaded,same.key),7);
 assert.equal(api.billRows('2026-05-01','2026-05-31',[loaded])[0].amount,200);
 assert.throws(()=>context.billExtraPaymentBuild(b,{date:'2027-01-01',full:217,own:217}),/on or before today/);
 assert.throws(()=>context.billExtraPaymentBuild(b,{date:'2026-04-14',full:0,own:0}),/positive/);
 const u=bill('Unpaid',200,'2026-04-10',{frequency:'monthly'}),extra=context.billExtraPaymentBuild(u,{date:'2026-04-10',full:50,own:50});
 assert.equal(context.billHistoryPreview(extra.next,'2026-04-10','2026-04-10',false)[0].key,'2026-04-10');
 const plan=bill('Plan',200,'2026-04-10',{frequency:'monthly',amountType:'installment',installment:{balance:1000,asOf:'2026-04-01',interestType:'none',apr:0,paidAtAnchor:0}});
 const paid=context.billExtraPaymentBuild(plan,{date:'2026-04-14',full:217,own:217});
 assert.equal(context.billPlanBalance(paid.next,'2026-04-15'),783);
});
console.log(tests+' finance calculation tests passed.');

test('Account-level phone reimbursements appear once in cash activity; own payments remain non-cash',()=>{
 const d=reset({phoneLines:{paymentRecords:[{id:'a',date:'2026-12-18',amount:36.25,phonePersonId:'a'},{id:'b',date:'2026-12-18',amount:50,phonePersonId:'self'},{id:'c',date:'2026-12-18',amount:10},{id:'d',date:'2026-12-20',amount:100,phonePersonId:'b'}]}},500);
 assert.equal(api.cashLedgerBreakdown().reimbursements,46.25);
 assert.equal(api.dashboardMonthlyActivity().reimbursements,46.25);
 assert.equal(api.availableFunds(),500);
 assert.equal(api.reservedReimbursements(),0);
});

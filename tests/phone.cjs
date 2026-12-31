const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app1.js','utf8'),bill=app.slice(app.indexOf('function billISO('),app.indexOf('function renderBills('));
let ids=0;
class FixedDate extends Date{constructor(...a){super(...(a.length?a:['2026-12-30T12:00:00']))}}
const ctx={window:{},structuredClone,Date:FixedDate,Intl,TextEncoder,console,uid:p=>p+'_'+(++ids),data:{}};
vm.createContext(ctx);
vm.runInContext(bill+'\n'+fs.readFileSync('phone.js','utf8')+'\n'+fs.readFileSync('app6.js','utf8')+'\nwindow.billSetPaid=billSetPaid;window.billAmount=billAmount;window.billFullAmount=billFullAmount;window.saveBillOccurrence=saveBillOccurrence;window.ledger=legacyFundsLedger;',ctx);
const p=ctx.window.phoneLines,api=ctx.window.financeStatements;
const line=(id,label,owner)=>({id,label,assignments:[{date:'2026-01-01',personId:owner}]});
const state={cards:[],bills:[],phoneLines:{people:[{id:'a',name:'Alice'},{id:'b',name:'Bob'}],lines:[line('l1','My line','self'),line('l2','Alice line','a'),line('l3','Bob line','b')],settings:{carrier:'Verizon',selfName:'Me',dueDay:20}}};
ctx.data=state;
const row=(lineId,personId,service,adjustment=0)=>({lineId,personId,lineName:state.phoneLines.lines.find(l=>l.id===lineId).label,ownerName:p.name(state,personId),service,device:0,insurance:0,taxes:0,adjustment});
const charges=[row('l1','self',100),row('l2','a',120),row('l3','b',80)];
assert.throws(()=>p.recordMonth(state,'2026-11','','2026-11-20',301,charges),/equal/);
const nov=p.recordMonth(state,'2026-11','','2026-11-20',300,charges);
p.validate(state);assert.equal(state.bills.length,1);assert.equal(ctx.window.billAmount(nov.b,nov.key),100);assert.equal(ctx.window.billFullAmount(nov.b,nov.key),300);
ctx.window.saveBillOccurrence(nov.b,nov.key,{amount:100,full:300,paymentDate:'2026-11-20',markPaid:true,cashDate:'2026-11-20'});
p.validate(state);assert(nov.b.paid[nov.key]);assert.throws(()=>p.recordMonth(state,'2026-11','','2026-11-20',300,charges),/Unlock/);
p.savePayment(state,'2026-11',{phonePersonId:'a',date:'2026-11-22',amount:40});p.savePayment(state,'2026-11',{phonePersonId:'b',date:'2026-11-22',amount:100});p.validate(state);
assert.equal(p.members(state).find(r=>r.id==='a').balance,8000);assert.equal(p.members(state).find(r=>r.id==='b').balance,-2000);
assert.equal(ctx.window.ledger(state,'2026-12-30').reimbursements,140);assert.equal(ctx.window.ledger(state,'2026-12-30').billPayments,300);
nov.b.phoneMonths[nov.key].unlocked=true;
p.recordMonth(state,'2026-11','','2026-11-20',300,[row('l1','self',110),row('l2','a',110),row('l3','b',80)]);
assert.equal(nov.b.cashPaidAmounts[nov.key],300);assert.equal(nov.b.paid[nov.key],true);assert.equal(nov.b.phoneMonths[nov.key].unlocked,false);
assert.equal(p.members(state).find(r=>r.id==='a').balance,7000);
assert.throws(()=>p.removeMonth(state,'2026-11'),/Undo/);
state.phoneLines.lines[1].assignments.push({date:'2026-12-01',personId:'b'});
state.phoneLines.lines[2].assignments.push({date:'2026-12-01',personId:''});
assert.equal(p.ownerAt(state.phoneLines.lines[1],'2026-11-30'),'a');assert.equal(p.ownerAt(state.phoneLines.lines[1],'2026-12-01'),'b');
assert.equal(p.ownerAt(state.phoneLines.lines[2],'2026-12-01'),'');
const recurring={id:'existing',name:'Verizon',category:'personal',amount:70,frequency:'monthly',start:'2026-12-20',paid:{},reimbursements:{'2026-12-20':[{amount:10,date:'2026-12-10'}]}};
state.bills.push(recurring);
const dec=p.recordMonth(state,'2026-12','existing|2026-12-20','2026-12-20',220,[row('l1','self',100),row('l2','b',120)]);
assert.equal(state.bills.length,2);assert.equal(dec.b,recurring);assert.equal(dec.b.reimbursements[dec.key].length,1);
p.validate(state);assert.equal(p.members(state).find(r=>r.id==='b').balance,10000);
const unassigned=p.payments(state).find(x=>!x.r.phonePersonId);
p.savePayment(state,'2026-12',{phonePersonId:'b',date:'2026-12-10',amount:10},unassigned);
assert.equal(ctx.window.ledger(state,'2026-12-30').reimbursements,150);assert.equal(p.members(state).find(r=>r.id==='b').balance,9000);
assert.throws(()=>ctx.window.saveBillOccurrence(dec.b,dec.key,{amount:50,full:220,paymentDate:'2026-12-20'}),/Phone Lines/);
p.savePayment(state,'2026-12',{phonePersonId:'a',date:'2026-12-20',amount:70});assert.equal(p.members(state).find(r=>r.id==='a').balance,0);
const before=JSON.stringify(state);
const model=api.collect(state,{type:'phone',months:['2026-11','2026-12'],phonePerson:'b'},'2026-12-30');
assert.equal(model.phone.rows.length,2);assert.equal(model.phone.receipts.length,2);assert.equal(model.phone.balances[0].balance,9000);
assert(api.buildPdf(api.paginate(api.buildReport(model))).length>1000);assert.equal(JSON.stringify(state),before);
const bob=p.payments(state).find(x=>x.r.phonePersonId==='b'&&x.m.month==='2026-12');p.savePayment(state,'2026-12',{phonePersonId:'b',date:'2026-12-10',amount:100},bob);assert.equal(p.members(state).find(r=>r.id==='b').balance,0);
const d=p.deviceProjection({name:'Phone',start:'2026-01',term:24,price:1200,installment:50,credit:20},'2026-12');assert.equal(d.balance,600);assert.equal(d.left,12);assert.equal(d.net,30);assert.equal(d.payoff,'2027-12');
p.validate(state);
console.log('PASS linked carrier bills, exact responsibility splits, paid locks, unlock correction, member credit and partial payments, historical owners, inactive lines, no duplicate cash, existing reimbursement assignment, statement snapshots and financing');

// Header layout: shared multi-month picker and independent compact controls.
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/<div class="phone-month"><label for="phoneMonth">Billing months<\/label><button[^>]*id="phonePrev"[^>]*>[^<]*<\/button><div class="phone-month-field"><button id="phoneMonth" type="button"[^>]*><\/button><\/div><button[^>]*id="phoneNext"/);
assert.match(html,/#phone \.phone-month\{[^}]*grid-template-columns:44px minmax\(0,1fr\) 44px!important/);
assert.match(html,/#phone \.phone-month>button\{[^}]*min-width:0!important;max-width:44px!important/);
assert.match(html,/#phone #phoneMonth\{[^}]*width:100%!important;min-width:0!important;max-width:100%!important/);
assert.match(html,/@media\(max-width:700px\)\{\s*html body #phone \.phone-head\{grid-template-columns:minmax\(0,1fr\)!important/);
assert.match(html,/#phone \.phone-month-field\{[^}]*height:44px!important;min-height:44px!important;max-height:44px!important;[^}]*overflow:hidden!important/);
assert.match(html,/#phone #phoneMonth\{[^}]*height:44px!important;min-height:44px!important;max-height:44px!important/);
console.log('PASS responsive Phone Lines month picker layout and multi-month button containment safeguards');

// Shared editor controls: exercise the actual markup generators, including date and month types.
const phoneSource=fs.readFileSync('phone.js','utf8');
const helper=phoneSource.slice(phoneSource.indexOf('const field=(label'),phoneSource.indexOf('const active='));
const formHelpers=vm.runInNewContext(helper+'\n({field,select})',{e:v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;')});
assert.match(formHelpers.field('Line name or phone number','label',''),/<label class="phone-line-name"><span class="phone-field-label">/);
assert.match(formHelpers.select('Owner','owner',[['self','Me']],'self'),/<span class="phone-field-label">Owner<\/span><select name="owner">/);
for(const type of ['date','month'])assert.match(formHelpers.field('Effective','date','2026-12-01',type,'required'),new RegExp('<span class="phone-date-field"><input name="date" type="'+type+'"[^>]*required><\/span>'));
assert.match(html,/#phoneEditor :is\(\.phone-editor-fields,\.phone-fields\)>label\{[^}]*grid-template-rows:minmax\(0,1fr\) 44px!important/);
assert.match(html,/#phoneEditor \.phone-date-field\{[^}]*height:44px!important;min-height:44px!important;max-height:44px!important;[^}]*overflow:hidden!important/);
assert.match(html,/#phoneEditor \.phone-date-field>input\{[^}]*position:absolute!important;inset:0!important;[^}]*padding:0!important;border:0!important/);
assert.match(html,/@media\(max-width:550px\)\{\s*html body #phoneEditor \.phone-line-name\{grid-column:1\/-1!important/);
console.log('PASS aligned phone editor fields, contained date and month controls, responsive line name');

// A line's user and device are separate from its dated payment responsibility.
const lineState=structuredClone(state);
const historical=JSON.stringify(lineState.bills);
const priorAssignments=JSON.stringify(lineState.phoneLines.lines[0].assignments);
const existing=p.saveLine(lineState,'l1',{label:'555-0100',userName:'Guest',deviceName:'iPhone',note:'Family line',personId:'self',date:'2026-12-30'});
assert.equal(existing.userName,'Guest');assert.equal(p.lineDeviceName(existing),'iPhone');assert.equal(p.ownerAt(existing,'2026-12-30'),'self');
assert.equal(JSON.stringify(existing.assignments),priorAssignments);
p.saveLine(lineState,'l1',{label:'555-0100',userName:'Guest',deviceName:'iPhone',note:'Family line',personId:'a',date:'2027-01-01'});
assert.equal(p.ownerAt(existing,'2026-12-30'),'self');assert.equal(p.ownerAt(existing,'2027-01-01'),'a');
assert.equal(JSON.stringify(lineState.bills),historical);
const added=p.saveLine(lineState,'',{label:'555-0101',userName:'Someone else',deviceName:'Tablet',personId:'b',date:'2027-01-01'});
assert.equal(added.userName,'Someone else');assert.equal(p.ownerAt(added,'2027-01-01'),'b');assert.equal(p.lineDeviceName({device:{name:'Legacy phone'}}),'Legacy phone');
assert.equal(p.lineDeviceName({deviceName:'',device:{name:'Legacy phone'}}),'');
assert.throws(()=>p.saveLine(lineState,'',{label:'New',userName:'x'.repeat(81),personId:'b',date:'2027-01-01'}),/valid/);
p.validate(JSON.parse(JSON.stringify(lineState)));p.validate(state);
assert.match(phoneSource,/field\('User','userName'/);assert.match(phoneSource,/field\('Device','deviceName'/);assert.match(phoneSource,/select\('Responsible for payment','owner'/);
console.log('PASS independent phone user, device, dated payer, and unchanged historical bills');

// Compact statement allocation: exact signed cents, custom overrides, legacy and prior balance.
const bRows=[79.18,14.27,63.24,63.24,63.24,14.27,75.24,63.24].map((amount,i)=>({lineId:'l'+(i+1),personId:i<3?'a':i<5?'b':'self',lineName:'Line '+i,ownerName:i<3?'Alice':i<5?'Bob':'Me',service:amount,device:0,insurance:0,taxes:0,adjustment:0}));
const allKeys=bRows.map((_,i)=>'r'+i);
const example={description:'Monthly carrier',statementTotal:438.92,previousBalance:0,baseRows:bRows,shared:[{title:'Discount',amount:-20,lines:allKeys,customAmounts:{}},{title:'Promotion',amount:-45,lines:allKeys,customAmounts:{}},{title:'Protection',amount:68,lines:allKeys,customAmounts:{}}]};
let allocated=p.billDetailCharges(example);
assert.equal(allocated.current,438.92);assert.equal(allocated.allocated,438.92);assert.equal(allocated.remaining,0);
assert.equal(p.total(allocated.charges),43892);assert.equal(bRows[0].adjustment,0);
const split=p.allocateShared({title:'Credit',amount:-10.01,lines:['r0','r1','r2'],customAmounts:{r0:-2}},bRows);
assert.equal(split.reduce((sum,r)=>sum+r.amount,0),-1001);assert.equal(split[0].amount,-200);assert.equal(split[1].amount,-401);assert.equal(split[2].amount,-400);
assert.throws(()=>p.allocateShared({title:'Credit',amount:-5,lines:['r0'],customAmounts:{r0:-2}},bRows),/Custom amounts/);
assert.throws(()=>p.allocateShared({title:'Credit',amount:-5,lines:['r9'],customAmounts:{}},bRows),/valid lines/);
const prior={...example,statementTotal:488.92,previousBalance:50};assert.equal(p.billDetailCharges(prior).current,438.92);assert.equal(p.billDetailCharges(prior).remaining,0);
const s318={bills:[],phoneLines:{people:[{id:'a',name:'Alice'},{id:'b',name:'Bob'}],lines:bRows.map(r=>({id:r.lineId,label:r.lineName,assignments:[{date:'2026-01-01',personId:r.personId}]})),settings:{carrier:'Carrier',selfName:'Me',dueDay:20}}};
const recorded318=p.recordMonth(s318,'2026-12','','2026-12-20',438.92,allocated.charges,prior);
p.validate(s318);assert.equal(recorded318.m.detail.previousBalance,50);assert.equal(ctx.window.billFullAmount(recorded318.b,recorded318.key),438.92);
assert.equal(p.billDetailDraft(recorded318.m,'fallback').description,prior.description);
ctx.window.saveBillOccurrence(recorded318.b,recorded318.key,{amount:ctx.window.billAmount(recorded318.b,recorded318.key),full:438.92,paymentDate:'2026-12-20',markPaid:true,cashDate:'2026-12-20'});
p.savePayment(s318,'2026-12',{phonePersonId:'a',date:'2026-12-21',amount:25});
assert.throws(()=>p.recordMonth(s318,'2026-12','','2026-12-20',438.92,allocated.charges,prior),/Unlock/);
p.byMonth(s318,'2026-12').m.unlocked=true;p.recordMonth(s318,'2026-12','','2026-12-20',438.92,allocated.charges,prior);p.validate(s318);
assert.equal(ctx.window.ledger(s318,'2026-12-30').billPayments,438.92);assert.equal(ctx.window.ledger(s318,'2026-12-30').reimbursements,25);
const oldDraft=p.billDetailDraft({total:438.92,charges:allocated.charges},'Legacy');assert.equal(p.billDetailCharges(oldDraft).remaining,0);assert.equal(p.total(p.billDetailCharges(oldDraft).charges),43892);
assert.match(phoneSource,/phone-bill-columns/);assert.match(phoneSource,/data-shared-custom/);assert.match(phoneSource,/Previous statement balance \(not charged again\)/);
assert.match(html,/@media\(max-width:700px\)\{html body #phoneEditor \.phone-bill-columns\{grid-template-columns:minmax\(0,1fr\)!important/);
console.log('PASS compact bill editor, selected-line signed splits, exact cents, previous balances, legacy and paid history');

// Compact charge rows show their recorded payer, never an editable dropdown.
const chargeRenderer=phoneSource.slice(phoneSource.indexOf('function renderBase(r,i)'),phoneSource.indexOf('function readShared(card)'));
assert.match(chargeRenderer,/<small class="phone-base-payer">'\+e\(r.ownerName\)/);
assert.doesNotMatch(chargeRenderer,/<select|data-payer/);
assert.match(chargeRenderer,/const next=\{\.\.\.r\};/);
assert.match(phoneSource,/const assignedLines=lines.filter\(l=>ownerAt\(l,last\)\)/);
assert.match(phoneSource,/const l=assignedLines.find\(l=>l.id===q\('#phoneExtraLine',form\).value\)/);
assert.match(html,/#phoneEditor \.phone-base-payer\{display:block!important/);
console.log('PASS plain-text bill payer, no accidental reassignment, dated eligibility for extra lines');

// Keep all shared adjustment amounts on the same right edge, directly before the caret.
assert.match(html,/#phoneEditor \.phone-shared-card>summary\{display:grid!important;grid-template-columns:minmax\(0,1fr\) max-content 12px!important/);
assert.match(html,/#phoneEditor \.phone-shared-card>summary>\.phone-shared-sum\{justify-self:end!important;text-align:right!important;white-space:nowrap!important/);
console.log('PASS right-aligned adjustment amounts');

// Own payments reduce the user's phone balance without inventing cash receipts or carrier payments.
const ownState=structuredClone(state),beforeCash=JSON.stringify(ctx.window.ledger(ownState,'2026-12-30'));
const ownBefore=p.members(ownState).find(r=>r.id==='self').balance;
const novPaid=p.byMonth(ownState,'2026-11').b.paid[p.byMonth(ownState,'2026-11').key];
p.savePayment(ownState,'2026-11',{phonePersonId:'self',date:'2026-12-19',amount:75,phoneNote:'Personal share'});
assert.equal(p.members(ownState).find(r=>r.id==='self').balance,ownBefore-7500);
assert.equal(p.members(ownState,'2026-11-30').find(r=>r.id==='self').received,0);
assert.equal(JSON.stringify(ctx.window.ledger(ownState,'2026-12-30')),beforeCash);
assert.equal(p.byMonth(ownState,'2026-11').b.paid[p.byMonth(ownState,'2026-11').key],novPaid);
let ownRef=p.payments(ownState).find(r=>r.kind==='own');assert.equal(ownRef.r.phonePersonId,'self');assert.equal(ownRef.m.month,'2026-11');
p.savePayment(ownState,'2026-12',{phonePersonId:'self',date:'2026-12-21',amount:300},ownRef);
assert.equal(p.members(ownState).find(r=>r.id==='self').balance,ownBefore-30000);
assert.equal(p.byMonth(ownState,'2026-11').m.ownPayments.length,0);
assert.equal(p.byMonth(ownState,'2026-12').m.ownPayments.length,1);
assert.equal(JSON.stringify(ctx.window.ledger(ownState,'2026-12-30')),beforeCash);
const ownMonth=p.byMonth(ownState,'2026-12');
p.recordMonth(ownState,'2026-12','','2026-12-20',ownMonth.m.total,ownMonth.m.charges);
assert.equal(p.byMonth(ownState,'2026-12').m.ownPayments[0].amount,300);
const ownReport=api.collect(ownState,{type:'phone',months:['2026-12'],phonePerson:'self'},'2026-12-30');
assert.equal(ownReport.phone.receipts.length,0);assert.equal(ownReport.phone.ownPayments.length,1);assert.equal(ownReport.phone.ownPayments[0].amount,30000);
assert(api.buildPdf(api.paginate(api.buildReport(ownReport))).length>1000);
p.validate(JSON.parse(JSON.stringify(ownState)));
p.removePayment(ownState,p.payments(ownState).find(r=>r.kind==='own'));
assert.equal(p.members(ownState).find(r=>r.id==='self').balance,ownBefore);
assert.equal(JSON.stringify(ctx.window.ledger(ownState,'2026-12-30')),beforeCash);
const onlyOwn={bills:[],phoneLines:{people:[],lines:[line('own1','Own phone','self')],settings:{carrier:'Carrier',selfName:'Me',dueDay:20}}};
p.recordMonth(onlyOwn,'2026-12','','2026-12-20',100,[{lineId:'own1',personId:'self',lineName:'Own phone',ownerName:'Me',service:100,device:0,insurance:0,taxes:0,adjustment:0}]);
p.savePayment(onlyOwn,'2026-12',{phonePersonId:'self',date:'2026-12-21',amount:125});
assert.equal(p.members(onlyOwn)[0].balance,-2500);assert.equal(ctx.window.ledger(onlyOwn,'2026-12-30').reimbursements,0);assert.equal(ctx.window.ledger(onlyOwn,'2026-12-30').billPayments,0);
assert.throws(()=>p.removeMonth(onlyOwn,'2026-12'),/recorded phone payments/);
p.removePayment(onlyOwn,p.payments(onlyOwn)[0]);p.removeMonth(onlyOwn,'2026-12');assert.equal(onlyOwn.bills.length,0);
assert.match(phoneSource,/select\('Paid by','person'/);assert.match(phoneSource,/Own payment \(not reimbursement\)/);
console.log('PASS own payment records, prior-month dates, overpayment credit, edit/delete, bill correction, separate statements and unchanged cash ledger');

// Net credit months retain signed person responsibilities but never invent a negative cash bill.
const creditBase=[64.95,5.27,62.19,62.19,62.19,34.69,74.19,116.54].map((service,i)=>({lineId:'c'+i,personId:i<3?'a':i<5?'b':'self',lineName:'Line '+i,ownerName:i<3?'Alice':i<5?'Bob':'Me',service,device:0,insurance:0,taxes:0,adjustment:0}));
const creditKeys=creditBase.map((_,i)=>'r'+i);
const creditDetail={description:'Carrier credit month',statementTotal:104.91,previousBalance:675.94,baseRows:creditBase,shared:[
 {title:'Activation adjustment',amount:-40,lines:creditKeys,customAmounts:{r5:25,r7:25}},
 {title:'Refunds',amount:-16.24,lines:creditKeys,customAmounts:{}},
 {title:'Discount',amount:-20,lines:creditKeys,customAmounts:{}},
 {title:'Promotion',amount:-45,lines:creditKeys,customAmounts:{}},
 {title:'Protection',amount:68,lines:creditKeys,customAmounts:{}},
 {title:'Trade-in credits',amount:-1000,lines:['r0','r5','r7'],customAmounts:{r0:-200,r5:-300,r7:-500}}
]};
const netCredit=p.billDetailCharges(creditDetail);
assert.equal(netCredit.current,-571.03);assert.equal(netCredit.allocated,-571.03);assert.equal(netCredit.remaining,0);
const creditState={bills:[],phoneLines:{people:[{id:'a',name:'Alice'},{id:'b',name:'Bob'}],lines:creditBase.map(r=>line(r.lineId,r.lineName,r.personId)),settings:{carrier:'Carrier',selfName:'Me',dueDay:20}}};
const oldJuneRows=creditBase.map(r=>({...r,service:84.49}));oldJuneRows[0].service=84.51;
const juneAmount=p.total(oldJuneRows)/100;
p.recordMonth(creditState,'2026-06','','2026-06-20',juneAmount,oldJuneRows);
const oldJune=JSON.stringify(p.byMonth(creditState,'2026-06').b);
const july=p.recordMonth(creditState,'2026-07','','2026-07-20',netCredit.current,netCredit.charges,creditDetail);
p.validate(creditState);
assert.equal(july.m.total,-571.03);assert.equal(ctx.window.billFullAmount(july.b,july.key),0);assert.equal(ctx.window.billAmount(july.b,july.key),0);
assert.equal(JSON.stringify(p.byMonth(creditState,'2026-06').b),oldJune);
assert.equal(ctx.window.ledger(creditState,'2026-12-30').billPayments,0);
assert.equal(p.members(creditState).reduce((sum,r)=>sum+r.charged,0),Math.round(juneAmount*100)-57103);
assert.equal(p.billDetailDraft(july.m,'fallback').previousBalance,675.94);
const creditReport=api.collect(creditState,{type:'phone',months:['2026-07']},'2026-12-30');
assert(creditReport.phone.rows.every(r=>!r.paid&&!r.credit));assert(api.buildPdf(api.paginate(api.buildReport(creditReport))).length>1000);
const linkedCredit=structuredClone(creditState);p.removeMonth(linkedCredit,'2026-07');
const historicalCarrier={id:'existing-credit',name:'Carrier',category:'personal',frequency:'once',start:'2026-07-20',amount:55,fullAmount:104.91,shared:true,paid:{}};
linkedCredit.bills.push(historicalCarrier);
ctx.window.saveBillOccurrence(historicalCarrier,'2026-07-20',{amount:55,full:104.91,paymentDate:'2026-07-20',markPaid:true,cashDate:'2026-07-20'});
const initialCash=JSON.stringify(ctx.window.ledger(linkedCredit,'2026-12-30'));
const linkedJuly=p.recordMonth(linkedCredit,'2026-07','existing-credit|2026-07-20','2026-07-20',netCredit.current,netCredit.charges,creditDetail);
assert.equal(linkedJuly.m.carrierAmounts.full,104.91);assert.equal(linkedJuly.m.carrierAmounts.own,55);assert.equal(JSON.stringify(ctx.window.ledger(linkedCredit,'2026-12-30')),initialCash);
p.validate(JSON.parse(JSON.stringify(linkedCredit)));
assert.throws(()=>p.recordMonth(linkedCredit,'2026-07','','2026-07-20',netCredit.current,netCredit.charges,creditDetail),/Unlock/);
p.byMonth(linkedCredit,'2026-07').m.unlocked=true;
p.recordMonth(linkedCredit,'2026-07','','2026-07-20',netCredit.current,netCredit.charges,creditDetail);
assert.equal(JSON.stringify(ctx.window.ledger(linkedCredit,'2026-12-30')),initialCash);
p.validate(linkedCredit);
assert.equal(p.billDetailCharges({...creditDetail,previousBalance:0,statementTotal:-571.03}).remaining,0);
// Record the statement cash without modifying the signed responsibilities, schedule or previous bill.
const beforeMembers=JSON.stringify(p.members(creditState));
const vals={amount:0,full:0,paymentDate:'2026-07-20',markPaid:true,cashDate:'2026-07-22'};
assert.throws(()=>ctx.window.saveBillOccurrence(july.b,july.key,{...vals,carrierCashAmount:0}),/statement amount/);
ctx.window.saveBillOccurrence(july.b,july.key,{...vals,carrierCashAmount:104.91});
p.validate(creditState);
assert.equal(july.b.cashPaidAmounts[july.key],104.91);
assert.equal(ctx.window.billFullAmount(july.b,july.key),0);
assert.equal(ctx.window.billAmount(july.b,july.key),0);
assert.equal(JSON.stringify(p.members(creditState)),beforeMembers);
assert.equal(JSON.stringify(p.byMonth(creditState,'2026-06').b),oldJune);
assert.equal(ctx.window.ledger(creditState,'2026-12-30').billPayments,104.91);
assert(api.collect(creditState,{type:'phone',months:['2026-07']},'2026-12-30').phone.rows.every(r=>r.paid&&!r.credit));
july.b.phoneMonths[july.key].unlocked=true;
p.recordMonth(creditState,'2026-07','','2026-07-20',netCredit.current,netCredit.charges,creditDetail);
p.validate(creditState);
assert.equal(july.b.cashPaidAmounts[july.key],104.91);
// Correct payment date, not the scheduled expense or historical payments.
ctx.window.saveBillOccurrence(july.b,july.key,{amount:0,full:0,paymentDate:'2026-07-20',actualPaymentDate:'2026-07-23',carrierCashAmount:104.91});
assert.equal(july.b.cashPaidDates[july.key],'2026-07-23');
assert.equal(july.b.cashPaidAmounts[july.key],104.91);
// Legacy incorrectly recorded zero is accepted; explicit correction restores actual cash.
july.b.cashPaidAmounts[july.key]=0;p.validate(creditState);
ctx.window.saveBillOccurrence(july.b,july.key,{amount:0,full:0,paymentDate:'2026-07-20',actualPaymentDate:'2026-07-23',carrierCashAmount:104.91});
assert.equal(july.b.cashPaidAmounts[july.key],104.91);
ctx.window.billSetPaid(july.b,july.key,false);p.validate(creditState);
assert.equal(ctx.window.ledger(creditState,'2026-12-30').billPayments,0);
assert.equal(JSON.stringify(p.members(creditState)),beforeMembers);
// Verify the actual Bills inline form is prefilled with the carrier cash target.
ctx.data=creditState;ctx.esc=String;ctx.money=n=>'$'+Number(n).toFixed(2);ctx.autoSaveDatabase=()=>true;
ctx.july=july;
const tile=vm.runInContext("billTile({b:july.b,key:july.key,date:july.key,amount:0,paid:false},0,'2026-12-30')",ctx);
assert.match(tile,/Amount paid<input name="full" type="number" value="104.91"/);
assert.match(tile,/New scheduled charges<input name="full" type="number" value="0.00"/);
vm.runInContext("commitInlineBill({b:july.b,key:july.key,date:july.key,amount:0,paid:false},{full:'104.91',cashDate:'2026-07-22'},true)",ctx);
assert.equal(july.b.cashPaidAmounts[july.key],104.91);p.validate(creditState);
assert.equal(JSON.stringify(p.members(creditState)),beforeMembers);
console.log('PASS net credit statement paid, corrected, undone and re-recorded without reallocating prior balances');

console.log('PASS reconciled signed credit month, historical carrier amount preservation, no new payable, signed balances and statement');
assert.match(phoneSource,/pfm-phone-bill-draft-v1:/);
assert.match(phoneSource,/Restore your unsaved /);
assert.match(phoneSource,/candidate.every\(\(r,i\)=>r.lineName===saved.rows\[i\]\?\.line&&r.ownerName===saved.rows\[i\]\?\.payer\)/);
assert.match(phoneSource,/commit\(s=>recordMonth\(s,month,selected,date,a.current,a.charges,d\)\);\s*forgetDraft\(\)/);
console.log('PASS account-scoped draft recovery safeguards');

// Account history migration preserves every receipt, own payment, unassigned cash record and balance.
const hist=structuredClone(state);hist.cards=[];
p.savePayment(hist,'2026-11',{phonePersonId:'self',date:'2026-12-01',amount:52.49,phoneNote:'My earlier payment'});
const oldBill=p.byMonth(hist,'2026-11');
oldBill.b.reimbursements[oldBill.key].push({date:'2026-11-25',amount:8.25,phoneNote:'Unassigned received'});
const beforeHistory=JSON.stringify(hist),beforeBalances=JSON.stringify(p.members(hist)),beforeLedger=JSON.stringify(ctx.window.ledger(hist,'2026-12-30')),count=p.payments(hist).length;
const migrated=p.migratePayments(hist);p.validate(migrated);
assert.equal(JSON.stringify(hist),beforeHistory,'migration does not mutate its source');
assert.equal(JSON.stringify(p.members(migrated)),beforeBalances);
assert.equal(JSON.stringify(ctx.window.ledger(migrated,'2026-12-30')),beforeLedger);
assert.equal(p.payments(migrated).length,count);
assert(p.payments(migrated).every(x=>x.account&&x.r.originalBillMonth));
assert.equal(p.migratePayments(migrated),migrated,'migration is idempotent');
const unassignedPayment=p.payments(migrated).find(x=>!x.r.phonePersonId);
assert.equal(unassignedPayment.r.amount,8.25);
p.saveAccountPayment(migrated,{phonePersonId:'a',date:'2026-11-25',amount:8.25,phoneNote:'Unassigned received'},unassignedPayment);
assert.equal(JSON.stringify(ctx.window.ledger(migrated,'2026-12-30')),beforeLedger);
assert.equal(p.payments(migrated).length,count);
const aBefore=p.members(migrated).find(r=>r.id==='a').balance;
p.saveAccountPayment(migrated,{phonePersonId:'a',date:'2026-12-25',amount:200,phoneNote:'Payment covering several months'});
assert.equal(p.members(migrated).find(r=>r.id==='a').balance,aBefore-20000);
const ref=p.payments(migrated).find(x=>x.r.phoneNote==='Payment covering several months');
assert(!ref.r.originalBillMonth);
p.saveAccountPayment(migrated,{phonePersonId:'a',date:'2026-12-26',amount:250,phoneNote:'Corrected'},ref);
assert.equal(p.members(migrated).find(r=>r.id==='a').balance,aBefore-25000);
assert.equal(p.members(migrated,'2026-12-25').find(r=>r.id==='a').balance,aBefore);
p.removePayment(migrated,p.payments(migrated).find(x=>x.r.id===ref.r.id));
assert.equal(p.members(migrated).find(r=>r.id==='a').balance,aBefore);
p.validate(migrated);
const cashBeforeOwn=JSON.stringify(ctx.window.ledger(migrated,'2026-12-30'));
p.saveAccountPayment(migrated,{phonePersonId:'self',date:'2026-12-30',amount:45,phoneNote:'My share'});
assert.equal(JSON.stringify(ctx.window.ledger(migrated,'2026-12-30')),cashBeforeOwn);
ctx.data=migrated;
const personal=api.collect(migrated,{type:'personal',months:['2026-11','2026-12']},'2026-12-30');
assert.equal(personal.totals.reimbursed,Math.round(ctx.window.ledger(migrated,'2026-12-30').reimbursements*100));
assert.equal(personal.receipts.length,p.payments(migrated).filter(x=>x.kind==='member').length);
assert(personal.receipts.every(x=>x.account));
assert(api.buildPdf(api.paginate(api.buildReport(personal))).length>1000);
const phoneModel=api.collect(migrated,{type:'phone',months:['2026-11','2026-12']},'2026-12-30');
assert.equal(phoneModel.phone.receipts.length,personal.receipts.length);
assert(api.buildPdf(api.paginate(api.buildReport(phoneModel))).length>1000);
const first={bills:[],phoneLines:{people:[{id:'a',name:'Alice'}],lines:[]}};
p.saveAccountPayment(first,{phonePersonId:'a',date:'2026-12-30',amount:100});
assert.equal(p.members(first).find(r=>r.id==='a').balance,-10000);p.validate(first);
assert(!first.bills.length);
const paymentEditor=phoneSource.slice(phoneSource.indexOf('function editPayment(ref)'),phoneSource.indexOf('function renderPhone()'));
assert(!paymentEditor.includes("select('Bill month'"));assert(!paymentEditor.includes("value(f,'month')"));assert.match(paymentEditor,/saveAccountPayment/);
console.log('PASS account payment migration, prior balances and cash totals, idempotence, unassigned receipts, edit/delete, overpayment, own payment, statements, prepayments without bills');
// Normalization invokes the migration for existing installed or synced data.
const syncSource=fs.readFileSync('app3.js','utf8');
vm.runInContext(syncSource.slice(syncSource.indexOf('function validateFinancialData('),syncSource.indexOf('function toast('))+'\n'+syncSource.slice(syncSource.indexOf('function normalize()'),syncSource.indexOf('function changed()')),ctx);
ctx.data=structuredClone(hist);
assert.equal(vm.runInContext('normalize()',ctx),true);
assert(ctx.data.phoneLines.paymentRecords.length===count);
assert.equal(vm.runInContext('normalize()',ctx),false);
assert.equal(JSON.stringify(p.members(ctx.data)),beforeBalances);
assert.equal(JSON.stringify(ctx.window.ledger(ctx.data,'2026-12-30')),beforeLedger);
console.log('PASS automatic migration during normalization and repeat load');


// Changing a shared display name affects existing and future occurrences without changing any payment.
const named={cards:[],bills:[],phoneLines:{people:[],lines:[line('nn','Own phone','self')],settings:{carrier:'Verizon',selfName:'Me',dueDay:20}}};
const namedCharges=[{lineId:'nn',lineName:'Own phone',personId:'self',ownerName:'Me',service:50,device:0,insurance:0,taxes:0,adjustment:0}];
const originalNamed=p.recordMonth(named,'2026-10','','2026-10-20',50,namedCharges);
ctx.window.saveBillOccurrence(originalNamed.b,originalNamed.key,{amount:50,full:50,paymentDate:'2026-10-20',markPaid:true,cashDate:'2026-10-21'});
const snapshot=JSON.stringify(named.bills);
p.saveBillingSettings(named,{...p.settings(named),billName:'My family mobile plan'});
assert.equal(JSON.stringify(named.bills),snapshot);
const nextNamed=p.recordMonth(named,'2026-11','','2026-11-20',50,namedCharges);
assert.equal(nextNamed.b.name,'My family mobile plan');
p.validate(named);
assert.equal(originalNamed.b.cashPaidAmounts[originalNamed.key],50);
console.log('PASS shared custom bill name preserves paid history and names new monthly bills');


// Exercise the exact disclosure markup without altering financial data or the detailed line rows.
const responsibilitySource=fs.readFileSync('phone.js','utf8');
const disclosureCode=responsibilitySource.slice(responsibilitySource.indexOf('function responsibilityRows('),responsibilitySource.indexOf('function renderPhone()'));
const disclosureCtx={fields:['service','device','insurance','taxes','adjustment'],e:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),mny:x=>'$'+Number(x).toFixed(2),total:rows=>rows.reduce((n,r)=>n+['service','device','insurance','taxes','adjustment'].reduce((v,k)=>v+Math.round((r[k]||0)*100),0),0),dollars:n=>n/100};
vm.createContext(disclosureCtx);
vm.runInContext(disclosureCode,disclosureCtx);
const breakdown=[{p:{id:'a',name:'Alice & family'},rows:[{lineName:'Line A',service:30,device:10,adjustment:-5},{lineName:'Line B',service:25}]},{p:{id:'b',name:'Bob'},rows:[{lineName:'Line C',service:40}]}];
const collapsed=disclosureCtx.responsibilityRows(breakdown,'2026-12',new Set());
assert.equal((collapsed.match(/<details /g)||[]).length,2);
assert(!/<details[^>]* open>/.test(collapsed));
assert.match(collapsed,/<summary><strong>Alice &amp; family<\/strong><strong class="phone-payer-total">\$60\.00<\/strong>/);
assert.match(collapsed,/<summary><strong>Bob<\/strong><strong class="phone-payer-total">\$40\.00<\/strong>/);
assert(!/<summary>[^]*?Line A[^]*?<\/summary>/.test(collapsed.split('</summary>')[0]+'</summary>'));
assert.match(collapsed,/<div class="phone-payer-lines"><div class="phone-between phone-line-row"><span>Line A <small>service \$30\.00 · device \$10\.00 · adjustment \$-5\.00<\/small><\/span><strong>\$35\.00/);
const expanded=disclosureCtx.responsibilityRows(breakdown,'2026-12',new Set(['b']));
assert.match(expanded,/data-phone-payer="b" data-phone-payer-month="2026-12" open>/);
assert.match(expanded,/data-phone-payer="a" data-phone-payer-month="2026-12">/);
assert.match(responsibilitySource,/filter\(d=>d\.dataset\.phonePayerMonth===periodKey\)/);
const phonePageRenderer=responsibilitySource.slice(responsibilitySource.indexOf('function renderPhone()'),responsibilitySource.indexOf('function renderTx()'));
assert(!phonePageRenderer.includes("section('bill-details'"));
assert(!phonePageRenderer.includes('x.m.detail.shared'));
assert.match(phonePageRenderer,/Net credit month\. Record the actual carrier statement payment/);
assert.match(phonePageRenderer,/Unlock responsibilities/);
const monthlyEditor=responsibilitySource.slice(responsibilitySource.indexOf('function editBill()'),responsibilitySource.indexOf('function editPayment('));
assert.match(monthlyEditor,/billDetailDraft/);
assert.match(monthlyEditor,/Account-wide charges &amp; credits|Account-wide charges & credits/);
console.log('PASS compact monthly payer disclosures, unchanged line breakdown, totals and month-scoped expansion');


// The layered important shared control rule must not constrain a multiline payment note.
const paymentLayout=fs.readFileSync('index.html','utf8');
const sharedLabelRule=paymentLayout.indexOf('/* Align label rows and size all shared Phone Lines editor controls consistently. */');
const layerEnd=paymentLayout.indexOf('\n}\n.phone-actions',sharedLabelRule);
assert(sharedLabelRule>=0&&layerEnd>sharedLabelRule);
const sameLayer=paymentLayout.slice(sharedLabelRule,layerEnd);
assert.match(sameLayer,/grid-template-rows:minmax\(0,1fr\) 44px!important/);
assert.match(sameLayer,/html body #phoneEditor\.phone-payment-dialog \.phone-editor-fields>label\.phone-payment-note\{grid-template-rows:auto auto!important/);
assert.match(sameLayer,/\.phone-payment-note>textarea\{[^}]*min-height:80px!important;resize:vertical/);
assert.match(sameLayer,/phone-payment-dialog>form\{display:grid!important;[^}]*gap:12px/);
assert.match(sameLayer,/phone-payment-dialog>form>\.phone-actions\{position:static!important/);
assert.match(sameLayer,/@media\(max-width:370px\)\{html body #phoneEditor\.phone-payment-dialog \.phone-editor-fields\{grid-template-columns:minmax\(0,1fr\)!important/);
assert.equal((paymentLayout.match(/label\.phone-payment-note\{grid-template-rows:auto auto!important/g)||[]).length,1);
assert.match(paymentLayout,/<dialog id="phoneEditor">[^]*?<form><div class="phone-editor-fields"><\/div><p class="phone-error" role="alert"><\/p><div class="phone-actions">/);
console.log('PASS payment note grows in the correct CSS layer and footer remains in normal form flow');


// Multi-month summary reconciles new charges and actual payments without re-counting carried balance.
const periodLine=(id,personId,amount)=>({lineId:id,lineName:id,personId,ownerName:personId,service:0,device:0,insurance:0,taxes:0,adjustment:amount});
const periodFixture={bills:[
 {id:'oct',name:'Verizon Phone Family Plan',category:'personal',phoneCreated:true,paid:{'2026-10-20':true},cashPaidDates:{'2026-10-20':'2026-11-02'},cashPaidAmounts:{'2026-10-20':100},phoneMonths:{'2026-10-20':{month:'2026-10',total:100,charges:[periodLine('one','self',40),periodLine('two','a',60)],detail:{statementTotal:100}}}},
 {id:'nov',name:'Verizon Phone Family Plan',category:'personal',phoneCreated:true,paid:{'2026-11-20':true},cashPaidDates:{'2026-11-20':'2026-12-01'},cashPaidAmounts:{'2026-11-20':220},phoneMonths:{'2026-11-20':{month:'2026-11',total:120,charges:[periodLine('one','self',50),periodLine('two','a',70)],detail:{statementTotal:220,previousBalance:100}}}},
 {id:'dec',name:'Verizon Phone Family Plan',category:'personal',phoneCreated:true,paid:{},phoneMonths:{'2026-12-20':{month:'2026-12',total:80,charges:[periodLine('one','self',30),periodLine('two','a',50)]}}},
 {id:'internet',name:'Verizon Home Internet',category:'personal',paid:{'2026-12-20':true},cashPaidDates:{'2026-12-20':'2026-12-20'},cashPaidAmounts:{'2026-12-20':99}},
 ],phoneLines:{people:[{id:'a',name:'Alice'}],lines:[],settings:{carrier:'Verizon',selfName:'Me',dueDay:20},paymentRecords:[
 {id:'r1',phonePersonId:'a',date:'2026-10-04',amount:10},
 {id:'r2',phonePersonId:'a',date:'2026-12-12',amount:70,originalBillMonth:'2026-11'},
 {id:'r3',phonePersonId:'self',date:'2026-12-20',amount:25},
 {id:'r4',date:'2026-12-22',amount:5},
 {id:'r5',phonePersonId:'a',date:'2026-12-31',amount:100},
 {id:'r6',phonePersonId:'a',date:'2026-09-01',amount:15}
 ]}};
const untouched=JSON.stringify(periodFixture);
let period=p.periodSummary(periodFixture,['2026-10','2026-12','2026-12'],'2026-12-30');
assert.equal(period.net,18000);assert.equal(period.own,7000);assert.equal(period.others,11000);
assert.equal(period.carrierPaid,22000);assert.equal(period.received,8500);assert.equal(period.ownPaid,2500);
assert.equal(period.paid,1);assert.equal(period.unpaid,1);assert.equal(period.missing,0);
assert.deepEqual(Array.from(period.charges,r=>r.billMonth),['2026-10','2026-10','2026-12','2026-12']);
period=p.periodSummary(periodFixture,['2026-10','2026-11','2026-12'],'2026-12-30');
assert.equal(period.net,30000);assert.equal(period.own,12000);assert.equal(period.others,18000);assert.equal(period.carrierPaid,32000);assert.equal(period.received,8500);
assert.equal(period.paid,2);assert.equal(period.unpaid,1);
assert.deepEqual(Array.from(p.recordedMonths(periodFixture,'2026-12-30')),['2026-09','2026-10','2026-11','2026-12']);
assert.equal(p.periodSummary(periodFixture,['2026-09'],'2026-12-30').received,1500);
assert.equal(p.periodSummary(periodFixture,['2026-09'],'2026-12-30').missing,1);
assert.equal(JSON.stringify(periodFixture),untouched);
assert.match(responsibilitySource,/openBillMonths\(\{months:phoneMonths\?\?recordedMonths\(data\),allowAll:true/);
assert.match(responsibilitySource,/phoneMonths=\[m\]/);
disclosureCtx.billMonthLabel=(m)=>m;const expandedPeriod=disclosureCtx.responsibilityRows([{p:{id:'a',name:'Alice'},rows:[{lineName:'Line A',billMonth:'2026-10',service:30},{lineName:'Line A',billMonth:'2026-12',service:20}]}],'2026-10,2026-12',new Set(['a']),true);
assert.match(expandedPeriod,/phone-charge-month">2026-10/);
assert.match(expandedPeriod,/phone-charge-month">2026-12/);
assert.match(expandedPeriod,/phone-payer-total">\$50\.00/);
console.log('PASS non-contiguous multi-month charges and dated payment totals, account-wide separation, prior balances, current cutoff and date-labelled responsibility details');


// All balance rows share a single layout for zero, credit, own and unpaid amounts.
disclosureCtx.SELF='self';
const balancesMarkup=[
 {id:'a',name:'Alice',charged:135146,received:135146,balance:0},
 {id:'b',name:'Bob',charged:20937,received:28250,balance:-7313},
 {id:'self',name:'Me',charged:68244,received:68244,balance:0},
 {id:'c',name:'Carol',charged:10000,received:8000,balance:2000}
].map(disclosureCtx.outstandingBalanceRow);
assert(balancesMarkup.every(x=>/<div class="phone-person phone-balance-row"><strong class="phone-balance-name">[^]*?<\/strong><strong class="phone-balance-value">[^]*?<\/strong><small class="phone-balance-info">/.test(x)));
assert.match(balancesMarkup[1],/Credit \$73\.13/);assert.match(balancesMarkup[2],/My payments/);
assert.match(balancesMarkup[3],/\$20\.00/);
assert.match(html,/#phoneContent \.phone-balance-row\{display:grid;grid-template-columns:minmax\(0,1fr\) max-content/);
assert.match(html,/#phoneContent \.phone-balance-value\{text-align:right;white-space:nowrap/);
assert.match(html,/#phoneContent \.phone-balance-info\{grid-column:1\/-1/);
console.log('PASS identical balance card structure with right aligned credit, zero and positive values');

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

// Header layout: preserve native month input and independent compact controls.
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/<div class="phone-month"><label for="phoneMonth">Billing month<\/label><button[^>]*id="phonePrev"[^>]*>[^<]*<\/button><div class="phone-month-field"><input id="phoneMonth" type="month"[^>]*><\/div><button[^>]*id="phoneNext"/);
assert.match(html,/#phone \.phone-month\{[^}]*grid-template-columns:44px minmax\(0,1fr\) 44px!important/);
assert.match(html,/#phone \.phone-month>button\{[^}]*min-width:0!important;max-width:44px!important/);
assert.match(html,/#phone #phoneMonth\{[^}]*width:100%!important;min-width:0!important;max-width:100%!important/);
assert.match(html,/@media\(max-width:700px\)\{\s*html body #phone \.phone-head\{grid-template-columns:minmax\(0,1fr\)!important/);
assert.match(html,/#phone \.phone-month-field\{[^}]*height:44px!important;min-height:44px!important;max-height:44px!important;[^}]*overflow:hidden!important/);
assert.match(html,/#phone #phoneMonth\{[^}]*appearance:none!important;position:absolute!important;inset:0!important;[^}]*height:100%!important;min-height:0!important;max-height:100%!important;[^}]*padding:0!important;border:0!important/);
console.log('PASS responsive Phone Lines month picker layout and native-control containment safeguards');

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

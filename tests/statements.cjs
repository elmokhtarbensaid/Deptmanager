const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app1.js','utf8'),billCode=app.slice(app.indexOf('function billISO('),app.indexOf('function renderBills('));
const ctx={window:{},TextEncoder,Intl,Date,console,data:{}};vm.createContext(ctx);
const minimumCode=app.slice(app.indexOf('function cardMinimum('),app.indexOf('function sortedTx('));
vm.runInContext(billCode+'\n'+minimumCode+'\n'+fs.readFileSync('phone.js','utf8')+'\n'+fs.readFileSync('app6.js','utf8'),ctx);
const api=ctx.window.financeStatements;
const bill=(id,name,category,amount,start,extra={})=>({id,name,category,amount,start,frequency:'once',paid:{},...extra});
ctx.data={
 bills:[
  bill('rental','Limousine Car Rental','business',425,'2026-12-01',{frequency:'weekly',paid:{'2026-12-01':true,'2026-12-08':true,'2026-12-15':true},paymentDates:{'2026-12-15':'2026-12-19'},cashPaidDates:{'2026-12-01':'2026-12-02','2026-12-08':'2026-12-08','2026-12-15':'2026-12-19'},cashPaidAmounts:{'2026-12-01':425,'2026-12-08':425,'2026-12-15':425}}),
  bill('prev','Prior month payment','business',100,'2026-11-30',{paid:{'2026-11-30':true},cashPaidDates:{'2026-11-30':'2026-12-01'},cashPaidAmounts:{'2026-11-30':100}}),
  bill('later','Paid in January','business',200,'2026-12-31',{paid:{'2026-12-31':true},cashPaidDates:{'2026-12-31':'2027-01-02'},cashPaidAmounts:{'2026-12-31':200}}),
  bill('phone','Verizon Phone Family Plan','personal',153.86,'2026-12-20',{shared:true,fullAmount:438.92,paid:{'2026-12-20':true},cashPaidDates:{'2026-12-20':'2026-12-20'},cashPaidAmounts:{'2026-12-20':438.92},reimbursements:{'2026-12-20':[{amount:100,date:'2026-11-28'},{amount:185.06,date:'2026-12-18'}]}}),
  bill('gas','Business Vehicle Gas','business',200,'2026-12-21',{amountType:'variable'}),
  bill('home','Home rent','personal',1200,'2026-12-01',{paid:{'2026-12-01':true},cashPaidDates:{'2026-12-01':'2026-12-01'},cashPaidAmounts:{'2026-12-01':1200}}),
  bill('legacy','Legacy insurance','personal',50,'2026-12-05',{paid:{'2026-12-05':true},paidDates:{'2026-12-05':'2026-12-07'}}),
 ],
 cards:[{name:'Test Visa',transactions:[{type:'payment',date:'2026-12-10',amount:300},{type:'purchase',date:'2026-12-11',amount:50},{type:'payment',date:'2027-01-01',amount:10}]}],
 incomes:[{source:'Uber',amount:500,date:'2026-12-05',note:'Trip earnings'},{source:'Lyft',amount:200,date:'2026-12-06'},{source:'Uber',amount:100,date:'2027-01-01'}],
 goals:[{name:'Trip overseas',current:500,contributions:[{amount:222.23,date:'2026-12-18'},{amount:100,date:'2027-01-01'}]}],
 fundsBalance:{manualAmount:523.5,date:'2026-12-18'}
};
const baseline=JSON.stringify(ctx.data),now='2027-01-04';
const model=(type,from='2026-12-01',to='2026-12-31',billId='')=>api.collect(ctx.data,{type,from,to,billId},now);
let n=0;const test=(name,fn)=>{fn();console.log('PASS '+name);n++};
test('Business due and payments use independent dates, amounts, and categories',()=>{
 const m=model('business');assert.equal(m.schedule.length,7);assert.equal(m.totals.due,252500);assert.equal(m.totals.grossPaid,137500);assert.equal(m.totals.unpaid,125000);assert.equal(m.totals.paidDue,127500);assert.equal(m.payments.filter(r=>r.name==='Limousine Car Rental').length,3);
 assert.equal(m.schedule.filter(r=>r.key==='2026-12-15').length,1);assert.equal(m.schedule.find(r=>r.key==='2026-12-15').date,'2026-12-19');assert(m.schedule.find(r=>r.name==='Business Vehicle Gas').estimated);assert(m.payments.find(r=>r.name==='Prior month payment'));assert(!m.payments.find(r=>r.name==='Paid in January'));
});
test('Cross-year payment appears once in January, not as a December cash payment',()=>{
 const m=model('business','2027-01-01','2027-01-31');assert(m.payments.find(r=>r.name==='Paid in January'));assert(!m.schedule.find(r=>r.name==='Paid in January'));
});
test('Shared full payment vs own share and reimbursement received by event date',()=>{
 const m=model('personal');assert.equal(m.totals.due,140386);assert.equal(m.totals.grossPaid,168892);assert.equal(m.totals.reimbursed,18506);assert.equal(m.totals.net,150386);assert.equal(m.shared[0].received,28506);assert.equal(m.shared[0].outstanding,0);assert.equal(m.receipts.length,1);assert(m.payments.find(r=>r.name==='Legacy insurance').legacy);
});
test('Future cash events excluded and upcoming kept separate',()=>{
 const m=api.collect(ctx.data,{type:'business',from:'2026-12-01',to:'2026-12-31'},'2026-12-18');
 assert.equal(m.totals.grossPaid,95000);assert.equal(m.schedule.find(r=>r.key==='2026-12-15').status,'Upcoming');assert.equal(m.cutoff,'2026-12-18');
});
test('Individual bill filter is read-only and retains independent cash events',()=>{
 const m=model('business','2026-12-01','2026-12-31','prev');assert.equal(m.schedule.length,0);assert.equal(m.payments.length,1);assert.equal(m.totals.grossPaid,10000);
});
test('Debt, income, and savings are separate, only recorded movements counted',()=>{
 const m=model('all');assert.equal(m.totals.debt,30000);assert.equal(m.totals.income,70000);assert.equal(m.totals.savings,22223);assert.equal(m.totals.grossPaid,306392);assert.equal(m.totals.net,287886);assert.equal(model('debt').schedule.length,0);
});
test('Date-range validation and empty ranges',()=>{
 assert.throws(()=>model('business','2026-02-30','2026-12-31'));assert.throws(()=>model('business','2026-12-31','2026-01-01'));
 const m=model('business','2025-01-01','2025-12-31');assert.equal(m.totals.due,0);assert.equal(m.monthly.length,12);
});
test('All categories are reportable and report section filters work',()=>{
 for(const type of Object.keys(api.types)){const m=model(type),r=api.buildReport(m,[]);assert.equal(r.sections.length,['business','personal','bills','creditCards'].includes(type)?0:type==='phone'?4:['all','bills','cards','transactions'].includes(type)?2:1);const pages=api.paginate(api.buildReport(m));assert(pages.length>=1);assert(api.buildPdf(pages).length>1000)}
});
test('Shared details are conditional in all statement sections and PDF text',()=>{
 const noShared=report=>{const text=JSON.stringify(report);assert(!/your share|own bills|own due|unpaid own|full amount|full paid|reimburse|net outflow|net bill outflow|shared bill/i.test(text));};
 const options=api.defaults.filter(x=>x!=='shared');
 noShared(api.buildReport(model('all'),options));
 noShared(api.buildReport(model('business')));
 noShared(api.buildReport(model('personal','2026-12-01','2026-12-31','home')));
 const shared=api.buildReport(model('personal'),[...api.billStatementDefaults,'shared']);
 assert(shared.sections.some(s=>s.title==='Shared bill breakdown'));
 assert(shared.sections.some(s=>s.title==='Reimbursement payment history'));
 const simple=api.buildReport(model('business'));
 assert.deepEqual(Array.from(simple.sections[0].cards,r=>r[0]),['Total billed','Total payments','Outstanding','Monthly average']);
 const pdf=Buffer.from(api.buildPdf(api.paginate(api.buildReport(model('all'),options)))).toString();
 assert(!/Your share|Reimbursement|Original |Full paid/.test(pdf));
});
test('Rescheduled paid bill retains actual payment date and hides original date',()=>{
 const state=JSON.parse(baseline),b=state.bills[0];b.cashPaidDates['2026-12-15']='2026-12-16';
 const old=ctx.data;ctx.data=state;
 try{
 const m=api.collect(state,{type:'business',from:'2026-12-01',to:'2026-12-31',billId:'rental'},now);
 const r=api.buildReport(m),history=r.sections.find(s=>s.title==='Detailed bill and payment history');
 const row=history.rows.find(r=>r[1]==='2026-12-19');
 assert.equal(row[0],'Limousine Car Rental');assert.equal(row[2],'2026-12-16');
 assert.equal(row[4],'$425.00');
 assert(!JSON.stringify(r).includes('Original '));
 assert.equal(history.rows.filter(r=>r[1]==='2026-12-19').length,1);
 }finally{ctx.data=old}
});
test('Paid chart distributes May to December bills by due month even when recorded together',()=>{
 const state={bills:[]};const old=ctx.data;
 for(let month=5;month<=12;month++){const date='2026-'+String(month).padStart(2,'0')+'-01';state.bills.push(bill('r'+month,'Limousine Car Rental','business',425,date,{paid:{[date]:true},cashPaidDates:{[date]:'2026-12-19'},cashPaidAmounts:{[date]:425}}))}
 ctx.data=state;
 try{
 const m=api.collect(state,{type:'business',from:'2026-01-01',to:'2026-12-31'},'2026-12-19');
 const r=api.buildReport(m,['charts']),chart=r.sections.find(s=>s.kind==='chart');
 assert.equal(chart.title,'Paid bills by due month');
 assert.deepEqual(Array.from(chart.data,p=>p[1]),[0,0,0,0,42500,42500,42500,42500,42500,42500,42500,42500]);
 assert.equal(m.monthly[11].grossPaid,340000);
 assert(m.payments.every(p=>p.date==='2026-12-19'));
 assert.equal(chart.data.reduce((sum,p)=>sum+p[1],0),m.totals.paidDue);
 }finally{ctx.data=old}
});
test('Report generation never mutates financial records',()=>assert.equal(JSON.stringify(ctx.data),baseline));
test('Multi-page layout repeats headings and keeps all row text inside the page',()=>{
 const m=model('all','2026-01-01','2026-12-31'),r=api.buildReport(m),pages=api.paginate(r);
 assert(pages.length>1);for(const page of pages){assert(page.some(o=>o.type==='text'&&o.s.startsWith('Page ')));for(const op of page){assert(op.top>=0&&op.top<792);assert(op.x>=0&&op.x<=612);if(op.type==='rect')assert(op.top+op.h<=792)}}
 const pdf=api.buildPdf(pages);assert.equal(Buffer.from(pdf).subarray(0,8).toString(),'%PDF-1.4');if(process.env.STATEMENT_TEST_PDF)fs.writeFileSync(process.env.STATEMENT_TEST_PDF,pdf);
 const long=api.paginate({title:'Long row',subtitle:'Example',generated:'2026-12-19',sections:[{kind:'table',title:'Long notes',headers:['Note'],widths:[540],right:[],note:'',rows:[['A very long note '.repeat(900)]]}]});
 assert(long.length>1);assert(long.slice(1).some(p=>p.some(o=>o.s==='Long notes (continued)')));
});
test('Statement responsive styles are actual DOM styles, never embedded in a script',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const style=html.match(/<style id="finance-statements-v\d+">([\s\S]*?)<\/style>/);
 assert(style);for(const script of html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi))assert(!script[0].includes(style[0]));
 assert(style.index>html.lastIndexOf('</script>'));
 assert(style[1].includes('width:min(100%,612px)!important'));
 assert(style[1].includes('.statement-actual-size .finance-statement-page{width:612px!important;max-width:none!important}'));
 assert.match(style[1],/overflow-x:auto/);
 assert.match(html,/id="financeStatementPreview"/);
});
test('Save unchanged historical actual date and amount removes asterisk only for that record',()=>{
 const old=ctx.data;ctx.data={cards:[],bills:[bill('rent','Home Rent','personal',1200,'2026-12-01',{paid:{'2026-12-01':true},paidDates:{'2026-12-01':'2026-12-01'}}),bill('old','Other','personal',390,'2026-12-02',{paid:{'2026-12-02':true},paidDates:{'2026-12-02':'2026-12-02'},cashPaidSources:{'2026-12-02':'inferred'},cashPaidDates:{'2026-12-02':'2026-12-02'},cashPaidAmounts:{'2026-12-02':390}})]};
 try{
  const report=id=>api.buildReport(api.collect(ctx.data,{type:'personal',from:'2026-12-01',to:'2026-12-31',billId:id},'2026-12-19'));
  const rows=r=>r.sections.filter(s=>s.title==='Detailed bill and payment history');
  assert(rows(report('rent')).every(s=>JSON.stringify(s.rows).includes('*')));
  vm.runInContext("saveBillOccurrence(data.bills[0],'2026-12-01',{amount:1200,full:1200,paymentDate:'2026-12-01',actualPaymentDate:'2026-12-01'})",ctx);
  assert.equal(ctx.data.bills[0].cashPaidSources['2026-12-01'],'explicit');assert.equal(ctx.data.bills[0].cashPaidAmounts['2026-12-01'],1200);
  assert(rows(report('rent')).every(s=>!JSON.stringify(s.rows).includes('*')&&!s.note.includes('*')));
  assert(rows(report('old')).every(s=>JSON.stringify(s.rows).includes('*')));
  vm.runInContext("saveBillOccurrence(data.bills[1],'2026-12-02',{amount:390,full:390,paymentDate:'2026-12-02',actualPaymentDate:'2026-12-02'})",ctx);
  assert(rows(report('old')).every(s=>!JSON.stringify(s.rows).includes('*')));
  const snapshot=JSON.stringify(ctx.data);assert.throws(()=>vm.runInContext("saveBillOccurrence(data.bills[0],'2026-12-01',{amount:1200,full:1200,paymentDate:'2026-12-01',actualPaymentDate:'9999-12-01'})",ctx));assert.equal(JSON.stringify(ctx.data),snapshot);
 }finally{ctx.data=old}
});
test('Payment plan statement shows finite installments and exact recorded payment history',()=>{
 const old=ctx.data;
 try{
  const b=bill('installment','Klarna','personal',140.02,'2026-12-24',{frequency:'monthly',amountType:'installment',paid:{'2026-12-24':true},actual:{'2026-12-24':140.02},cashPaidDates:{'2026-12-24':'2026-12-20'},cashPaidAmounts:{'2026-12-24':140.02},cashPaidSources:{'2026-12-24':'explicit'},installment:{balance:359.98,asOf:'2026-12-20',paidAtAnchor:14002,interestType:'included',apr:0}});
  ctx.data={cards:[],bills:[b]};const before=JSON.stringify(ctx.data);
  const m=model('personal','2026-12-01','2027-12-31');assert.equal(m.schedule.length,4);assert.equal(m.totals.due,50000);assert.equal(m.totals.grossPaid,14002);assert.equal(m.schedule.at(-1).own,7994);assert.equal(m.payments[0].date,'2026-12-20');assert.equal(JSON.stringify(ctx.data),before);
 }finally{ctx.data=old}
});
test('Card reports preserve opening balances, transaction order, card selection and current minimums',()=>{
 const state={cards:[
 {id:'a',name:'Visa',issuer:'Test',startingBalance:1000,creditLimit:3000,apr:24,dueDay:15,transactions:[
 {id:'1',type:'purchase',date:'2026-10-01',amount:200},
 {id:'2',type:'payment',date:'2026-12-01',amount:150,description:'December payment'},
 {id:'3',type:'credit',date:'2026-12-01',amount:50},
 {id:'4',type:'interest',date:'2026-12-02',amount:20},
 {id:'5',type:'payment',date:'2027-01-15',amount:100}]},
 {id:'b',name:'Mastercard',startingBalance:400,creditLimit:1000,dueDay:10,transactions:[{id:'6',type:'payment',date:'2026-12-03',amount:100}]}],
 minimumAmountOverrides:{'a|2027-01-15':45}};
 const before=JSON.stringify(state),opts={from:'2026-12-01',to:'2026-12-31',cardId:'a'};
 const h=api.collect(state,{...opts,type:'transactions'},now);
 assert.equal(h.chosenCard,'Visa');assert.deepEqual(Array.from(h.transactions,r=>r.balanceAfter),[105000,100000,102000]);
 assert.deepEqual(Array.from(h.transactions,r=>r.signed),[-15000,-5000,2000]);
 const report=api.buildReport(h);assert.equal(report.sections[1].rows.length,3);assert.equal(report.sections[1].rows[0][2],'December payment');
 assert.equal(api.collect(state,{...opts,type:'transactions',cardId:'',from:'2026-01-01',to:'2027-12-31'},now).transactions.length,5);
 const p=api.collect(state,{...opts,type:'debt'},now);assert.equal(p.totals.debt,15000);assert.equal(p.debt[0].balanceAfter,105000);
 const b=api.collect(state,{type:'cards',cardId:'a'},now);assert.equal(b.from,now);assert.equal(b.cardBalances[0].amount,102000);assert.equal(b.cardBalances[0].minimum,4500);
 assert.equal(api.collect(state,{type:'cards'},now).cardBalances.length,2);assert.equal(JSON.stringify(state),before);
 for(const m of [h,p,b])assert(api.buildPdf(api.paginate(api.buildReport(m))).length>1000);
});
test('All statement entry points are centralized and all inline scripts compile',()=>{
 const html=fs.readFileSync('index.html','utf8');
 for(const obsolete of ['statementDialog','id="statementPreview"','report-print','window.print'])assert(!html.includes(obsolete),obsolete);
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(match[2].trim())new vm.Script(match[2]);
 assert.equal((html.match(/id="settings-account-controls-v189"/g)||[]).length,1);
 const statementMenu=html.split('id="financeStatementType"')[1].split('</select>')[0];for(const kind of Object.keys(api.visibleTypes))assert(statementMenu.includes('<option value="'+kind+'">'+api.visibleTypes[kind].replace(/&/g,'&amp;')+'</option>'));assert(!statementMenu.includes('Business bills'));assert(!statementMenu.includes('Personal bills'));assert(!statementMenu.includes('All bills'));for(const old of ['Credit card balances','Credit card payments','Detailed card transactions','Income received','Savings contributions'])assert(!statementMenu.includes(old));
 assert(html.includes('id="financeStatementCard"'));assert(html.includes('id="billMonthsEvery"'));assert(fs.readFileSync('app6.js','utf8').includes("allLabel:'All recorded dates'"));assert(!html.includes('id="financeStatementPeriod"'));assert(!html.includes('id="financeStatementMonthsSummary"'));assert.match(html,/id="financeStatementType" class="secondary multi-filter-button"/);
});
test('Settings cards preserve all controls, theme persistence and account actions',()=>{
 const html=fs.readFileSync('index.html','utf8'), markup=html.split('<section id="settings"')[1].split('</section></main>')[0];
 for(const id of ['appLockSettings','appLockDelay','appLockDelayWrap','appLockDelayStatus','appBiometricWrap','appBiometricSetup','appBiometricStatus','appLockSettingsBtn','appLockNowBtn','debtTheme','settingsCheckUpdates','settingsApplyUpdate','releaseStatus','settingsInstalledBuild','importJsonBtn','downloadBtn','jsonFileInput','openBtn','saveBtn']){
  assert.equal(markup.split('id="'+id+'"').length,2,id);
 }
 const header=html.split('<header class="topbar">')[1].split('</header>')[0];
 for(const id of ['syncNowBtn','accountBtn','settingsSignOutBtn','status','syncAccountInline','headerAccountToggle','headerAccountMenu']){assert.equal(header.split('id="'+id+'"').length,2,id);assert(!markup.includes('id="'+id+'"'),id)}
 for(const cls of ['settings-security','settings-appearance','settings-updates','settings-account'])assert(markup.includes(cls));
 assert(!markup.includes('class="settings-row"'));assert(!markup.includes('settings-json-select'));
 assert.match(markup,/id="settingsApplyUpdate"[^>]*hidden/);
 assert.match(markup,/id="settingsToolbar" hidden/);
 const script=html.split('<script id="settings-bindings-v241">')[1].split('</script>')[0];
 const nodes=Object.fromEntries(['debtTheme','syncNowBtn','accountBtn','settingsSignOutBtn','signOutBtn'].map(k=>[k,{}]));
 assert.match(markup,/id="debtTheme"[^>]*aria-controls="themePicker"/);
 const bar={},options=[],close={},label={};
 let watcher,clicked=0,storage;nodes.signOutBtn.click=()=>clicked++;
 const make=()=>({dataset:{},style:{},setAttribute(k,v){this[k]=v},append(){},focus(){},querySelector(){return label}});
 assert(!html.split('</header>')[0].includes('aria-controls="themePicker"'));
 nodes.debtTheme={...make(),id:'debtTheme'};
 nodes.themePicker={querySelector:s=>s==='#closeTheme'?close:options.find(o=>o['aria-pressed']==='true'),querySelectorAll:()=>options,append:o=>options.push(o),showModal(){this.open=true},close(){this.open=false}};
 const theme=new Map([['debt-theme','obsidian']]),ctx={user:{uid:'test'},window:{addEventListener(k,cb){if(k==='storage')storage=cb}},document:{createElement:make,querySelectorAll:()=>[nodes.debtTheme],querySelector:s=>s==='meta[name=theme-color]'?bar:null,documentElement:{dataset:{appAccess:'open'}},getElementById:id=>nodes[id]},localStorage:{getItem:k=>theme.get(k),setItem:(k,v)=>theme.set(k,v)},MutationObserver:class{constructor(fn){watcher=fn}observe(){}}};
 vm.runInNewContext(fs.readFileSync('themes.js','utf8')+'\n'+script,ctx);
 assert.equal(ctx.document.documentElement.dataset.theme,'zellige');
 assert.equal(ctx.document.documentElement.dataset.debtTheme,'ivory');
 assert.deepEqual(options.map(o=>o.dataset.choice),['navy','ivory','azure','zellige','zellige-dark']);
 for(const opt of options){
  nodes.debtTheme.onclick();assert(nodes.themePicker.open);opt.onclick();assert(!nodes.themePicker.open);
  assert.equal(theme.get('appearance.theme.v1'),opt.dataset.choice);
  assert.equal(ctx.document.documentElement.dataset.theme,opt.dataset.choice);
  assert.equal(ctx.document.documentElement.dataset.debtTheme,opt.dataset.choice==='zellige'?'ivory':opt.dataset.choice==='zellige-dark'?'navy':opt.dataset.choice);
  assert.equal(options.filter(o=>o['aria-pressed']==='true').length,1);
  assert.equal(opt['aria-pressed'],'true');
 }
 assert.equal(bar.content,'#063e43');assert.equal(label.textContent,'Theme · Moroccan Zellige Dark');
 storage({key:'appearance.theme.v1',newValue:'ivory'});assert.equal(bar.content,'#243345');assert.equal(label.textContent,'Theme · Graphite & Pearl');
 storage({key:'appearance.theme.v1',newValue:'slate'});
 assert.equal(bar.content,'#063e43');assert.equal(label.textContent,'Theme · Moroccan Zellige');
 storage({key:'appearance.theme.v1',newValue:'invalid'});assert.equal(bar.content,'#063e43');
 assert.equal(nodes.accountBtn.hidden,true);assert.equal(nodes.syncNowBtn.hidden,false);assert.equal(nodes.settingsSignOutBtn.hidden,false);nodes.settingsSignOutBtn.onclick();assert.equal(clicked,1);
 ctx.user=null;watcher();assert.equal(nodes.accountBtn.hidden,false);assert.equal(nodes.syncNowBtn.hidden,true);assert.equal(nodes.settingsSignOutBtn.hidden,true);
});
test('Nonconsecutive months and multiple bills filter independent due and payment dates',()=>{
 const options={type:'bills',months:['2027-01','2026-11','2026-11'],billIds:['prev','later','rental']};
 const m=api.collect(ctx.data,options,now);
 assert.deepEqual(Array.from(m.months),['2026-11','2027-01']);
 assert(m.schedule.every(r=>['2026-11','2027-01'].includes(r.date.slice(0,7))));
 assert(m.payments.every(r=>['2026-11','2027-01'].includes(r.date.slice(0,7))));
 assert(m.schedule.some(r=>r.name==='Prior month payment'));assert(!m.payments.some(r=>r.name==='Prior month payment'));
 assert(m.payments.some(r=>r.name==='Paid in January'));assert(!m.schedule.some(r=>r.name==='Paid in January'));
 assert(!m.schedule.some(r=>r.name==='Home rent'));assert.deepEqual(Array.from(m.monthly,r=>r.month),['2026-11','2027-01']);
 const report=api.buildReport(m);assert.match(report.subtitle,/Nov 2026, Jan 2027/);assert(!report.subtitle.includes('Dec 2026'));
 assert(api.buildPdf(api.paginate(report)).length>1000);
 assert.throws(()=>api.collect(ctx.data,{type:'bills',months:[]},now));
 assert.equal(JSON.stringify(ctx.data),baseline);
});
test('Multi-card history and complete reports exclude unselected months without losing running balances',()=>{
 const state={...ctx.data,cards:[{id:'a',name:'Visa',startingBalance:100,transactions:[{date:'2026-11-01',id:'1',type:'purchase',amount:50},{date:'2026-12-01',id:'2',type:'payment',amount:25},{date:'2027-01-01',id:'3',type:'payment',amount:10}]},{id:'b',name:'Other',transactions:[{id:'1',date:'2026-11-01',type:'payment',amount:15}]},{id:'c',name:'Excluded',transactions:[{id:'1',date:'2027-01-01',type:'payment',amount:100}]}]};
 const months=['2026-11','2027-01'];const options={months,cardIds:['a','b']};
 const tx=api.collect(state,{...options,type:'transactions'},now);
 assert.equal(tx.transactions.length,3);assert.equal(tx.transactions.find(t=>t.date==='2027-01-01').balanceAfter,11500);
 const debt=api.collect(state,{...options,type:'debt'},now);assert.equal(debt.totals.debt,2500);
 const all=api.collect(state,{type:'all',months},now);assert.equal(all.totals.debt,12500);assert.equal(all.totals.income,10000);assert.equal(all.totals.savings,10000);
 assert(all.receipts.every(r=>r.date.slice(0,7)!=='2026-12'));
 assert.equal(api.collect(state,{type:'cards',cardIds:['a','b']},now).cardBalances.length,2);
});
test('Selected months are compact in the header, not a dedicated section or page',()=>{
 const months=Array.from({length:12},(_,i)=>'2026-'+String(i+1).padStart(2,'0'));
 const r=api.buildReport(api.collect(ctx.data,{type:'business',months},now),[]);
 assert.equal(r.subtitle,'Jan - Dec 2026');assert.equal(r.sections.length,0);assert.equal(api.paginate(r).length,1);
 const nonconsecutive=api.buildReport(api.collect(ctx.data,{type:'business',months:['2026-01','2026-02','2026-04','2026-05','2026-12','2027-01']},now),[]);
 assert.equal(nonconsecutive.subtitle,'Jan - Feb 2026, Apr - May 2026, Dec 2026 - Jan 2027');assert.equal(nonconsecutive.sections.length,0);
 const many=Array.from({length:50},(_,i)=>(2020+Math.floor(i/6))+'-'+String((i%6)*2+1).padStart(2,'0'));
 const long=api.buildReport(api.collect(ctx.data,{type:'transactions',months:many},now));assert(long.periodDetail.includes('Jan 2020'));assert.match(long.subtitle,/50 selected months/);
 assert(!long.sections.some(s=>s.title==='Selected months'));const pages=api.paginate(long);assert(pages[0].some(o=>o.s?.startsWith('Included months:')));assert(pages.every(p=>p.every(o=>o.top<792)));
});
console.log(n+' statement tests passed.');

// Private ride quote and customer document regression coverage.
ctx.money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const rides=ctx.window.rideQuotes;
const rate={base:5,mile:2.5,minute:.5,minimum:20};
const quote=rides.calculate(rate,12,25,3);
assert.equal(quote.total,50.5);
assert.equal(quote.distance,30);
assert.equal(quote.duration,12.5);
assert.equal(rides.calculate(rate,1,2,5).total,25);
assert.equal(rides.calculate(rate,1,2,5).minimumAdjustment,11.5);
assert.equal(rides.calculate(rate,-1,20),null);
assert.equal(rides.calculate(null,1,20),null);
const ride={id:'R-TEST',business:'Example Transportation',customer:'Test Customer',pickup:'123 Main (North) Street',dropoff:'456 Airport Road',date:'2026-12-22',miles:12,minutes:25,quote,paidOn:null};
assert.equal(rides.documentTitle(ride),'Receipt');
assert.doesNotMatch(rides.message(ride),/Not paid|Payment status/);
assert.match(rides.message(ride),/\$50\.50/);
let bytes=rides.pdf(ride);assert.match(Buffer.from(bytes).toString(),/%PDF-1.4/);
const paid={...ride,paidOn:'2026-12-22'};
assert.equal(rides.documentTitle(paid),'Receipt');
assert.doesNotMatch(rides.message(paid),/Paid on|Payment status/);
bytes=rides.pdf(paid);assert.match(Buffer.from(bytes).toString(),/Receipt/);
assert.doesNotMatch(Buffer.from(bytes).toString(),/Paid on|PAYMENT PENDING/);
console.log('PASS Private ride quote math, minimum fare, invalid inputs, payment status and PDF generation');

const cash=rides.applyPayment(quote,'cash');
assert.equal(cash.total,51);assert.equal(cash.cashRounding,.5);
assert.equal(cash.processingFee,0);
assert.equal(rides.applyPayment(rides.calculate({base:50,mile:0,minute:0,minimum:0},1,1),'cash').total,50);
const card=rides.applyPayment(quote,'credit');
assert.equal(card.processingRate,3.5);assert.equal(card.processingFee,1.77);assert.equal(card.total,52.27);
assert.equal(rides.applyPayment(quote,'credit','',3).total,52.02);
assert.equal(rides.applyPayment(cash,'credit').total,52.27);
assert.equal(rides.applyPayment(card,'cash').total,51);
const custom=rides.applyPayment(card,'custom','Zelle');
assert.equal(custom.total,50.5);assert.equal(custom.processingFee,0);assert.equal(custom.cashRounding,0);
assert.equal(rides.applyPayment(quote,'custom',' '),null);
assert.equal(rides.applyPayment(quote,'credit','',-1),null);
assert.equal(rides.applyPayment(quote,''),null);
assert.equal(quote.total,50.5);assert.equal(quote.method,undefined);
assert.match(rides.message({...paid,quote:card}),/Transaction Processing Fee \(3\.5%\): \$1\.77/);
assert.match(rides.message({...paid,quote:cash}),/Cash rounding: \$0\.50/);
assert.match(rides.message({...paid,quote:custom}),/Payment method: Zelle/);
assert.match(rides.message(paid),/Payment method: Not specified/);
const cardPDF=Buffer.from(rides.pdf({...paid,quote:card})).toString();
assert.match(cardPDF,/Transaction Processing Fee/);assert.match(cardPDF,/\$52\.27/);
console.log('PASS Nearest-dollar cash rounding, card fee, custom methods, payment method changes without compounding, legacy records and PDF');
const customFixed=rides.applyPayment(quote,'custom','Zelle',3.5,'fixed',2);
assert.equal(customFixed.total,52.5);assert.equal(customFixed.customFee,2);
const customPercent=rides.applyPayment(customFixed,'custom','Zelle',3.5,'percent',4);
assert.equal(customPercent.customFee,2.02);assert.equal(customPercent.total,52.52);
assert.equal(rides.applyPayment(customPercent,'cash').total,51);
assert.equal(rides.applyPayment(customPercent,'credit').total,52.27);
assert.equal(rides.applyPayment(customPercent,'custom','Zelle').total,50.5);
assert.equal(rides.applyPayment(quote,'custom','Zelle',3.5,'percent',-1),null);
assert.equal(rides.applyPayment(quote,'custom','Zelle',3.5,'percent',101),null);
assert.match(rides.message({...paid,quote:customPercent}),/Transaction Processing Fee \(4%\): \$2\.02/);
assert.match(Buffer.from(rides.pdf({...paid,quote:customFixed})).toString(),/Transaction Processing Fee/);
console.log('PASS Custom fixed and percentage fees, method changes, validation and receipt PDF');

// Historical payment evidence remains in the database but is not displayed or exported.
const authorized={...paid,quote:card,cardPayment:{name:'Alex Example',last4:'0123',entryMethod:'tap',idCheck:'matched'},completedAt:'2026-12-22T18:30:00.000Z',authorizations:[{signer:'Alex Example',signature:'0640640c80c8'}]};
const before=JSON.stringify(authorized),normal=Buffer.from(rides.pdf(authorized)).toString();
assert.doesNotMatch(normal,/Alex Example|0123|CUSTOMER SIGNATURE|Name matched ID|Paid on/);
assert.match(normal,/TOTAL FARE/);
assert.equal(JSON.stringify(authorized),before);
assert.equal(rides.editableRide(authorized),false);
assert.equal(rides.disputePdf,undefined);
const longRide={...authorized,business:'W'.repeat(100),pickup:'W'.repeat(200),dropoff:'W'.repeat(200),customer:'W'.repeat(100)};
assert(rides.receiptLayout(longRide).every(page=>page.every(o=>o.top==null||o.top<792)));
const driverReceipt={...authorized,identityMode:'driver',driver:'Jordan Example'};
assert.match(rides.message(driverReceipt),/^Driver: Jordan Example\nReceipt/);
assert.match(rides.message({...driverReceipt,identityMode:'company'}),/^Example Transportation\nDriver: Jordan Example\nReceipt/);
console.log('PASS simplified receipts, legacy metadata retained but never displayed, driver/company identities');
const tiers={base:0,mile:3,minute:0,minimum:0,mileageBrackets:{firstLimit:10,secondLimit:30,secondRate:2,thirdRate:1.5}};
for(const [m,c] of [[0,0],[5,15],[10,30],[10.01,20.02],[20,40],[30,60],[30.02,45.03],[40,60]])assert.equal(rides.calculate(tiers,m,0).distance,c);
assert.equal(rides.mileageRate(tiers,10),3);assert.equal(rides.mileageRate(tiers,10.01),2);assert.equal(rides.mileageRate(tiers,30),2);assert.equal(rides.mileageRate(tiers,30.01),1.5);assert(rides.calculate(tiers,10.01,0).distance<rides.calculate(tiers,10,0).distance);
assert.equal(rides.calculate({...tiers,mileageBrackets:{...tiers.mileageBrackets,secondRate:4}},10,0),null);
assert.equal(rides.calculate({...tiers,mileageBrackets:{...tiers.mileageBrackets,secondLimit:10}},10,0),null);
assert.equal(rides.calculate({...tiers,mileageBrackets:{...tiers.mileageBrackets,secondRate:3,thirdRate:3}},40,0).distance,120);
const original={...ride,miles:10,minutes:10,pricingRates:rides.pricingSnapshot(tiers),quote:rides.applyPayment(rides.calculate(tiers,10,10),'credit','',3.5)};
const revised=rides.reviseRide(original,{pickup:original.pickup,dropoff:'New destination',miles:40,minutes:35,extras:0},{...rate,mile:99});
assert.equal(revised.quote.distance,60);assert.equal(revised.quote.processingFee,2.1);assert.equal(revised.quote.total,62.1);
assert.equal(revised.dropoff,'New destination');assert.equal(original.miles,10);assert.equal(revised.miles,40);
assert.match(rides.message(revised),/New destination/);assert.match(rides.message(revised),/\$62\.10/);assert.equal(rides.reviseRide(authorized,{pickup:'A',dropoff:'B',miles:40,minutes:35,extras:0},tiers),null);
const legacy=rides.reviseRide(ride,{pickup:'A',dropoff:'B',miles:40,minutes:35,extras:0},tiers);assert.equal(legacy.quote.distance,60);
const same=rides.reviseRide(ride,{pickup:'A',dropoff:'B',miles:ride.miles,minutes:ride.minutes,extras:ride.quote.extra},tiers);assert.equal(same.quote.total,ride.quote.total);
for(const file of ['app6.js','index.html','prepare-hosting.mjs','service-worker.js']){
 const source=fs.readFileSync(file,'utf8');assert.doesNotMatch(source,/getUserMedia|data-id-photo|data-id-capture|Tesseract|ocr-v7|identity verification photo|rideBookingCardPayment|rideBookingAuthorization|data-card-pay-id|data-authorization-id|Dispute Evidence PDF/i);
}
console.log('PASS whole-trip mileage brackets, boundaries, immutable pricing snapshot, changed destination with recalculated fare, legacy pricing and no payment recording UI');

const older={...original,miles:40,quote:rides.applyPayment({...rides.calculate(tiers,40,10),distance:85,total:85},'credit','',3.5)};
assert.equal(rides.reviseRide(older,{pickup:older.pickup,dropoff:older.dropoff,miles:40,minutes:10,extras:0},tiers).quote.distance,60);
assert.equal(older.quote.distance,85);
const configured={...tiers,base:5,minute:9,minimum:20,hourlyRate:60};
const mileOnly=rides.calculateFare(configured,'mileage',20,90,0,0,-10);
assert.equal(mileOnly.base,5);assert.equal(mileOnly.distance,40);assert.equal(mileOnly.duration,0);assert.equal(mileOnly.adjustmentAmount,-4.5);assert.equal(mileOnly.total,40.5);
const hourly=rides.calculateFare(configured,'hourly',100,90,0,0,-10);
assert.equal(hourly.duration,90);assert.equal(hourly.distance,0);assert.equal(hourly.base,0);assert.equal(hourly.total,81);
const appFare=rides.calculateFare(configured,'rideshare',0,0,5,100,-15);
assert.equal(appFare.adjustmentAmount,-15.75);assert.equal(appFare.total,89.25);
const discountedCard=rides.applyPayment(appFare,'credit','',3.5);
assert.equal(discountedCard.total,92.37);assert.equal(discountedCard.processingFee,3.12);
assert.equal(rides.applyPayment(discountedCard,'cash').total,89);
assert.equal(rides.calculateFare(configured,'rideshare',0,0,0,100,-101),null);
assert.equal(rides.calculateFare({...configured,hourlyRate:undefined},'hourly',0,60),null);
assert.equal(rides.calculateFare(configured,'mileage',0,90),null);
const hRide={...ride,miles:0,minutes:90,pricingRates:rides.pricingSnapshot(configured),quote:rides.applyPayment(hourly,'cash')};
const hEdit=rides.reviseRide(hRide,{pickup:'A',dropoff:'B',miles:0,minutes:120,extras:0,adjustmentPercent:-10},{...configured,hourlyRate:100});
assert.equal(hEdit.quote.total,108);assert.match(rides.message(hEdit),/Hourly charge: \$120\.00/);
const aRide={...ride,miles:0,minutes:0,pricingRates:rides.pricingSnapshot(configured),quote:discountedCard};
const aEdit=rides.reviseRide(aRide,{pickup:'A',dropoff:'B',miles:0,minutes:0,extras:0,appFare:200,adjustmentPercent:-20},configured);
assert.equal(aEdit.quote.total,165.6);assert.match(rides.message(aEdit),/Rideshare app fare: \$200\.00/);assert.match(rides.message(aEdit),/Discount \(20%\): -\$40\.00/);
assert.match(Buffer.from(rides.pdf(aEdit)).toString(),/Rideshare app fare/);
const surge=rides.calculateFare(configured,'rideshare',0,0,5,100,20);
assert.equal(surge.adjustmentAmount,0);assert.equal(surge.adjustmentPercent,0);assert.equal(surge.total,105);
assert.equal(rides.applyPayment(surge,'credit','',3.5).total,108.68);
assert.equal(rides.calculateFare(configured,'hourly',0,90,0,0,20).total,108);
assert.equal(rides.calculateFare(configured,'mileage',20,90,0,0,20).total,53);
const surgedRide={...hRide,quote:rides.applyPayment(rides.calculateFare(configured,'hourly',0,100,5,0,20),'cash')};
assert.match(rides.message(surgedRide),/Surge \(20%\): \+\$20\.00/);
assert.match(Buffer.from(rides.pdf(surgedRide)).toString(),/Surge/);
const legacyQuote={...discountedCard};delete legacyQuote.adjustmentPercent;delete legacyQuote.adjustmentAmount;delete legacyQuote.adjustmentRule;
legacyQuote.discountPercent=15;legacyQuote.discountAmount=15;legacyQuote.processingFee=3.15;legacyQuote.total=93.15;
const legacyRide={...aRide,quote:legacyQuote};
assert.equal(rides.applyPayment(legacyQuote,'cash').total,90);
assert.match(rides.message(legacyRide),/Discount \(15%\): -\$15\.00/);
assert.equal(rides.reviseRide(legacyRide,{pickup:'A',dropoff:'B',miles:0,minutes:0,extras:5},configured).quote.total,92.37);
assert.equal(rides.calculateFare(configured,'rideshare',0,0,0,1,-.5).total,.99);
console.log('PASS signed surge and discount across all three fare modes, fee ordering, historical receipts and editing');
const ridesMarkup=fs.readFileSync('index.html','utf8');
const quoteMarkup=ridesMarkup.split('id="rideQuoteForm"')[1].split('</form>')[0];
assert.match(quoteMarkup,/<div class="ride-field-row">[\s\S]*?id="rideMiles"[\s\S]*?id="rideMinutes"[\s\S]*?id="rideAppFare"[\s\S]*?id="rideAdjustmentValue"[^>]*><\/label>\s*<\/div>\s*<small id="rideAdjustmentHint"/);
assert.doesNotMatch(quoteMarkup,/id="rideExtras"/);assert.match(quoteMarkup,/id="ridePaymentMethod"/);assert.match(ridesMarkup,/id="rideCharges"/);
const ratesMarkup=ridesMarkup.split('id="rideRateForm"')[1].split('</form>')[0];
for(const heading of ['Mileage pricing','Hourly pricing','Shared fare settings','Travel Time Adjustment','Receipt identity'])assert.ok(ratesMarkup.includes(heading));
for(const name of ['base','minimum','firstLimit','mile','secondLimit','secondRate','thirdRate','hourlyRate','defaultAdjustment','business','driver'])assert.ok(ratesMarkup.includes('name="'+name+'"'));
assert.match(ratesMarkup,/id="rideAddMethod"[\s\S]*id="rideMethods"/);assert.match(ratesMarkup,/id="rideSecondMileageFrom"/);assert.match(ratesMarkup,/id="rideThirdMileageFrom"/);
assert.match(ridesMarkup,/#rides \.ride-field-row\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
for(const id of ['rideTier1','rideTier2']){
 const tier=ratesMarkup.split('id="'+id+'"')[1].split('class="ride-tier-slider"')[0];
 assert.match(tier,/class="ride-tier-distance"[\s\S]*class="ride-tier-rate"/);
}
assert.match(ridesMarkup,/#rides #rideRateForm \.ride-tier\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(ratesMarkup,/role="tablist"[\s\S]*?id="rideMileageTab"[^>]*aria-controls="rideMileagePanel"[\s\S]*?id="rideHourlyTab"[^>]*aria-controls="rideHourlyPanel"/);
const mileagePanel=ratesMarkup.split('id="rideMileagePanel"')[1].split('id="rideHourlyPanel"')[0];
const hourlyPanel=ratesMarkup.split('id="rideHourlyPanel"')[1].split('class="ride-rate-shared"')[0];
assert.ok(mileagePanel.includes('Travel Time Adjustment')&&!mileagePanel.includes('name="hourlyRate"'));
assert.ok(hourlyPanel.includes('name="hourlyRate"')&&!hourlyPanel.includes('name="mile"'));
assert.match(ratesMarkup,/id="rideHourlyPanel"[\s\S]*?class="ride-rate-shared"[\s\S]*?class="ride-shared-fields"/);
assert.match(ridesMarkup,/#rides #rideRateForm \.ride-settings-sections\{grid-template-columns:minmax\(0,1fr\)\}/);
assert.match(ridesMarkup,/\.ride-rate-tabs::before\{[^}]*transition:transform 220ms/);
assert.match(ridesMarkup,/\.ride-rate-tabs:has\(#rideHourlyTab\[aria-selected="true"\]\)::before\{transform:translateX\(100%\)\}/);
assert.doesNotMatch(ratesMarkup,/id="ride(?:Mileage|Hourly)Tab" class="secondary"/);
console.log('PASS compact paired tier fields, grouped rate settings, independent quote helper text');
const ridePanel=ridesMarkup.split('<section id="rides"')[1].split('<section id="statements"')[0];
assert.match(ridePanel,/<button[^>]*id="rideOpenRates"[^>]*aria-haspopup="dialog"/);
assert.match(ridePanel,/<\/form>\s*<\/div>\s*<\/div>\s*<dialog id="rideRateDetails" aria-labelledby="rideRateTitle">/);
assert.doesNotMatch(ridePanel,/<details id="rideRateDetails"/);
assert.match(ridePanel,/<button id="rideCancelRates"[^>]*type="button"/);
assert.match(ridesMarkup,/#rides \.ride-layout\{display:grid;grid-template-columns:minmax\(0,1fr\);/);
const rideScript=fs.readFileSync('app6.js','utf8');
assert.match(rideScript,/populateRates\(getRates\(\)\);\s*selectRateTab\([^;]+\);\s*rateDialog.showModal\(\)/);
assert.match(rideScript,/el\('rideCloseRates'\).onclick=el\('rideCancelRates'\).onclick=\(\)=>rateDialog.close\(\)/);
assert.match(rideScript,/if\(savePatch\(\{rideRates:r\}\)\)\{clearBooking\(\);rateDialog.close\(\)\}/);
assert.doesNotMatch(rideScript,/el\('rideRateDetails'\)\.open\s*=/);
console.log('PASS quote occupies full width; settings open only by request and close on Cancel or successful save');

const one={...tiers,mileageBrackets:{firstLimit:null,secondLimit:null,secondRate:2,thirdRate:1.5}};
const two={...tiers,mileageBrackets:{firstLimit:40,secondLimit:null,secondRate:2,thirdRate:1.5}};
const three={...tiers,mileageBrackets:{firstLimit:40,secondLimit:100,secondRate:2,thirdRate:1.5}};
for(const m of [0,5,40,40.01,100,100.01,10000])assert.equal(rides.mileageRate(one,m),3);
for(const [m,rate] of [[40,3],[40.01,2],[100,2],[100.01,2]])assert.equal(rides.mileageRate(two,m),rate);
for(const [m,rate] of [[40,3],[40.01,2],[100,2],[100.01,1.5]])assert.equal(rides.mileageRate(three,m),rate);
assert.equal(rides.mileageRate({...two,mileageBrackets:{...two.mileageBrackets,firstLimit:0}},.01),2);
assert.equal(rides.mileageRate({...one,mileageBrackets:{...one.mileageBrackets,secondLimit:30}},5),null);
assert.equal(rides.mileageRate({...one,mileageBrackets:{...one.mileageBrackets,secondRate:50}},5),3);
assert.equal(rides.mileageRate({...two,mileageBrackets:{...two.mileageBrackets,thirdRate:50}},41),2);
assert.equal(rides.mileageRate({...tiers,mileageBrackets:{...tiers.mileageBrackets,firstLimit:50,secondLimit:150}},51),2);
assert.equal(JSON.parse(JSON.stringify(rides.pricingSnapshot(one))).mileageBrackets.firstLimit,null);
assert.equal(rides.calculateFare(two,'mileage',101,0).total,202);
for(const [v,cap,result] of [['0',40,0],['5.25',40,5.25],['40',40,40],['40.01',40,null],['41',40,null],['100',100,100],['100.01',100,null],['Unlimited',100,null],['-1',40,undefined],['',40,undefined],['bad',40,undefined]])assert.equal(rides.parseMileageLimit(v,cap),result);
assert.equal(rides.followingMileageLimit(40,15),41);assert.equal(rides.followingMileageLimit(5.25,5),6);assert.equal(rides.followingMileageLimit(30,null),null);
assert.match(ratesMarkup,/id="rideFirstSlider" type="range" min="0" max="41"/);
assert.match(ratesMarkup,/id="rideSecondSlider" type="range" min="11" max="101"/);
assert.match(ratesMarkup,/name="firstLimit" type="text" inputmode="decimal"/);
assert.match(ratesMarkup,/name="secondLimit" type="text" inputmode="decimal"/);
for(const t of [1,2,3])assert.match(ratesMarkup,new RegExp('Tier '+t));
console.log('PASS one/two/three mileage tiers, unlimited cutoffs, zero-distance tier, exact edits, historical limits and saved pricing');
const travelRates={...tiers,travelTime:{enabled:true,includedMinutesPerMile:1.3,ratePerMinute:.70}};
const start='2026-12-23T13:00:00.000Z',end='2026-12-23T13:40:00.000Z';
const timedBase=rides.calculateFare(travelRates,'mileage',20,0);
const timedRide={...ride,miles:20,minutes:0,pricingRates:rides.pricingSnapshot(travelRates),quote:rides.applyPayment(timedBase,'credit','',3.5)};
assert.equal(rides.timingAvailable(timedRide),true);
const started=rides.updateTripTiming(timedRide,start);assert.equal(rides.tripInProgress(started),true);assert.equal(started.quote.total,timedRide.quote.total);
const finished=rides.updateTripTiming(started,start,end);
assert.equal(rides.tripInProgress(finished),false);assert.equal(finished.quote.travelTimeAdjustment,9.8);assert.equal(finished.quote.processingFee,1.74);assert.equal(finished.quote.total,51.54);
assert.equal(rides.travelTimeDetails(travelRates,20,finished.tripTiming).excess,14);
assert.match(rides.message(finished),/Actual travel time: 40 min/);
assert.match(rides.message(finished),/Included travel time: 26 min/);
assert.match(rides.message(finished),/Travel Time Adjustment: \$9\.80/);
assert.match(Buffer.from(rides.pdf(finished)).toString(),/Travel Time Adjustment/);
assert.equal(rides.applyPayment(finished.quote,'cash').total,50);
assert.equal(rides.updateTripTiming(started,start,'2026-12-23T13:26:00.000Z').quote.travelTimeAdjustment,0);
assert.equal(rides.updateTripTiming(started,start,'2026-12-23T13:26:30.000Z').quote.travelTimeAdjustment,.35);
assert.equal(rides.updateTripTiming(started,start,'2026-12-23T12:59:00.000Z'),null);
assert.equal(rides.updateTripTiming(finished,start,null),null);
assert.equal(rides.updateTripTiming({...timedRide,pricingRates:{...travelRates,travelTime:{...travelRates.travelTime,enabled:false}}},start),null);
const corrected=rides.reviseRide(finished,{pickup:'A',dropoff:'B',miles:30,minutes:0,extras:0,adjustmentPercent:0}, {...travelRates,travelTime:{enabled:true,includedMinutesPerMile:0,ratePerMinute:99}});
assert.equal(corrected.quote.travelTimeAdjustment,.7);assert.equal(corrected.pricingRates.travelTime.ratePerMinute,.7);
const discountedTimed={...timedRide,quote:rides.applyPayment(rides.calculateFare(travelRates,'mileage',20,0,0,0,-10),'cash')};
assert.equal(rides.updateTripTiming(discountedTimed,start,end).quote.total,45);
assert.equal(rides.timingAvailable(ride),false);assert.equal(timedRide.tripTiming,undefined);
for(const field of ['travelEnabled','includedMinutesPerMile','travelRatePerMinute'])assert.ok(ratesMarkup.includes('name="'+field+'"'));
console.log('PASS Travel Time Adjustment: start, completion, manual correction, partial minutes, fee order, receipts, changed mileage, disabled and historical rides');

const exampleRates={...travelRates,base:5,minimum:20};
const makeTimed=(percent,method='credit')=>({...timedRide,pricingRates:rides.pricingSnapshot(exampleRates),quote:rides.applyPayment(rides.calculateFare(exampleRates,'mileage',20,0,5,0,percent),method,'',3.5)});
const surged=rides.updateTripTiming(makeTimed(20),start,end);
assert.equal(surged.quote.adjustmentAmount,8);assert.equal(surged.quote.travelTimeAdjustment,9.8);assert.equal(surged.quote.total,70.17);
const discounted=rides.updateTripTiming(makeTimed(-10),start,end);
assert.equal(discounted.quote.adjustmentAmount,-5.98);assert.equal(discounted.quote.processingFee,1.88);assert.equal(discounted.quote.total,55.70);
const changedMethod=rides.applyPayment(discounted.quote,'custom','Bank transfer',3.5,'fixed',3);
assert.equal(changedMethod.adjustmentAmount,-5.98);assert.equal(changedMethod.total,56.82);
assert.equal(rides.applyPayment(discounted.quote,'cash').total,54);
const changedMiles=rides.reviseRide(discounted,{pickup:'A',dropoff:'B',miles:30,minutes:0,extras:5,adjustmentPercent:-10},exampleRates);
assert.equal(changedMiles.quote.travelTimeAdjustment,.7);assert.equal(changedMiles.quote.adjustmentAmount,-7.07);
const rows=rides.documentRows(discounted).map(r=>r[0]);
assert(rows.indexOf('Extra charges')<rows.indexOf('Discount (10%)'));assert(rows.indexOf('Travel Time Adjustment')<rows.indexOf('Discount (10%)'));assert(rows.indexOf('Discount (10%)')<rows.indexOf('Transaction Processing Fee (3.5%)'));
assert.equal(rows.filter(r=>r==='Extra charges').length,1);
assert.equal(rides.calculateFare({...exampleRates,minimum:40},'mileage',1,0,10,0,20).total,50.6);
assert.equal(rides.calculateFare(configured,'hourly',0,60,10,0,-10).total,63);
assert.equal(rides.calculateFare(configured,'rideshare',0,0,10,100,20).total,110);
console.log('PASS distance-only surge, full-fare discount, time recalculation, fee changes and receipt order');

const noSurge=rides.calculateFare(configured,'rideshare',0,0,10,100,50);
assert.equal(noSurge.adjustmentPercent,0);assert.equal(noSurge.adjustmentAmount,0);assert.equal(noSurge.total,110);
const noSurgeRide={...aRide,quote:rides.applyPayment(noSurge,'cash')};
assert.doesNotMatch(rides.message(noSurgeRide),/Surge/);
const rideshareDiscount=rides.calculateFare(configured,'rideshare',0,0,10,100,-10);
assert.equal(rideshareDiscount.adjustmentAmount,-11);assert.equal(rideshareDiscount.total,99);
assert.equal(rides.applyPayment(rideshareDiscount,'credit','',3.5).total,102.47);
const pastSurge={...aRide,quote:rides.applyPayment({...noSurge,adjustmentRule:'distance-surge-final-discount',adjustmentPercent:20,adjustmentAmount:20,total:130},'cash')};
assert.equal(pastSurge.quote.total,130);assert.equal(rides.applyPayment(pastSurge.quote,'cash').total,130);
const newFare=rides.reviseRide(pastSurge,{pickup:'A',dropoff:'B',miles:0,minutes:0,extras:10,appFare:100,adjustmentPercent:20},configured);
assert.equal(newFare.quote.total,110);assert.equal(newFare.quote.adjustmentPercent,0);
assert.match(ridesMarkup,/id="rideAdjustmentLabel"/);
console.log('PASS rideshare ignores positive surge, discounts total, preserves historical quotes and reprices revised rides');

const receiptTimestamp=iso=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(iso));
const timestampRows=Object.fromEntries(rides.documentRows(finished));
assert.equal(timestampRows['Trip start'],receiptTimestamp(start));
assert.equal(timestampRows['Trip end'],receiptTimestamp(end));
assert.ok(rides.message(finished).includes('Trip start: '+receiptTimestamp(start)));
assert.ok(rides.message(finished).includes('Trip end: '+receiptTimestamp(end)));
const timePDF=Buffer.from(rides.pdf(finished)).toString();
assert.match(timePDF,/Trip start/);assert.match(timePDF,/Trip end/);
const ops=rides.receiptLayout(finished).flat().filter(o=>o.type==='text').map(o=>o.s);
assert.ok(ops.includes(receiptTimestamp(start)));assert.ok(ops.includes(receiptTimestamp(end)));
const midnightStart='2026-12-24T04:50:00.000Z',midnightEnd='2026-12-24T05:20:00.000Z';
const overnight=rides.updateTripTiming(timedRide,midnightStart,midnightEnd);
const overnightRows=Object.fromEntries(rides.documentRows(overnight));
assert.equal(overnightRows['Trip start'],receiptTimestamp(midnightStart));
assert.equal(overnightRows['Trip end'],receiptTimestamp(midnightEnd));
assert.ok(!Object.hasOwn(Object.fromEntries(rides.documentRows(ride)),'Trip start'));
assert.ok(!Object.hasOwn(Object.fromEntries(rides.documentRows(ride)),'Trip end'));
assert.ok(!Object.hasOwn(Object.fromEntries(rides.documentRows(started)),'Trip end'));
assert.equal(timestampRows['Total fare'],'$51.54');
console.log('PASS recorded trip start/end timestamps in receipt PDF and text, midnight dates and unchanged fare');
{
 const previous={...travelRates,base:15,minimum:35,mile:4,hourlyRate:75,driver:'Test',mileageBrackets:{progressive:true,firstLimit:5,secondLimit:20,secondRate:3,thirdRate:2}};
 const target=rides.quoteRates(previous);
 assert.equal(target.driver,'Test');
 assert.equal(previous.minimum,35);
 assert.equal(rides.quoteRates({...previous,pricingRevision:270}).minimum,35);
 assert.equal(rides.quoteRates({...previous,mile:5}).mile,5);
 assert.equal(rides.calculateFare(rides.quoteRates(null),'hourly',0,60).total,120);
 for(const [miles,minutes,cost] of [[5,15,30],[10,25,50],[20,45,90],[40,75,150],[60,105,210]]){
  const quote=rides.deferredQuote(rides.calculateFare(target,'mileage',miles,0));
  const trip=rides.updateTripTiming({...timedRide,miles,pricingRates:rides.pricingSnapshot(target),quote},start,new Date(Date.parse(start)+minutes*60000).toISOString());
  assert.equal(trip.quote.total,cost);
 }
 const prior={...target,mile:2.40,hourlyRate:80,pricingRevision:270,mileageBrackets:{...target.mileageBrackets,secondRate:2.18,thirdRate:1.86}};
 const last={...prior,pricingRevision:272,hourlyRate:120,mileageBrackets:{...prior.mileageBrackets,thirdRate:2}};
 assert.equal(rides.quoteRates(last).mile,4.41);
 assert.equal(rides.quoteRates({...last,pricingRevision:273}).mile,2.40);
 assert.equal(rides.quoteRates({...last,mile:3}).mile,3);
 assert.equal(rides.calculateFare(last,'mileage',40,0).total,86.70);
 console.log('PASS $120 per passenger hour on five timed mileage examples and safe preset upgrades');
 const current=rides.quoteRates(prior);
 assert.equal(rides.calculateFare(current,'mileage',40,0).total,133.90);
 assert.equal(rides.calculateFare(current,'hourly',0,90).total,180);
 assert.equal(rides.calculateFare(prior,'hourly',0,90).total,120);
 assert.equal(rides.quoteRates({...prior,pricingRevision:272}).hourlyRate,80);
 assert.equal(rides.quoteRates({...prior,hourlyRate:130}).hourlyRate,130);
 assert.equal(rides.quoteRates(null).mileageBrackets.thirdRate,2.86);
 assert.equal(rides.calculateFare(prior,'mileage',40,0).total,83.90);
 const low=rides.quoteRates({...prior,mile:1.95,mileageBrackets:{...prior.mileageBrackets,secondRate:1.75,thirdRate:1.25}});
 for(const [miles,rate] of [[1,1.95],[10,1.75],[30,1.25]])assert.equal(rides.mileageRate(low,miles),rate);
 console.log('PASS custom rates below $2, preserved historical fares and $120 hourly rate');
 const tariff={...travelRates,mile:2.5,minimum:20,hourlyRate:75,mileageBrackets:{...travelRates.mileageBrackets,progressive:true,secondRate:1.5,thirdRate:1.25}};
 for(const [mi,cost] of [[5,20],[10,25],[11,26.5],[30,55],[31,56.25],[100,142.5]])assert.equal(rides.calculateFare(tariff,'mileage',mi,0).total,cost);
 const hourlyRide={...timedRide,miles:0,minutes:60,pricingRates:tariff,quote:rides.applyPayment(rides.calculateFare(tariff,'hourly',0,60),'credit')};
 const timed=rides.updateTripTiming(hourlyRide,start,end);
 assert.equal(timed.minutes,40);
 assert.equal(timed.quote.duration,50);
 assert.equal(timed.quote.total,51.75);
 assert.equal(timed.quote.travelTimeAdjustment,undefined);
 assert.equal(rides.updateTripTiming(hourlyRide,end,start),null);
 assert.equal(rides.updateTripTiming(hourlyRide,start,start),null);
 const overnight=rides.updateTripTiming(timed,'2026-12-23T23:30:00.000Z','2026-12-24T01:00:00.000Z');
 assert.equal(overnight.minutes,90);
 assert.equal(overnight.quote.duration,112.5);
 assert.ok(rides.documentRows(overnight).some(([label])=>label==='Trip end'));
}
{
 const plan={...travelRates,hourlyRate:75};
 const booked={...timedRide,requiresTripCompletion:true,minutes:60,miles:0,pricingRates:plan,quote:rides.applyPayment(rides.calculateFare(plan,'hourly',0,60),'credit')};
 assert.doesNotMatch(quoteMarkup,/datetime-local|hourStart|hourEnd/);
 assert.equal(rides.receiptReady(booked),false);
 const running=rides.updateTripTiming(booked,'2026-12-24T04:30:00.000Z');
 assert.equal(rides.receiptReady(running),false);
 const complete=rides.updateTripTiming(JSON.parse(JSON.stringify(running)),running.tripTiming.startedAt,'2026-12-24T06:00:00.000Z');
 assert.equal(rides.receiptReady(complete),true);
 assert.equal(complete.minutes,90);
 assert.equal(complete.quote.total,116.44);
 assert.equal(complete.hourlyEstimate.minutes,60);
 const waived=rides.waiveCardFee(complete.quote);
 assert.equal(waived.total,112.5);
 assert.equal(complete.quote.total,116.44);
 const receipt={...complete,quote:waived,settlement:{parts:[waived],at:complete.tripTiming.endedAt}};
 const ops=rides.receiptLayout(receipt).flat().filter(o=>o.type==='text');
 assert.doesNotMatch(rides.message(receipt)+ops.map(o=>o.s).join(' '),/original estimate|processing fee/i);
 assert.match(rides.message(receipt),/Credit card fee \(3.5%\) · Waived: \$0.00/);
 const badge=ops.find(o=>o.s==='Waived');
 assert.equal(badge.color,'#167448');
 assert(ops.some(o=>o.top===badge.top&&o.s==='$0.00'));
 assert.equal(rides.deferredQuote(waived).waivedCardRate,undefined);
 assert.equal(rides.applyPayment(waived,'cash').waivedCardRate,undefined);
 assert.equal(rides.updateTripTiming({...running,quote:rides.waiveCardFee(running.quote)},running.tripTiming.startedAt,complete.tripTiming.endedAt).quote.waivedCardRate,3.5);
 const top=k=>ops.find(o=>o.s===k).top;
 assert.equal(top('Pickup'),top('Trip end'));
 assert.equal(top('Drop-off'),top('Duration'));
 assert.equal(top('Trip start'),ops.find(o=>o.s.startsWith('Hourly charge')).top);
 assert.equal(ops.find(o=>o.s==='TRIP 1 TOTAL').x,320);
 assert.ok(top('TRIP 1 TOTAL')>top('Trip start'));
 for(const label of ['Trip start','Trip end','Trip duration','Hourly rate']){
  assert.ok(rides.documentRows(complete).some(row=>row[0]===label));
  assert.ok(Buffer.from(rides.pdf(complete)).toString().includes(({'Trip duration':'Duration','Hourly rate':'Hourly charge'})[label]||label));
 }
}
{
 for(const [value,n] of [['01:30',90],['0:05',5],['25:15',1515],['1666:40',100000]]){
  assert.equal(rides.estimateMinutes(value),n);
  assert.equal(rides.estimateMinutes(rides.estimateText(n)),n);
 }
 for(const value of ['00:00','1:60','90','-1:30','1666:41','1:2'])assert.equal(rides.estimateMinutes(value),null);
 assert.match(ratesMarkup,/ride-rate-tabs[\s\S]*id="rideRateScroll"[\s\S]*ride-rate-shared[\s\S]*ride-rate-footer/);
}
{
 for(const type of ['hourly','mileage','rideshare']){
  const pricingRates={...travelRates,hourlyRate:75,travelTime:{...travelRates.travelTime,enabled:false}};
  const miles=type==='mileage'?10:0,minutes=type==='hourly'?60:0;
  const quote=rides.applyPayment(rides.calculateFare(pricingRates,type,miles,minutes,0,40),'cash');
  const saved={...ride,pickup:'Café Midtown',dropoff:'',dropoffAtEnd:true,requiresTripCompletion:true,quote,pricingRates,miles,minutes};
  assert.equal(rides.receiptReady(saved),false);
  assert.equal(rides.setDropoff(saved,'Too early'),null);
  const started=rides.updateTripTiming(saved,start);
  assert.equal(rides.setDropoff(started,'Too early'),null);
  const stopped=rides.updateTripTiming(started,start,end);
  assert.equal(rides.receiptReady(stopped),false);
  assert.equal(rides.setDropoff(stopped,'   '),null);
  const done=rides.setDropoff(stopped,' Airport Terminal N ');
  assert.equal(rides.receiptReady(done),true);
  assert.equal(done.tripTiming.endedAt,end);
  assert.equal(done.quote.total,type==='hourly'?50:quote.total);
  assert.equal(done.quote.travelTimeAdjustment,undefined);
  assert.match(rides.message(done),/Airport Terminal N/);
 }
}
{
 const q=rides.applyPayment(rides.calculateFare(configured,'hourly',0,60),'credit','',2.5,'fixed',0,'Business card');
 const trip={...ride,miles:0,minutes:60,pricingRates:configured,quote:q};
 const complete=rides.updateTripTiming(trip,start,end);
 assert.equal(rides.methodName(complete.quote),'Business card');
 assert.equal(complete.quote.total,41);
 assert.match(rides.message(complete),/Business card/);
 assert.equal(rides.methodName(rides.applyPayment(complete.quote,'cash')),'Cash');
}
{
 const items=[{description:'Parking',amount:5.25},{description:'Tolls',amount:7.25}];
 assert.equal(rides.replaceCharges(timedRide,items),null);
 assert.equal(rides.replaceCharges(started,[{description:' ',amount:2}]),null);
 assert.equal(rides.replaceCharges(started,[{description:'Test',amount:-1}]),null);
 const extraRide=rides.replaceCharges(started,items);
 const complete=rides.updateTripTiming(extraRide,start,end);
 assert.equal(complete.quote.extra,12.5);
 assert.equal(complete.quote.total,64.48);
 assert.equal(rides.replaceCharges(complete,[]).quote.total,finished.quote.total);
 assert.equal(rides.replaceCharges(complete,items).quote.total,complete.quote.total);
 const hourly={...timedRide,pricingRates:configured,miles:0,minutes:60,quote:rides.applyPayment(rides.calculateFare(configured,'hourly',0,60),'cash')};
 const final=rides.updateTripTiming(rides.replaceCharges(rides.updateTripTiming(hourly,start),items),start,end);
 assert.equal(final.quote.total,53);
 assert.equal(final.quote.extra,12.5);
 assert.match(rides.message(final),/Parking/);
 const revised=rides.reviseRide(final,{pickup:'Hotel',dropoff:'Station',miles:0,minutes:40,extras:12.5,adjustmentPercent:0},configured);
 assert.equal(revised.extraCharges.length,2);
 assert.equal(revised.quote.total,53);
 assert.match(Buffer.from(rides.pdf(revised)).toString(),/Tolls/);
}
{
 const code=fs.readFileSync('app3.js','utf8');
 const check=vm.runInNewContext(code.slice(code.indexOf('function validateFinancialData('),code.indexOf('function toast('))+'\nvalidateFinancialData',{billDateValid:()=>true});
 const saved=q=>({cards:[],privateRides:[{...ride,email:'',phone:'',miles:0,minutes:0,quote:q}]});
 for(const [fare,total,round] of [[10,10,0],[10.01,10,-.01],[10.49,10,-.49],[10.50,11,.5],[10.99,11,.01],[.25,0,-.25]]){
  const q=rides.applyPayment(rides.calculateFare(configured,'rideshare',0,0,0,fare),'cash');
  assert.equal(q.total,total);assert.equal(q.cashRounding,round);
  check(saved(q));
  if(round<0){
   const legacy={...q,total:total+1,cashRounding:Math.round((1+round)*100)/100};
   delete legacy.cashRoundingRule;
   check(saved(legacy));
   assert.throws(()=>check(saved({...q,cashRounding:0})));
  }
 }
 const rounded=rides.applyPayment(rides.calculateFare(configured,'rideshare',0,0,0,10.49),'cash');
 assert.match(rides.message({...ride,quote:rounded}),/Cash rounding: -\$0\.49/);
 assert.equal(rides.applyPayment(rounded,'custom','Card',0,'percent',3.5).total,10.86);
}
{
 const base=rides.calculateFare(configured,'rideshare',0,0,0,10.49);
 const trips=Array.from({length:7},(_,i)=>({...ride,id:'R-'+i,quote:rides.applyPayment(base,i%2?'cash':'credit'),tripTiming:{startedAt:start,endedAt:end}}));
 const locked=rides.combinedFare(trips);
 assert.equal(locked.base,0);
 assert.equal(locked.paidCents,7344);
 assert.equal(Object.fromEntries(rides.paymentSummary(locked,null))['Balance due'],'$0.00');
 const deferred=trips.map(t=>({...t,quote:rides.deferredQuote(t.quote)}));
 const mixed=rides.combinedFare([...trips.slice(0,2),...deferred.slice(2)]);
 assert.equal(mixed.base,52.45);
 assert.equal(mixed.paidCents,2086);
 const balance=rides.applyPayment(mixed,'credit');
 assert.equal(balance.processingFee,1.84);
 const summary=Object.fromEntries(rides.paymentSummary(mixed,balance));
 assert.equal(summary['Grand total'],'$75.15');
 assert.equal(summary['Balance due'],'$54.29');
 const cashSummary=Object.fromEntries(rides.paymentSummary(mixed,rides.applyPayment(mixed,'cash')));
 assert.equal(cashSummary['Grand total'],'$72.86');
 assert.equal(cashSummary['Balance due'],'$52.00');
 const fare=rides.combinedFare(deferred);
 assert.equal(fare.base,73.43);
 assert.equal(rides.applyPayment(fare,'cash').total,73);
 assert.equal(rides.applyPayment(fare,'custom','Credit card',0,'percent',3.5).customFee,2.57);
 const split=(amount)=>rides.applyPayment(fare,'custom','Credit card',0,'percent',3.5,'',amount);
 const q=split(20);
 assert.equal(q.customFee,1.87);
 assert.equal(q.total,75.30);
 assert.equal(rides.applyPayment(q,'cash').splitCash,undefined);
 for(const amount of [-1,73.43,80,20.001])assert.equal(split(amount),null);
 const report={...ride,trips:deferred,quote:q};
 const lines=rides.receiptLayout(report).flat().filter(o=>o.type==='text').map(o=>o.s);
 assert(!lines.includes('Payment: ')&&!lines.includes('Unpaid'));
 assert.equal(lines.filter(s=>s==='Card fee (3.5%)').length,1);
 assert.ok(lines.includes('$55.30')&&lines.includes('TOTAL FARE')&&!lines.includes('Cash rounding'));
 assert.match(Buffer.from(rides.pdf(report)).toString(),/Receipt/);
 assert.equal(rides.combinedFare([trips[0],trips[0]]),null);
 for(const change of [{customer:'Other'},{email:'other@example.com'},{tripTiming:{startedAt:start}},{dropoff:''}]){
  assert.equal(rides.combinedFare([trips[0],{...trips[1],...change}]),null);
 }
 const at='2026-12-26T17:00:00.000Z',settlement={at,parts:[q]};
 const paid={...report,settlement};
 const noFee=rides.waiveCardFee(q);
 assert.equal(noFee.total,73.43);
 assert.equal(noFee.splitCash,20);
 const waivedGroup={...report,quote:noFee,settlement:{at,parts:[noFee]}};
 const body=rides.receiptLayout(waivedGroup).flat().map(o=>o.s).join(' ');
 assert.match(body,/Payment method: Cash \+ Credit card/);
 assert.doesNotMatch(body,/processing fee/i);
 assert.equal(body.match(/Waived/g).length,1);
 assert.match(body,/Credit card fee \(3.5%\) ·\s+Waived \$0.00/);
 assert.match(body,/\$73\.43/);
 const sample=rides.applyPayment({...fare,base:270.25},'custom','Credit card',0,'percent',3.7);
 assert.equal(sample.total,280.25);
 assert.equal(rides.waiveCardFee(sample).total,270.25);
 const printed=rides.receiptLayout(paid).flat().filter(o=>o.type==='text').map(o=>o.s);
 assert(!printed.includes('Combined')&&!printed.includes('Payment: '));
 const method='Payment method: Cash + Credit card';
 assert.equal(printed.filter(s=>s===method).length,1);
 assert(printed.indexOf(method)<printed.findIndex(s=>s.startsWith('Cash · ')));
 const cashLines=rides.receiptLayout({...paid,settlement:{at,parts:[rides.applyPayment(fare,'cash')]}}).flat().map(o=>o.s);
 assert.equal(cashLines.filter(s=>s==='Payment method: Cash').length,1);
 assert(!cashLines.includes('Payment: ')&&!cashLines.includes('Combined'));
 assert(printed.includes('Paid in full')&&!printed.includes('Unpaid'));
 assert(printed.some(t=>t.startsWith('Cash · ')&&t.includes('2026')));
 assert(printed.some(t=>t.startsWith('Credit card · ')&&t.includes('2026')));
 assert(printed.includes('$75.30')&&printed.includes('$0.00'));
 const saved={...deferred[0],arrangementId:'M-TEST-1',settledAt:at,settlement};
 assert(!rides.editableRide(saved));
 const open=rides.reopenRide(saved);
 assert(rides.editableRide(open)&&!open.settledAt&&!open.settlement);
 assert.equal(open.arrangementId,saved.arrangementId);
 assert.equal(rides.singleRide(saved),null);
 const detached=rides.singleRide(open);
 assert.deepEqual({...detached},deferred[0]);
 assert.equal(rides.singleRide(detached),null);
 assert.equal(open.arrangementId,saved.arrangementId);
 assert.equal(rides.singleRide({...open,tripTiming:{startedAt:start}}).tripTiming.startedAt,start);
 console.log('PASS moving unpaid rides to single trips preserves trip details and protects paid arrangements');
 const single={...trips[0],settledAt:at,settlement:{at,parts:[trips[0].quote],originalQuote:deferred[0].quote}};
 assert.deepEqual(rides.reopenRide(single).quote,deferred[0].quote);
 console.log('PASS combined receipts, payment timestamps and undo for both receipt types');
}
{
 const make=(id,method,pct=0)=>{
  const raw=rides.calculateFare(configured,'rideshare',0,0,12,50,pct);
  return {...ride,id,quote:rides.applyPayment(raw,method,'Credit card',0,'percent',3.5),extraCharges:[{description:'Toll',amount:12}]};
 };
 const trips=[make('A','cash',-10),make('B','custom')];
 const group={...ride,trips,quote:rides.combinedFare(trips)};
 const strings=r=>rides.receiptLayout(r).flat().filter(x=>x.type==='text').map(x=>x.s);
 const full=strings(group);
 assert.equal(rides.receiptLayout(group).length,1);
 for(const label of ['TRIP 1','TRIP 2','Pickup','Drop-off','Rideshare','Extra · Toll','$12.00','TOTAL FARE','Fare calculation: $50.00 - $6.20 discount (10%) = $43.80','Fare calculation: $50.00'])assert(full.includes(label),label);
 assert(full.indexOf('TOTAL FARE')<full.indexOf('Fare includes applicable discounts.'));
 assert(full.includes('Credit card payments are subject to a 3.5% processing fee, applied only to the amount paid by card.')&&full.some(s=>s.includes('nearest dollar')));
 assert(!/multiFormat|multiAddresses|Receipt format/.test(ridesMarkup));
 assert(!strings(make('C','custom')).some(s=>s.includes('discounts')||s.includes('nearest dollar')));
 assert(!strings(make('D','cash')).some(s=>s.includes('Credit card payments are subject')));
 console.log('PASS two-column receipt, itemized extras and conditional receipt fine print');
}
{
 const formula=t=>Object.fromEntries(rides.documentRows(t))['Fare calculation'];
 const tariff={...tiers,mileageBrackets:{...tiers.mileageBrackets,progressive:true}};
 const trip={...finished,miles:40,pricingRates:tariff,quote:rides.calculateFare(tariff,'mileage',40,0,5,0,10)};
 assert.equal(formula(trip),'10 mi × $3.00/mi + 20 mi × $2.00/mi + 10 mi × $1.50/mi + $8.50 surge (10%) = $93.50');
 assert.match(formula(finished),/20 mi × \$2\.00\/mi \+ 14 extra min × \$0\.70\/min = \$49\.80/);
 assert.match(formula(older),/\$85\.00 for 40 mi/);
 const timed={...finished,id:'R-SECOND',minutes:90,quote:rides.applyPayment(hourly,'credit')};
 assert.equal(formula(timed),'90 min ÷ 60 × $60.00/hr - $9.00 discount (10%) = $81.00');
 const lines=t=>rides.receiptLayout(t).flat().filter(o=>o.type==='text').map(o=>o.s);
 const clause='Credit card payments are subject to a 3.5% processing fee, applied only to the amount paid by card.';
 assert(lines(timed).includes('Payment: '));
 assert(lines(timed).includes(clause)&&lines(timed).includes('Hourly'));
 const trips=[finished,timed],out=lines({...ride,trips,quote:rides.combinedFare(trips)});
 assert(out.includes(clause)&&out.includes('Fare calculation: '+formula(finished))&&out.includes('Fare calculation: '+formula(timed)));
 assert(['Type: ','Mileage','Hourly','Trip start','Trip end'].every(label=>out.includes(label)));
 console.log('PASS receipt formulas, saved rates, exact card fee clause and historical fallback');
}
{
 const mileage={...finished,pricingRates:{...finished.pricingRates,minimum:20}};
 const lines=t=>rides.receiptLayout(t).flat().filter(o=>o.type==='text'&&o.size===8).map(o=>o.s);
 const minimum='The minimum fare is $20.00 before extras and discounts.';
 const time='Each mile includes 1.3 minutes of travel time. Additional time is charged at $0.70 per minute.';
 assert(lines(mileage).includes(minimum)&&lines(mileage).includes(time));
 const other={...mileage,id:'R-2'};
 const group=trips=>({...ride,trips,quote:rides.combinedFare(trips)});
 {
  const out=lines(group([mileage,other]));
  assert.equal(out.filter(s=>s===minimum).length,1);
  assert.equal(out.filter(s=>s===time).length,1);
 }
 for(const quote of [hourly,appFare]){
  const nonMileage={...other,quote};
  assert(!lines(nonMileage).some(s=>s.includes('minimum fare')||s.includes('per minute')));
  const mixed=lines(group([mileage,nonMileage]));
  assert(mixed.includes(minimum)&&mixed.includes(time));
 }
 const changed={...other,pricingRates:{...other.pricingRates,minimum:35,travelTime:{enabled:true,includedMinutesPerMile:1,ratePerMinute:1.25}}};
 assert(lines(group([mileage,changed])).includes('Each mile includes 1 minute of travel time. Additional time is charged at $1.25 per minute.'));
 assert(!lines({...changed,pricingRates:{minimum:0,travelTime:{...changed.pricingRates.travelTime,enabled:false}}}).some(s=>s.includes('minimum fare')||s.includes('per minute')));
 console.log('PASS mileage fine print uses saved minimums and time rules by trip');
}
{
 const trips=[{...finished,date:'2026-12-24'},{...finished,id:'R-B',date:'2027-01-02'}];
 const out=rides.receiptLayout({...ride,trips,quote:rides.combinedFare(trips)})[0].map(o=>o.s);
 assert(out.includes('Receipt No. '+ride.id)&&out.includes('2026-12-24')&&out.includes('2027-01-02'));
 assert(out.some(s=>s?.includes('Trips: 2')));
 console.log('PASS receipt number, count and individual trip dates');
}
{
 const trips=[finished,{...finished,id:'R-OTHER',pickup:'W'.repeat(180)}];
 const report={...ride,trips,quote:rides.combinedFare(trips)};
 const issued='Issued: '+new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(new Date());
 const lines=r=>rides.receiptLayout(r).flat().filter(o=>o.type==='text').map(o=>o.s);
 for(const r of [finished,report])assert(lines(r).includes(issued));
 const out=lines(report);
 assert(out.includes('Pickup')&&out.includes(finished.pickup)&&out.includes(finished.dropoff));
 assert.equal(out.filter(x=>/^W+$/.test(x)).join(''),trips[1].pickup);
 console.log('PASS issue date and full address wrapping');
}
{
 const make=(id,n,m)=>({...finished,id,quote:rides.applyPayment(rides.calculateFare(configured,'rideshare',0,0,0,n),m,'Credit card',3.5,'percent',3.5)});
 const trips=[make('cash',162.35,'cash'),make('card',118.33,'custom')];
 const fare=rides.combinedFare(trips);
 const summary=Object.fromEntries(rides.paymentSummary(fare,null));
 assert.equal(summary['Trip subtotal before fees and rounding'],'$280.68');
 assert.equal(summary['Cash rounding ($162.35 to $162.00)'],'-$0.35');
 assert.equal(summary['Credit card fee (3.5% on $118.33)'],'$4.14');
 assert.equal(summary['Grand total'],'$284.47');
 const lines=rides.receiptLayout({...ride,trips,quote:fare}).flat().filter(x=>x.type==='text');
 for(const label of ['Cash rounding','-$0.35','$4.14','$162.00','Cash $162.00 + Credit card $122.47','$284.47'])assert(lines.some(x=>x.s===label),label);
 const more=rides.combinedFare([make('a',12.55,'cash'),make('b',10.49,'credit'),make('c',10.49,'credit')]);
 const moreRows=Object.fromEntries(rides.paymentSummary(more,null));
 assert.equal(moreRows['Cash rounding ($12.55 to $13.00)'],'+$0.45');
 assert.equal(moreRows['Credit card fee (3.5% per payment, 2 payments)'],'$0.74');
 assert.equal(moreRows['Grand total'],'$34.72');
 console.log('PASS payment breakdown and itemized cash rounding and card fees');
}
{
 const trips=Array.from({length:12},(_,i)=>({...finished,id:'R-T'+i}));
 const group=trips=>({...ride,trips,quote:rides.combinedFare(trips)});
 assert.equal(rides.receiptLayout(group(trips.slice(0,2))).length,1);
 const pages=rides.receiptLayout(group(trips));
 assert(pages.length>1);
 for(const [i,page] of pages.entries()){
  assert(page.some(o=>o.s==='Page '+(i+1)+' / '+pages.length&&o.top>750));
  for(const op of page.filter(x=>x.type==='text')){
   const w=api.textWidth(op.s,op.size,op.bold);
   assert(op.top+op.size<=780&&op.top>=0);
   assert(op.align==='right'?op.x-w>=39:op.x+w<=573,op.s);
  }
 }
 const all=pages.flat().map(op=>op.s);
 assert.equal(all.filter(s=>s==='TOTAL FARE').length,1);
 for(let i=1;i<=12;i++)assert.equal(all.filter(s=>s==='TRIP '+i+' TOTAL').length,1);
 const last=pages.at(-1),notes=last.find(o=>o.s==='Fare notes');
 const bar=last.find(o=>o.type==='rect'&&o.h>=34);
 assert(notes.bold&&notes.size===8&&notes.top===bar.top+bar.h+8);
 assert(last.some(o=>o.s?.startsWith('Credit card payments')&&o.size===8&&o.top>notes.top&&o.top+o.size<755));
 const extras=Array.from({length:110},(_,i)=>({description:'Toll #'+i,amount:1}));
 const large=rides.replaceCharges(finished,extras);
 const longPages=rides.receiptLayout(large);
 assert(longPages.length>1);
 assert.equal(longPages.flat().filter(o=>o.s?.startsWith('Extra · Toll')).length,110);
 assert(longPages.at(-1).some(o=>o.s==='TOTAL FARE'));
 console.log('PASS unified one-page and overflow receipts, footers and 110 extras');
}

test('Graphite & Pearl has a blue-gray workspace and accessible text/surface pairs',()=>{
 const html=fs.readFileSync('index.html','utf8'),css=html.split('/* Graphite & Pearl: paired surfaces')[1].split('</style>')[0];
 const read=name=>css.match(new RegExp('--'+name+':(#[a-f0-9]{6})','i'))[1];
 const luminance=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (x+.05)/(y+.05)};
 assert.equal(read('dm-bg'),'#cbd7e3');
 assert.notEqual(read('dm-panel'),read('dm-bg'));
 for(const surface of ['dm-bg','dm-panel','dm-panel2'])for(const fg of ['dm-text','dm-muted','dm-accent','pearl-danger','pearl-success','pearl-warning'])assert(ratio(read(fg),read(surface))>=4.5,fg+' on '+surface);
 assert(ratio(read('pearl-on-action'),read('pearl-action'))>=4.5);
 assert(ratio('#d8e3ee','#243345')>=4.5);
 assert(ratio('#f4f8fc','#46637f')>=4.5);
 assert(css.includes('body>main>.tab-panel{background:transparent!important'));
 assert(css.includes('#tax .taxHistory'));assert(css.includes('.finance-dash-hero'));
 assert(css.includes('#settingsSignOutBtn'));assert(css.includes('.tx-row-amount.negative'));
});

test('Payoff Graphite & Pearl history uses theme-aware inline styles and coordinated light surfaces',()=>{
 const s=fs.readFileSync('app2.js','utf8'),html=fs.readFileSync('index.html','utf8');
 const css=html.split('/* Graphite & Pearl payoff:')[1].split('</style>')[0];
 const code=s.slice(s.indexOf('    const periodState=fullyPaid?'),s.indexOf('    return \'<details class="payoff-period payoff-period-collapsible payoff-history-period"'));
 assert(code.includes('periodStyle'));
 const render=(fullyPaid,actual)=>new Function('fullyPaid','g',code+'return {periodState,periodStyle};')(fullyPaid,{actual});
 const paid=render(true,200),partial=render(false,100),unpaid=render(false,0);
 assert.equal(paid.periodState,'paid');assert.equal(partial.periodState,'partial');assert.equal(unpaid.periodState,'unpaid');assert.equal(unpaid.periodStyle,'');
 for(const [result,state] of [[paid,'paid'],[partial,'partial']]){
  for(const prop of ['bg','base','edge','shadow'])assert(result.periodStyle.includes('var(--payoff-'+state+'-'+prop+','));
  assert(css.includes('--payoff-'+state+'-bg:#'));
 }
 assert(paid.periodStyle.includes('#145348'));assert(partial.periodStyle.includes('#554116')); // existing dark fallbacks
 const get=name=>css.match(new RegExp('--payoff-'+name+':(#[a-f0-9]{6})','i'))[1];
 const luminance=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((a,b)=>b-a);return(x+.05)/(y+.05)};
 for(const bg of ['paid-bg','partial-bg','month-bg','month-body','week-bg'])for(const fg of ['ink','caption'])assert(ratio(get(fg),get(bg))>=4.5,fg+' on '+bg);
 assert(ratio(get('badge-ink'),get('badge-bg'))>=4.5);
 assert(ratio('#216346',get('paid-bg'))>=4.5);
 assert(ratio('#765019',get('partial-bg'))>=4.5);
 assert(css.includes('.payoff-month-group>summary'));assert(css.includes('.payoff-period-summary .payoff-paid-label'));
 assert(!html.includes('details:not(.payoff-period,.payoff-payment)){background:#e8e0cf'));
 assert(html.includes('app2.js?v=305'));assert(fs.readFileSync('service-worker.js','utf8').includes('app2.js?v=305'));
});

test('Azure Pulse offers readable colorful light surfaces and payoff states',()=>{
 const css=fs.readFileSync('index.html','utf8').split('/* Azure Pulse:')[1].split('</style>')[0];
 const get=name=>css.match(new RegExp('--'+name+':(#[a-f0-9]{6})','i'))[1];
 const l=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05);
 for(const bg of ['dm-bg','dm-panel','dm-panel2','payoff-paid-bg','payoff-partial-bg','payoff-month-bg','payoff-month-body','payoff-week-bg'])
  for(const fg of ['dm-text','dm-muted','dm-accent','pearl-warning','pearl-danger','pearl-success'])assert(ratio(get(fg),get(bg))>=4.5,fg+' on '+bg);
 for(const bg of ['#17458c','#1555ab','#086a9f','#155ac2'])assert(ratio('#ffffff',bg)>=4.5);
 assert(ratio(get('payoff-badge-ink'),get('payoff-badge-bg'))>=4.5);
 assert(css.includes('.finance-dash-hero .finance-dash-metric'));assert(css.includes('.tab.active'));
});

test('Every main tab has the matching accessible, theme-aware page-title icon',()=>{
 const html=fs.readFileSync('index.html','utf8'),tax=fs.readFileSync('tax.js','utf8');
 const nav=html.slice(html.indexOf('<nav id="mainNav"'),html.indexOf('</nav>',html.indexOf('<nav id="mainNav"')));
 const icons=[...nav.matchAll(/data-tab="([^"]+)"><span class="nav-icon" aria-hidden="true">(<svg.*?<\/svg>)<\/span>/g)];
 assert.equal(icons.length,13);
 for(const [,id,svg] of icons){
  const expected='<span class="page-title-icon" aria-hidden="true">'+svg+'</span>';
  const start=html.indexOf('<section id="'+id+'" class="tab-panel');
  assert(start>=0,id);
  const title=id==='tax'?tax.match(/<h2>[\s\S]*?Tax Manager<\/h2>/)?.[0]:html.slice(start,html.indexOf('</h2>',start));
  assert(title?.includes(expected),id+' title must use the same icon as navigation');
 }
 // Verify the supplied icon geometry and color adaptation, not merely that both copies match.
 const shapes={daret:'M4 8a8 8 0 0 1 13-3',dashboard:'M3 18a9 9 0 1 1 18 0z',bills:'M5 3h14v18',cards:'M7 6V5a2 2',transactions:'r="9.5"',payoff:'M6 4c5-2.500',planner:'M3 21v-6h4v6z',rides:'M2 16v-4l3-1',statements:'M8 5V3h9',tax:'M3 9l9-6 9 6z',settings:'M3 6h18M3 12h18M3 18h18',grocery:'M3 3h2l2.4 12h12.2',phone:'<rect x="6" y="2" width="12" height="20"'};
 for(const [,id,svg] of icons){
  assert(svg.includes(shapes[id]),id+' supplied shape');
  assert(svg.includes('stroke="currentColor"'),id+' theme stroke');
  assert(!svg.includes('#1F3F8F'),id+' no hardcoded dark stroke');
  if(id==='settings')assert(svg.includes('fill="var(--pfm-icon-surface, #eef4fd)"'));
  else assert(svg.includes('fill="currentColor" fill-opacity=".22"'),id+' retains two-tone shading');
 }
 assert.match(html,/\.tab :is\(svg,\.nav-icon\)\{width:26px!important;height:26px!important/);
 assert.match(html,/\[data-debt-theme=azure\] body #mainNav \.tab:not\(\.active\) \.nav-icon\{color:#1f3f8f!important/);
 assert.match(html,/\[data-debt-theme=azure\] body #mainNav \.tab\.active \.nav-icon\{color:#fff!important/);
 assert.match(html,/\[data-debt-theme=slate\].*\[data-debt-theme=navy\].*\[data-debt-theme=graphite\].*\[data-debt-theme=obsidian\].*\.nav-icon\{color:var\(--dm-accent\)!important/);
 assert.match(html,/\.page-title-icon\{[^}]*color:inherit!important/);
 assert(!html.includes(".panel-head h2','cards'"));
 assert(!html.includes('.panel-head h2 .ui-icon{width:23px'));
 assert(fs.readFileSync('service-worker.js','utf8').includes('tax.js?v=343'));
});

test('Overlay navigation replaces push layout and closes on selection, outside click, Escape and lock',()=>{
 const html=fs.readFileSync('index.html','utf8'),script=html.match(/<script id="overlay-navigation-script">([\s\S]*?)<\/script>/)[1],css=html.match(/<style id="overlay-navigation">([\s\S]*?)<\/style>/)[1];
 for(const obsolete of ['rail-hidden','rail-animate','desktop-offset','desktop-rail','mobileMenu','safeTopCover','financeRailHidden','desktop-label','rail-label','--nav-top'])assert(!html.includes(obsolete),obsolete);
 assert.match(html,/<\/nav><div id="navBackdrop" aria-hidden="true"><\/div><main>/);
 assert.match(css,/body>header\.topbar\{[^}]*inset:0 0 auto 0!important/);
 assert.match(css,/body>main\{[^}]*width:100%!important[^}]*margin:0!important/);
 assert.match(css,/#mainNav\.menu-open\{transform:translateX\(0\);visibility:visible;pointer-events:auto\}/);
 assert.match(css,/#mainNav\.menu-open\+#navBackdrop\{opacity:1!important;visibility:visible;pointer-events:auto\}/);
 assert(!css.includes('transition:margin-left')&&!css.includes('transition:padding-left'));
 assert(css.includes('prefers-reduced-motion'));
 assert(!script.includes('backdrop.disabled'));assert.match(css,/#navBackdrop\{[^}]*background:rgba\(17,38,64,\.18\)!important;opacity:0!important/);
 const make=()=>({listeners:{},attributes:{},focusCount:0,addEventListener(k,f){this.listeners[k]=f},setAttribute(k,v){this.attributes[k]=v},focus(options){this.focusCount++;this.focusOptions=options}});
 const toggle=make(),nav=make(),backdrop=make(),classes=new Set(),root={dataset:{appAccess:'open'}},doc=make();
 nav.classList={contains:c=>classes.has(c),toggle(c,on){on?classes.add(c):classes.delete(c)}};
 doc.documentElement=root;doc.getElementById=id=>({railToggle:toggle,mainNav:nav,navBackdrop:backdrop})[id];
 let onMutation;vm.runInNewContext(script,{document:doc,MutationObserver:class{constructor(f){onMutation=f}observe(){}}});
 const state=open=>{assert.equal(classes.has('menu-open'),open);assert.equal(toggle.attributes['aria-expanded'],String(open));assert.equal(backdrop.disabled,undefined)};
 state(false);toggle.listeners.click();state(true);backdrop.listeners.click();state(false);assert.equal(toggle.focusCount,1);assert.equal(toggle.focusOptions.preventScroll,true);
 toggle.listeners.click();nav.listeners.click({target:{closest:()=>true},detail:1});state(false);assert.equal(toggle.focusCount,1);
 nav.listeners.click({target:{closest:()=>true},detail:0});assert.equal(toggle.focusCount,1);
 toggle.listeners.click();nav.listeners.click({target:{closest:()=>true},detail:0});state(false);assert.equal(toggle.focusCount,2);
 toggle.listeners.click();doc.listeners.keydown({key:'Escape',preventDefault(){}});state(false);
 toggle.listeners.click();root.dataset.appAccess='lock';onMutation();state(false);
 assert(fs.readFileSync('app3.js','utf8').includes("'#navBackdrop'"));
 const app3Asset=fs.readFileSync('index.html','utf8').match(/app3\.js\?v=\d+/)?.[0];assert(app3Asset&&fs.readFileSync('service-worker.js','utf8').includes(app3Asset));
});

{
 const source=fs.readFileSync('app3.js','utf8');
 const names=['dashboard','bills','transactions','payoff','planner','tax','statements'];
 const make=()=>{const classes=new Set();return {classList:{add:n=>classes.add(n),remove:n=>classes.delete(n),contains:n=>classes.has(n)}}};
 const buttons=names.map(tab=>({...make(),dataset:{tab}}));
 const panels=Object.fromEntries(names.map(n=>{const sections=[{open:true},{open:true}];return [n,{...make(),sections,querySelectorAll:()=>sections.filter(s=>s.open)}]}));
 const frames=[],scroll=[],monthOpen=new Map([['2026-12',true]]);
 const context={document:{querySelectorAll:s=>s==='.tab'?buttons:Object.values(panels),getElementById:n=>panels[n]},window:{scrollTo:o=>scroll.push(o),renderPlanner(){}},txMonthOpen:monthOpen,renderTransactions(){},manualChangesOpen:true,queuePayoffRender(){},requestAnimationFrame:f=>frames.push(f)};
 const activate=vm.runInNewContext(source.slice(source.indexOf('function closeTabSections('),source.indexOf('document.querySelectorAll(".tab").forEach(b=>b.onclick'))+'\nactivateSavedTab',context);
 for(const n of names){
  panels[n].sections.forEach(d=>d.open=true);
  activate(n);
  assert(panels[n].classList.contains('active'));assert(panels[n].sections.every(d=>!d.open));
  assert.equal(scroll.at(-1).top,0);assert.equal(scroll.at(-1).left,0);
  panels[n].sections[0].open=true;frames.shift()();assert(!panels[n].sections[0].open);
 }
 assert.equal(monthOpen.size,0);assert.equal(context.manualChangesOpen,false);
 panels.statements.sections[0].open=true;assert(panels.statements.sections[0].open);
 console.log('PASS tab entry collapses sections, resets scroll and handles delayed rendering without disabling manual expansion');
}

test('Verizon monthly bills and original family plan use one filter and one report group without merging records',()=>{
 const old=ctx.data;
 const state={cards:[],bills:[
  bill('v1','Verizon phone bill','personal',40,'2026-11-20',{paid:{'2026-11-20':true},cashPaidDates:{'2026-11-20':'2026-11-21'},cashPaidAmounts:{'2026-11-20':40}}),
  bill('v2','Verizon phone bill','personal',50,'2026-12-20'),
  bill('v3','Verizon Phone Family Plan','personal',60,'2027-01-20'),
  bill('internet','Verizon Home Internet','personal',70,'2026-12-20'),
  bill('other','Xfinity Phone Installment','personal',80,'2026-12-20'),
 ],phoneLines:{people:[],lines:[],settings:{carrier:'Verizon',selfName:'Me',dueDay:20},paymentRecords:[{id:'payment',phonePersonId:'a',date:'2026-12-22',amount:25},{id:'own',phonePersonId:'self',date:'2026-12-22',amount:20}]}};
 ctx.data=state;
 try{
  const before=JSON.stringify(state);
  const options=vm.runInContext("billFilterGroups().flatMap(g=>g.options)",ctx);
  assert.equal(options.filter(x=>x.label==='Verizon Phone Family Plan').length,1);
  assert(!options.some(x=>x.label.startsWith('Verizon phone bill')));
  assert(options.some(x=>x.label==='Verizon Home Internet'));
  const key=options.find(x=>x.label==='Verizon Phone Family Plan').id;
  ctx.verizonKey=key;
  const rows=vm.runInContext("billScheduleRows(['2026-11','2026-12','2027-01'],new Set([verizonKey]))",ctx);
  assert.deepEqual(Array.from(rows,r=>r.b.id),['v1','v2','v3']);
  const m=api.collect(state,{type:'personal',months:['2026-11','2026-12','2027-01'],billIds:[key.slice(5)]},'2027-01-31');
  assert.equal(m.schedule.length,3);assert(m.schedule.every(r=>r.name==='Verizon Phone Family Plan'));
  assert.equal(m.payments.length,1);assert.equal(m.totals.grossPaid,4000);assert.equal(m.totals.reimbursed,2500);
  assert.equal(m.groups.length,1);assert.equal(m.groups[0].due,15000);assert.equal(m.groups[0].received,2500);assert.equal(m.chosenBill,'Verizon Phone Family Plan');
  assert(api.buildPdf(api.paginate(api.buildReport(m))).length>1000);
  const individual=api.collect(state,{type:'personal',months:['2026-12'],billIds:['v2']},'2027-01-31');
  assert.equal(individual.schedule.length,1);assert.equal(individual.totals.reimbursed,0);
  assert.equal(JSON.stringify(state),before);
 }finally{ctx.data=old}
});

test('Verizon phone accounts spanning personal and business appear only once in every filter',()=>{
 const old=ctx.data;
 const state={cards:[],bills:[
  bill('v1','Verizon phone bill','personal',40,'2026-11-20'),
  bill('v2','Verizon Phone Family Plan','business',50,'2026-12-20',{paid:{'2026-12-20':true},cashPaidDates:{'2026-12-20':'2026-12-21'},cashPaidAmounts:{'2026-12-20':50}}),
  bill('v3','Verizon Phone Family Plan','business',60,'2027-01-20'),
  bill('internet','Verizon Home Internet','business',70,'2026-12-20'),
 ],phoneLines:{settings:{carrier:'Verizon'},paymentRecords:[{id:'p1',phonePersonId:'a',date:'2026-12-22',amount:20}]}};
 ctx.data=state;
 try{
  const original=JSON.stringify(state);
  for(const scope of ['all','bills','personal','business']){
   ctx.testScope=scope;
   const options=vm.runInContext("billFilterGroups(testScope).flatMap(g=>g.options)",ctx);
   assert.equal(options.filter(x=>x.label==='Verizon Phone Family Plan').length,1);
   const key=options.find(x=>x.label==='Verizon Phone Family Plan').id;
   assert.equal(key,'bill:group:verizon-phone');
  }
  const rows=vm.runInContext("billScheduleRows(['2026-11','2026-12','2027-01'],new Set(['bill:group:verizon-phone']))",ctx);
  assert.deepEqual(Array.from(rows,r=>r.b.id),['v1','v2','v3']);
  const opts={months:['2026-11','2026-12','2027-01'],billIds:['group:verizon-phone']};
  const all=api.collect(state,{...opts,type:'all'},'2027-01-31');
  assert.equal(all.groups.length,1);assert.equal(all.groups[0].category,'Business / Personal');assert.equal(all.groups[0].due,15000);assert.equal(all.groups[0].received,2000);
  const business=api.collect(state,{...opts,type:'business'},'2027-01-31');
  assert.equal(business.schedule.length,2);assert.equal(business.totals.due,11000);assert.equal(business.totals.grossPaid,5000);assert.equal(business.totals.reimbursed,0);
  const personal=api.collect(state,{...opts,type:'personal'},'2027-01-31');
  assert.equal(personal.schedule.length,1);assert.equal(personal.totals.due,4000);assert.equal(personal.totals.reimbursed,2000);
  assert.equal(JSON.stringify(state),original);
 }finally{ctx.data=old}
});

test('Visually identical Verizon names with hidden Unicode formatting are grouped, not hidden',()=>{
 const old=ctx.data;
 const variants=['Verizon Phone Family Plan','Verizon Phone Family Plan\u200b','Verizon\u200B Phone Family Plan','Verizon\u00a0Phone Family Plan','Verizon Phone Family Plan\u2060','Ｖｅｒｉｚｏｎ Phone Family Plan','VERIZON—PHONE BILL','Verizon Home Internet'];
 const state={cards:[],bills:variants.map((name,i)=>bill('v'+i,name,i%2?'business':'personal',10+i,'2026-12-20'))};
 ctx.data=state;
 try{
  const original=JSON.stringify(state);
  const options=vm.runInContext("billFilterGroups().flatMap(g=>g.options)",ctx);
  assert.equal(options.filter(x=>x.label==='Verizon Phone Family Plan').length,1);
  assert.equal(options.length,3); // Verizon phone, separate home internet, debt.
  const rows=vm.runInContext("billScheduleRows(['2026-12'],new Set(['bill:group:verizon-phone']))",ctx);
  assert.equal(rows.length,7);
  const m=api.collect(state,{type:'all',months:['2026-12'],billIds:['group:verizon-phone']},'2026-12-30');
  assert.equal(m.schedule.length,7);assert.equal(m.groups.length,1);assert.equal(m.totals.due,9100);
  assert.equal(JSON.stringify(state),original);
 }finally{ctx.data=old}
});

// Exercise the exact dialog renderer, not just the filter model.
test('Rendered Verizon checkbox exists once and applying it selects every matching bill',()=>{
 const old=ctx.data,oldDollar=ctx.$,oldEsc=ctx.esc;
 const names=['Verizon Phone Family Plan','Verizon Phone Familly Plan','Verizon phone bill','Verizon Home Internet'];
 ctx.data={bills:names.map((name,i)=>bill('v'+i,name,i===1?'business':'personal',10,'2026-12-20'))};
 try{
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',dataset:{},checked:false,disabled:false,showModal(){},close(){}});return nodes.get(id)};
  const host=get('#billFilterGroups');
  host.querySelectorAll=selector=>Array.from(host.innerHTML.matchAll(selector.includes('group')?/data-bill-group="([^"]+)"/g:/data-bill-option="([^"]+)"/g),m=>({checked:false,dataset:{[selector.includes('group')?'billGroup':'billOption']:m[1]}}));
  let renderedOptions=[];const query=host.querySelectorAll;host.querySelectorAll=selector=>{const list=query(selector);if(selector.includes('option'))renderedOptions=list;return list};
  ctx.$=get;ctx.esc=String;ctx.applied=null;
  vm.runInContext("openBillFilter({selection:new Set(),onApply:s=>{applied=s}})",ctx);
  assert.equal((host.innerHTML.match(/>Verizon Phone Family Plan<\//g)||[]).length,1);
  const checkbox=renderedOptions.find(el=>el.dataset.billOption==='bill:group:verizon-phone');
  assert(checkbox);checkbox.checked=true;checkbox.onchange();get('#billFilterApply').onclick();
  const selected=vm.runInContext("billScheduleRows(['2026-12'],applied)",ctx);
  assert.deepEqual(Array.from(selected,r=>r.b.id),['v0','v1','v2']);
 }finally{ctx.data=old;ctx.$=oldDollar;ctx.esc=oldEsc}
});

test('Editable common phone bill name covers correct spelling, typo and linked bills; all financial records stay intact',()=>{
 const old=ctx.data,phone=ctx.window.phoneLines;
 const state={cards:[],bills:[
  bill('v1','Verizon Phone Familly Plan','personal',40,'2026-10-20',{paid:{'2026-10-20':true},cashPaidDates:{'2026-10-20':'2026-10-21'},cashPaidAmounts:{'2026-10-20':40}}),
  bill('v2','Verizon Phone Family Plan','personal',50,'2026-11-20'),
  bill('v3','Previously selected custom name','personal',60,'2026-12-20',{phoneCreated:true}),
  bill('internet','Verizon Home Internet','personal',70,'2026-12-20'),
 ],phoneLines:{people:[{id:'a',name:'Alice'}],lines:[],settings:{carrier:'Verizon',selfName:'Me',dueDay:20},paymentRecords:[{id:'p1',phonePersonId:'a',date:'2026-12-22',amount:20}]}};
 ctx.data=state;
 try{
  const before=JSON.stringify(state.bills),paymentHistory=JSON.stringify(state.phoneLines.paymentRecords);
  const opts={type:'personal',months:['2026-10','2026-11','2026-12'],billIds:['group:verizon-phone']};
  const initial=api.collect(state,opts,'2026-12-30');
  assert.equal(initial.schedule.length,3);assert.equal(initial.groups.length,1);assert.equal(initial.groups[0].name,'Verizon Phone Family Plan');
  phone.saveBillingSettings(state,{...phone.settings(state),billName:'  My Mobile Account  '});
  phone.validate(state);
  const options=vm.runInContext("billFilterGroups().flatMap(g=>g.options)",ctx);
  assert.equal(options.filter(x=>x.label==='My Mobile Account').length,1);
  assert.equal(options.find(x=>x.label==='My Mobile Account').id,'bill:group:verizon-phone');
  assert(options.some(x=>x.label==='Verizon Home Internet'));
  const result=api.collect(state,opts,'2026-12-30');
  assert.equal(result.schedule.length,3);assert.equal(result.groups.length,1);assert(result.schedule.every(r=>r.name==='My Mobile Account'));
  assert.equal(result.payments[0].name,'My Mobile Account');assert.equal(result.receipts[0].name,'My Mobile Account');assert.equal(result.chosenBill,'My Mobile Account');
  assert.equal(JSON.stringify(result.totals),JSON.stringify(initial.totals));
  assert.equal(JSON.stringify(state.bills),before);assert.equal(JSON.stringify(state.phoneLines.paymentRecords),paymentHistory);
  assert.throws(()=>phone.saveBillingSettings(state,{...phone.settings(state),billName:' '}),/valid bill name/);
  assert.equal(phone.settings(state).billName,'My Mobile Account');
 } finally {ctx.data=old}
});

test('Business statement defaults, combined cash history, optional comments and compact pagination',()=>{
 assert.deepEqual(Array.from(api.billStatementDefaults),['summary','billSummary','monthly','history','comments']);
 const state=JSON.parse(baseline),old=ctx.data;
 state.bills[0].paymentComments={'2026-12-01':'Recorded rental note'};ctx.data=state;
 try{
  const m=model('business'),r=api.buildReport(m),h=r.sections.find(s=>s.title==='Detailed bill and payment history');
  assert.equal(h.rows.length,8);assert(h.rows.some(row=>row[0].includes('Recorded rental note')));
  assert.equal(h.rows.find(row=>row[0]==='Prior month payment')[4],'$100.00');
  assert.equal(h.rows.find(row=>row[0]==='Paid in January')[4],'—');
  assert(!r.sections.some(s=>s.kind==='chart'||s.title==='Unpaid and upcoming bills'));
  assert.equal(r.sections.find(s=>s.title==='Bill summary').rows.at(-1)[3],'$1,375.00');
  assert(!JSON.stringify(api.buildReport(m,['history'])).includes('Recorded rental note'));
  assert(JSON.stringify(api.buildReport(m,['comments'])).includes('Recorded rental note'));
  assert(api.buildReport(m,['unpaid']).sections.some(s=>s.title==='Unpaid and upcoming bills'));
  const fixture={bills:Array.from({length:36},(_,i)=>{const date='2026-'+String(5+Math.floor(i/5)).padStart(2,'0')+'-'+String(1+i%5*5).padStart(2,'0');return bill('fixture-'+i,['Car Rental','Vehicle Gas','Carwash','Oil Change','Airport Fee'][i%5],'business',100+i,date,{paid:{[date]:true},cashPaidDates:{[date]:date},cashPaidAmounts:{[date]:100+i}})})};ctx.data=fixture;
  const full=api.buildReport(api.collect(fixture,{type:'business',from:'2026-01-01',to:'2026-12-31'},now)),pages=api.paginate(full);
  assert(pages.length<=3);assert(pages.every(p=>p.some(o=>o.type==='text'&&o.top>110&&o.top<730)));
  assert.equal(full.sections.find(s=>s.title==='Detailed bill and payment history').rows.length,36);
  if(process.env.BUSINESS_TEST_PDF)fs.writeFileSync(process.env.BUSINESS_TEST_PDF,api.buildPdf(pages));
 }finally{ctx.data=old}
});

test('Personal bills use the same compact sections, with accurate shared bill and reimbursement accounting',()=>{
 const m=model('personal'),r=api.buildReport(m),s=r.sections.find(s=>s.kind==='cards'),h=r.sections.find(s=>s.title==='Detailed bill and payment history');
 assert.equal(r.title,'Personal Bills Statement');assert(r.compact);
 assert.deepEqual(Array.from(r.sections,v=>v.title),['Statement summary','Bill summary','Monthly breakdown','Detailed bill and payment history']);
 assert.equal(s.cards[0][1],'$1,403.86');assert.equal(s.cards[1][1],'$1,688.92');assert.equal(s.cards[2][1],'$0.00');
 assert(s.note.includes('Reimbursements received: $185.06. Net cash outflow: $1,503.86.'));
 assert(h.note.includes('your share'));assert.equal(h.rows.length,3);
 const phone=h.rows.find(row=>row[0]==='Verizon Phone Family Plan');assert.equal(phone[3],'$153.86');assert.equal(phone[4],'$438.92');
 assert(!r.sections.some(v=>v.title==='Reimbursement payment history'));
 const full=api.buildReport(m,[...api.billStatementDefaults,'shared']);assert.equal(full.sections.find(v=>v.title==='Reimbursement payment history').rows.length,1);
 const shared=full.sections.find(v=>v.title==='Shared bill breakdown');assert.equal(shared.rows[0][4],'$285.06');assert.equal(shared.rows[0][5],'$0.00');
 const linked={...m,shared:m.shared.map(x=>({...x,b:{...x.b,phoneMonths:{[x.key]:'2026-12'}}}))};
 const linkedRows=api.buildReport(linked,['shared']).sections.find(v=>v.title==='Shared bill breakdown').rows;assert.equal(linkedRows[0][4],'—');assert.equal(linkedRows[0][5],'—');
 const pages=api.paginate(r);assert(pages.length<=2);assert(api.buildPdf(pages).length>1000);
 if(process.env.PERSONAL_TEST_PDF)fs.writeFileSync(process.env.PERSONAL_TEST_PDF,api.buildPdf(pages));
 const onlyHome=api.buildReport(model('personal','2026-12-01','2026-12-31','home'));
 assert(!JSON.stringify(onlyHome).includes('your share'));assert(!JSON.stringify(onlyHome).includes('Reimbursements'));
 assert.equal(JSON.stringify(ctx.data),baseline);
});

test('Merged Bills statement selects all, a category, or individual bills without including card payments',()=>{
 const all=model('bills'),business=model('business'),personal=model('personal'),r=api.buildReport(all);
 assert.equal(r.title,'Bills Statement');assert.equal(all.totals.due,business.totals.due+personal.totals.due);assert.equal(all.totals.grossPaid,business.totals.grossPaid+personal.totals.grossPaid);assert.equal(all.totals.debt,0);
 assert.equal(r.sections.find(s=>s.title==='Bill summary').headers[1],'Category');
 assert(r.sections.find(s=>s.title==='Bill summary').rows.some(row=>row[1]==='Business'));
 assert(r.sections.find(s=>s.title==='Bill summary').rows.some(row=>row[1]==='Personal'));
 assert.deepEqual(Array.from(r.sections,s=>s.title),['Statement summary','Bill summary','Monthly breakdown','Detailed bill and payment history']);
 const groups=vm.runInContext("billFilterGroups('bills').filter(g=>g.id!=='debt')",ctx);
 for(const [kind,expected] of [['business',business],['personal',personal]]){
  const ids=groups.find(g=>g.id===kind).options.map(o=>o.id.slice(5));
  assert.equal(api.billSelectionLabel(groups,new Set(ids.map(id=>'bill:'+id))),kind==='business'?'Business bills':'Personal bills');
  const m=api.collect(ctx.data,{type:'bills',from:'2026-12-01',to:'2026-12-31',billIds:ids},now);
  assert.equal(JSON.stringify(m.totals),JSON.stringify(expected.totals));
  assert.equal(api.buildReport(m).title,kind==='business'?'Business Bills Statement':'Personal Bills Statement');
 }
 const individual=api.collect(ctx.data,{type:'bills',from:'2026-12-01',to:'2026-12-31',billIds:['home']},now);
 assert.equal(individual.totals.due,120000);assert.equal(individual.totals.grossPaid,120000);assert.equal(individual.totals.reimbursed,0);assert.equal(individual.groups.length,1);
 assert.equal(api.buildReport(individual).title,'Personal Bills Statement');
 const pages=api.paginate(r);assert(api.buildPdf(pages).length>1000);
 if(process.env.MERGED_TEST_PDF)fs.writeFileSync(process.env.MERGED_TEST_PDF,api.buildPdf(pages));
 assert.equal(JSON.stringify(ctx.data),baseline);
});

test('Combined Credit cards statement preserves balances, payments, and all transaction details without duplicate payment rows',()=>{
 const state={cards:[{id:'a',name:'Visa',issuer:'Bank',startingBalance:1000,creditLimit:2000,dueDay:15,transactions:[{id:'0',date:'2026-11-24',type:'purchase',amount:20},{id:'1',date:'2026-12-01',type:'payment',amount:150,description:'Payment note'},{id:'2',date:'2026-12-02',type:'purchase',amount:80,description:'Purchase note'},{id:'3',date:'2026-12-03',type:'credit',amount:10},{id:'4',date:'2027-01-02',type:'payment',amount:100}]},{id:'b',name:'Other',startingBalance:100,transactions:[{id:'5',date:'2026-12-10',type:'payment',amount:25}]}]};
 const before=JSON.stringify(state),opts={type:'creditCards',months:['2026-12'],cardIds:['a']},m=api.collect(state,opts,now);
 assert.equal(m.cardBalances.length,1);assert.equal(m.cardBalances[0].amount,84000);assert.equal(m.payments.length,1);assert.equal(m.payments[0].amount,15000);assert.equal(m.transactions.length,3);assert.equal(m.transactions[0].balanceAfter,87000);
 const r=api.buildReport(m);assert.equal(r.title,'Credit Cards Statement');assert(r.sections.some(s=>s.title==='Credit card balances'));assert(r.sections.some(s=>s.title==='Payment totals by card'));assert(r.sections.some(s=>s.title==='Visa - transaction history'));assert(!r.sections.some(s=>s.title==='Credit card payment history'));assert.equal(JSON.stringify(r).split('Payment note').length,2);
 const paymentsOnly=api.buildReport(m,['payments']);assert(paymentsOnly.sections.some(s=>s.title==='Credit card payment history'));assert(!paymentsOnly.sections.some(s=>s.title==='Credit card balances'));
 const balanceOnly=api.buildReport(m,['cardBalances']);assert(balanceOnly.sections.some(s=>s.title==='Credit card balances'));assert(!JSON.stringify(balanceOnly).includes('Payment note'));
 const detailsOnly=api.buildReport(m,['cardTransactions']);assert(detailsOnly.sections.some(s=>s.title==='Visa - transaction history'));assert(!detailsOnly.sections.some(s=>s.title==='Payment totals by card'));
 const pages=api.paginate(r);assert(api.buildPdf(pages).length>1000);assert.equal(JSON.stringify(state),before);
 if(process.env.CARDS_TEST_PDF)fs.writeFileSync(process.env.CARDS_TEST_PDF,api.buildPdf(pages));
});

test('Income and savings statement preserves distinct totals and optional histories',()=>{
 const m=model('incomeSavings'),income=model('income'),savings=model('savings');
 assert.equal(m.totals.income,income.totals.income);assert.equal(m.totals.savings,savings.totals.savings);assert.equal(m.totals.due,0);assert.equal(m.totals.debt,0);
 const r=api.buildReport(m);assert.equal(r.title,'Income & savings');assert(r.sections.some(s=>s.title==='Income history'));assert(r.sections.some(s=>s.title==='Savings contribution history'));assert(r.sections.find(s=>s.title==='Monthly recorded activity').headers.includes('Savings contributions'));
 const charts=api.buildReport(m,['charts']);assert.equal(charts.sections.filter(s=>s.kind==='chart').length,2);
 assert(!api.buildReport(m,['incomeDetail']).sections.some(s=>s.title==='Savings contribution history'));assert(!api.buildReport(m,['payments']).sections.some(s=>s.title==='Income history'));
 assert(api.buildPdf(api.paginate(r)).length>1000);assert.equal(JSON.stringify(ctx.data),baseline);
});

require("./moroccan-themes.cjs");

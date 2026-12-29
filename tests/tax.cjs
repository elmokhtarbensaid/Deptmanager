const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app1.js','utf8'),billCode=app.slice(app.indexOf('function billISO('),app.indexOf('function renderBills('));
const ctx={window:{},TextEncoder,Intl,Date,console,data:{}};vm.createContext(ctx);
const minimumCode=app.slice(app.indexOf('function cardMinimum('),app.indexOf('function sortedTx('));
vm.runInContext(billCode+'\n'+minimumCode+'\n'+fs.readFileSync('app6.js','utf8'),ctx);
const api=ctx.window.financeStatements;
vm.runInContext(fs.readFileSync('tax.js','utf8'),ctx);
const {sources,calculate,defaults,report}=ctx.window.taxTest;
const date='2026-05-01',paid={[date]:true};
ctx.data={incomes:[{source:'Uber',amount:70000,date},{source:'Lyft',amount:29000,date},{source:'Other',amount:1000,date},{source:'Future',amount:500,date:'2026-12-30'}],
 bills:[{id:'r',category:'business',name:'Rental',frequency:'once',start:date,paid,amount:425,reimbursements:{[date]:[{date,amount:25}]}},{id:'p',category:'personal',name:'Rent',frequency:'once',start:date,paid,amount:2000}],
 privateRides:[{settledAt:date,settlement:{at:date+'T12:00:00Z',parts:[{total:500},{total:500}]}},{settledAt:date},{quote:{total:200}}]};
const src=sources(ctx.data,'2026-12-26');
assert.equal(src.rides.length,1);assert.equal(src.rides[0].amount,1000);
assert.equal(src.bills.length,1);assert.equal(src.bills[0].amount,400);
const s=defaults(src,{status:'joint',fees:10000,owned:'miles',ownedMileageOK:'yes',ownedH1:1000,ownedH2:1000,rental:'actual',bill_r:'rental',bill_r_pct:50,future:2000});
const r=calculate(src,s);
assert.equal(r.receipts,100000);assert.equal(r.costs,1685);assert.equal(r.profit,98315);
assert.equal(calculate(src,{...s,rental:'miles'}).costs,1485);
assert.equal(calculate(src,s,true).receipts,102000);
assert.equal(calculate(src,{...s,income_Other:'no'}).receipts,99000);
const empty={groups:[],bills:[],rides:[]};
const calc=x=>calculate(empty,defaults(empty,{status:'joint',...x}));
assert.equal(calc({extra:400}).se,0);
assert.equal(calc({extra:100000}).se,14129.55);
assert.equal(calc({wages:100000}).fed,7640);
assert.equal(calc({wages:100000,dependents:2}).ga,2994);
assert.equal(calc({wages:30000,children:2}).refundable,3400);
assert.equal(calc({wages:100000,paid:9000}).due,3493);
assert.equal(calc({wages:100000,paid:9000}).refund,1360);
assert.equal(calc({extra:100000,qbi:'auto'}).taxable,48588.18);
const pdf=report(src,s,r,false);
assert.ok(Buffer.from(pdf).toString().startsWith('%PDF'));
if(process.env.TEST_PDF)fs.writeFileSync(process.env.TEST_PDF,pdf);
console.log('Tax calculations, deposit reconciliation, receipts, deductions and PDF passed');
const multi=defaults(src,{status:'joint',vehicleIds:['v_first','v_second','v_third'],v_firstName:'Owned car',v_firstType:'owned',v_firstStart:'2026-01-01',v_firstEnd:'2026-04-30',v_first:'miles',v_firstMileageOK:'yes',v_firstH1:1000,v_firstSale:'yes',v_firstSaleDate:'2026-05-01',v_firstSalePrice:12000,v_firstSaleMode:'ordinary',v_firstSaleOrdinary:3000,v_secondName:'Rental',v_secondType:'rental',v_secondStart:'2026-05-01',v_secondEnd:'2026-06-30',v_second:'actual',v_thirdName:'Replacement',v_thirdStart:'2026-07-01',v_third:'miles',v_thirdMileageOK:'yes',v_thirdH2:1000,bill_r:'byDate',expenseIds:['x_test'],x_testName:'Permit',x_testDate:'2026-09-02',x_testAmount:100});
const mr=calculate(src,multi);
assert.equal(mr.costs,1985); // 725 + 400 rental + 760 + 100
assert.equal(mr.saleOrdinary,3000);
assert.equal(mr.agi,calculate(src,{...multi,v_firstSaleMode:'pending'}).agi+3000);
assert.equal(mr.se,calculate(src,{...multi,v_firstSaleMode:'pending'}).se);
assert.equal(calculate(src,{...multi,v_secondStart:'2026-05-02'}).costs,1585); // no matching vehicle on payment date
assert.equal(calculate(src,{...multi,v_thirdStart:'2026-05-01'}).costs,1585); // ambiguous
assert.equal(calculate(src,{...multi,v_firstMileageOK:'no'}).costs,1260);
assert.throws(()=>calculate(src,{...multi,v_firstH2:1}),/outside/);
assert.equal(calculate(src,{...multi,x_testDate:'2026-12-31'}).costs,1885); // future unpaid item
assert.equal(calculate(src,{...multi,bill_r:'review'}).costs,1585);
assert.equal(calculate(src,{...multi,v_firstSaleOrdinary:-500}).saleOrdinary,-500);
assert.equal(calc({extra:1000,misc:2000,paid:500}).refund,500);
assert.ok(Buffer.from(report(src,multi,mr,false)).toString().startsWith('%PDF'));
console.log('Vehicle date ranges, mileage eligibility, expense records, sale adjustments and negative AGI refund passed');
const custom=defaults(src,{status:'joint',incomeIds:['i_cash','i_interest'],i_cashName:'Cash ride',i_cashDate:'2026-03-05',i_cashAmount:200,i_interestName:'Interest',i_interestDate:'2026-09-05',i_interestAmount:50,i_interestKind:'ordinary',expenseIds:['x_fuel'],x_fuelName:'Fuel',x_fuelDate:'2026-03-06',x_fuelAmount:30,x_fuelKind:'v_car',vehicleIds:['v_car'],v_car:'miles',v_carMileageOK:'yes',v_carStart:'2026-01-01'});
const cr=calculate(src,custom);
assert.equal(cr.receipts,100200);assert.equal(cr.costs,0);
assert.equal(cr.agi,calculate(src,{...custom,i_interestAmount:0}).agi+50);
assert.equal(cr.se,calculate(src,{...custom,i_interestAmount:0}).se);
assert.equal(calculate(src,{...custom,v_car:'actual'}).costs,30);
assert.equal(calculate(src,{...custom,x_fuelKind:'review'}).costs,0);
assert.equal(calculate(src,{...custom,i_cashDate:'2026-12-31'}).receipts,100000);
assert.equal(calculate({...src,inputTo:'2026-12-31'},{...custom,i_cashDate:'2026-12-31'},true).receipts,100200);
console.log('Named cash income, non-SE ordinary income and vehicle-linked manual expenses passed');
// EITC exact IRS 2026 lookup table, phaseout, eligibility and existing manual input migration.
const {eicLookup}=ctx.window.taxTest;
assert.equal(eicLookup(2455,1,false),842); // IRS Pub 596 example
assert.equal(eicLookup(20747.61,1,true),4427);
assert.equal(eicLookup(50425,1,true),1348);
assert.equal(eicLookup(51592,1,false),3);
assert.equal(eicLookup(51593,1,false),0);
assert.equal(eicLookup(58862,1,true),1);
assert.equal(eicLookup(58863,1,true),0);
assert.equal(eicLookup(70243,3,true),5);
assert.equal(eicLookup(70244,3,true),0);
const screen={extra:35957.09,misc:13632.28,children:1,dependents:1};
const auto=calc({...screen,eitcMode:'auto'});
assert.equal(auto.eic.applied,4427);
assert.equal(auto.federal,-2972.61);
assert.equal(auto.georgia,0);
assert.equal(calc(screen).eic.applied,0);
assert.equal(calc(screen).eic.potential,4427);
assert.equal(calc({...screen,eitcMode:'auto',eitc:123}).eic.applied,4427); // no double counting
assert.equal(calc({...screen,eitc:1000}).eic.applied,1000); // migrated manual
assert.equal(calc({...screen,eitcMode:'off',eitc:1000}).eic.applied,0);
assert.equal(calc({...screen,eitcMode:'auto',eitcInvest:12200}).eic.applied,4427);
assert.equal(calc({...screen,eitcMode:'auto',eitcInvest:12200.01}).eic.applied,0);
assert.equal(calc({...screen,status:'separate',eitcMode:'auto'}).eic.applied,0);
assert.equal(calc({extra:1000,misc:2000,children:1,eitcMode:'auto'}).eic.applied,0);
assert.equal(calc({wages:20000,other:15000,children:1,eitcMode:'auto'}).eic.applied,eicLookup(35000,1,true)); // AGI phaseout
assert.equal(calc({wages:20000,children:1,eitcKids:'2',eitcMode:'auto'}).eic.applied,7316); // eligible child counts differ
assert.ok(Buffer.from(report(empty,defaults(empty,{status:'joint',...screen,eitcMode:'auto'}),auto,false)).toString().startsWith('%PDF'));
console.log('2026 IRS EITC table, eligibility controls, saved manual credit migration, AGI limit and screenshot refund passed');
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/#tax>\.panel\{width:100%;max-width:none!important/);
assert.match(html,/grid-template-rows:subgrid/);
assert.doesNotMatch(html,/#tax \.panel\{max-width:960px/);
assert.match(html,/tax\.js\?v=296/);
assert.match(fs.readFileSync('service-worker.js','utf8'),/tax\.js\?v=296/);
console.log('Full-width tax styling, row alignment and app cache release versions passed');

// Multi-year records must preserve the legacy 2026 settings and use only the chosen tax year.
const {yearSummary,lockRecord,annualRows,annualPdf,nullable,RULES}=ctx.window.taxTest;
const multiYear={...ctx.data,tax2026:{status:'joint',extra:50},taxYears:{2025:{status:'filed',actual:{fedBalance:-100,gaBalance:0},manual:{estimateFed:45}}},incomes:[...ctx.data.incomes,{source:'Prior year only',amount:1234,date:'2025-03-02'}]};
assert.equal(sources(multiYear,'2026-12-27',2025).groups[0].amount,1234);
assert.equal(sources(multiYear,'2026-12-27',2027).groups.length,0);
assert.equal(yearSummary(multiYear,2025,'2026-12-27').estimate.federal,45);
assert.equal(yearSummary(multiYear,2025,'2026-12-27').estimate.georgia,null);
assert.equal(yearSummary(multiYear,2027,'2026-12-27').estimate,null);
assert.equal(yearSummary(multiYear,2026,'2026-12-27').estimate.version,RULES[2026].version);
const legacy=JSON.stringify(multiYear.tax2026);
multiYear.taxYears[2026]=lockRecord(multiYear,2026,'2026-12-27');
const snapshot=JSON.stringify(multiYear.taxYears[2026].snapshot);
multiYear.incomes.push({source:'New payment',amount:999,date:'2026-12-27'});
assert.equal(JSON.stringify(yearSummary(multiYear,2026,'2026-12-28')),snapshot);
assert.equal(JSON.stringify(multiYear.tax2026),legacy);
multiYear.taxYears[2026].locked=false;
assert.notEqual(JSON.stringify(yearSummary(multiYear,2026,'2026-12-28')),snapshot);
assert.equal(nullable(''),null);assert.equal(nullable('0'),0);assert.equal(nullable('-25'),-25);
assert.ok(annualRows(multiYear,2025,'2026-12-27').some(r=>r[0].startsWith('Federal balance')&&r[1]==='-$100.00'));
assert.ok(Buffer.from(annualPdf('Tax archive','2025','Manual record',annualRows(multiYear,2025,'2026-12-27'))).toString().startsWith('%PDF'));
assert.match(html,/taxManagerTabs/);
console.log('Multi-year imports, manual filed values, unsupported rules, frozen archive, reopen, migration and annual PDF passed');

// Build 287: historical calculators, isolated inputs and filed comparisons.
const {comparisonRows,comparisonValues}=ctx.window.taxTest;
const byYear=(year,raw)=>{const src={year,to:year+'-12-31',groups:[],bills:[],rides:[]};return calculate(src,defaults(src,{status:'joint',...raw}))};
for(const [year,miles,childCredit] of [[2023,655,1600],[2024,670,1700],[2025,700,1700]]){
 assert.equal(byYear(year,{extra:10000,owned:'miles',ownedMileageOK:'yes',ownedH1:1000}).costs,miles);
 assert.equal(byYear(year,{wages:20000,children:1}).refundable,childCredit);
 const max=[3995,4213,4328][year-2023];
 assert.equal(eicLookup(21000,1,true,year),max);
 assert.equal(byYear(year,{wages:21000,children:1,eitcMode:'auto'}).eic.applied,max);
 assert.equal(eicLookup(RULES[year].eicCap[5],1,true,year),0);
}
assert.equal(byYear(2024,{wages:100000,dependents:2}).ga,3665.2);
assert.equal(byYear(2025,{wages:100000,dependents:2}).ga,3529.2);
assert.equal(byYear(2023,{wages:19625}).ga,115);
assert.equal(byYear(2023,{wages:100000}).fed,8239);
assert.equal(byYear(2024,{wages:100000}).fed,8035);
assert.equal(byYear(2025,{wages:100000}).fed,7746);
assert.equal(byYear(2024,{wages:40000,tips:10000}).taxable,10800);
assert.equal(byYear(2025,{wages:40000,extra:2000,tips:1000}).taxable,byYear(2025,{wages:40000,extra:2000}).taxable-1000);
assert.equal(eicLookup(51725,1,true,2024),684);
assert.equal(eicLookup(51725,1,true,2025),931);
assert.equal(eicLookup(64425,2,true,2025),3);
assert.equal(eicLookup(64525,3,true,2025),874);
assert.throws(()=>byYear(2022,{extra:10000}),/not available/);
const hist={...multiYear,taxYears:{...multiYear.taxYears,2025:{status:'filed',actual:{fedBalance:0,gaBalance:10,agi:10000},settings:{status:'joint',extra:20000,misc:1000,vehicleIds:['v_car'],v_car:'miles',v_carMileageOK:'yes',v_carStart:'2025-05-01',v_carEnd:'2025-08-30',v_carH1:300,incomeIds:['i_cash'],i_cashName:'Cash ride',i_cashDate:'2025-11-15',i_cashAmount:300,expenseIds:['x_bill'],x_billName:'Permit',x_billDate:'2025-09-01',x_billAmount:100}}}};
const h=yearSummary(hist,2025,'2026-12-27');
assert.equal(h.estimate.version,RULES[2025].version);
assert.equal(h.estimate.values.gross,21534);
assert.equal(h.estimate.values.expenses,1310);
assert.equal(h.estimate.values.profit,20224);
const sale=byYear(2025,{extra:20000,owned:'miles',ownedMileageOK:'yes',ownedStart:'2025-08-01',ownedEnd:'2025-09-30',ownedH1:1000,ownedSale:'yes',ownedSaleDate:'2025-10-01',ownedSalePrice:5000,ownedSaleMode:'ordinary',ownedSaleOrdinary:1200});
assert.equal(sale.costs,700);assert.equal(sale.saleOrdinary,1200);assert.equal(sale.se,byYear(2025,{extra:20000,misc:700}).se);
assert.equal(comparisonRows(h.estimate.values,hist.taxYears[2025].actual).find(x=>x[0].startsWith('Federal balance'))[3],h.estimate.federal);
assert.equal(comparisonRows(h.estimate.values,{}).find(x=>x[0].startsWith('Federal balance'))[3],null);
assert.equal(hist.taxYears[2025].actual.fedBalance,0);
assert.equal(JSON.stringify(hist.tax2026),legacy);
assert.ok(annualRows(hist,2025,'2026-12-27').some(r=>r[0]==='Estimate versus filed return'));
const archived=lockRecord(hist,2025,'2026-12-27');
hist.taxYears[2025]=archived;
hist.incomes=[...hist.incomes,{source:'Late historical entry',date:'2025-12-20',amount:500}];
assert.equal(yearSummary(hist,2025,'2026-12-27'),archived.snapshot);
assert.match(html,/taxComparison/);
assert.ok(Buffer.from(annualPdf('Historical comparison','2025','Test',annualRows(hist,2025,'2026-12-27'))).toString().startsWith('%PDF'));
console.log('2023–2025 annual rules, exact EIC lookup, historical inputs, filed comparison, archived snapshots and 2026 isolation passed');

// Build 287: synthetic examples only; no taxpayer documents or private return amounts.
const reconstruction={year:2024,to:'2024-12-31',groups:[{id:'income_App',name:'App',amount:800,rows:[{date:'2024-04-01',amount:800}]}],bills:[{id:'bill_example',name:'Imported bill',amount:200,rows:[{date:'2024-04-01',amount:200}]}],rides:[]};
const recon=(raw)=>calculate(reconstruction,defaults(reconstruction,{status:'single',returnRound:'dollars',...raw}));
const rr=recon({incomeSource:'gross',grossReceipts:65000,grossReturns:200,feeMode:'separate',feeUber:12000,feeLyft:6000,billsMode:'manual',bill_example:'general',extra:999,vehicleIds:['v_test'],v_test:'actual',v_testStart:'2024-03-01',v_testCost:5000,v_testRent:2000,v_testDep:8000,scLegal:300,scMeals:400,scOffice:100,licenses:500});
assert.equal(rr.gross,64800);assert.equal(rr.grossCosts,34300);assert.equal(rr.profit,30500);
assert.equal(rr.se,4310);assert.equal(rr.agi,28345);
assert.equal(recon({feeMode:'separate',feeUber:600,feeLyft:500,bill_example:'general'}).profit,600);
assert.equal(recon({incomeSource:'gross',grossReceipts:2000,fees:400,billsMode:'manual',bill_example:'general'}).profit,1600);
const premium=byYear(2024,{status:'single',wages:28000,returnRound:'dollars',ptcMode:'annual',ptcFamily:1,ptcVerify:'yes',ptcPremium:6000,ptcBenchmark:5000,ptcAdvance:5100,gbcMode:'simple',gbcCurrent:4000,eitcMode:'off',fedPenalty:125,gaPenalty:21});
assert.equal(premium.ptcRepay,375);assert.equal(premium.regular,1379);assert.equal(premium.preCredit,1754);assert.equal(premium.gbc,1754);assert.equal(premium.gbcUnused,2246);
assert.equal(premium.fed,0);assert.equal(premium.federal,125);assert.equal(premium.ga,862);assert.equal(premium.georgia,883);
const transfer=byYear(2024,{status:'single',wages:28000,gbcMode:'simple',gbcCurrent:4000,gbcTransferred:4000});
assert.equal(transfer.gbc,0);assert.ok(transfer.warnings.some(w=>w.includes('Dealer transfer')));
assert.equal(byYear(2024,{status:'single',wages:28000,gbcMode:'manual',gbcAllowed:500,gbcTransferred:4000}).gbc,500);
assert.equal(byYear(2024,{status:'single',wages:28000,ptcMode:'manual',ptcRefund:200}).ptcRefund,200);
assert.throws(()=>byYear(2024,{ptcMode:'manual',ptcRefund:200,ptcRepay:100}),/both/);
assert.equal(byYear(2024,{status:'single',wages:28000,gaDepAdd:1000,gaDepSub:1000}).ga,byYear(2024,{status:'single',wages:28000}).ga);
assert.equal(byYear(2024,{status:'single',wages:28000,gaNol:1000}).gaBase,15000);
assert.equal(comparisonValues(premium).fedPenalty,125);
console.log('Gross receipt reconstruction, platform fees, expense source, whole-dollar SE, 2024 PTC, business credit, dealer transfer safeguards, Georgia reconciliation and penalty tests passed');

// Build 288: guide answers are per-year navigation metadata, not tax inputs.
const {guideLayout,normalizeGuide,guideHasData}=ctx.window.taxTest;
for(const year of [2024,2025,2026]){
 const source=sources(ctx.data,'2026-12-27',year);
 const setup=defaults(source,{status:'joint',vehicleIds:['v_test'],expenseIds:['x_test'],incomeIds:['i_test'],extra:22000,guideAnswers:{vehicle:'yes',eitc:'unsure',bad:'yes',ptc:'invalid'}});
 const layout=guideLayout(source,setup),keys=[...layout.simple.flat(),...layout.topics.flatMap(t=>t[3])].map(f=>f[0]);
 assert.equal(new Set(keys).size,keys.length,'Each calculator input is rendered exactly once');
 for(const key of ['status','grossReceipts','misc','v_testStart','v_testSale','i_testAmount','x_testAmount','eitcMode','gaPaid','future'])assert.ok(keys.includes(key),key);
 assert.equal(setup.guideAnswers.eitc,'unsure');assert.equal(setup.guideAnswers.bad,undefined);
 assert.ok(guideHasData(source,setup,'vehicle',layout.topics.find(t=>t[0]==='vehicle')[3]));
 const before=calculate(source,setup),after=calculate(source,{...setup,guideAnswers:{vehicle:'no',eitc:'no'}});
 assert.equal(before.federal,after.federal);assert.equal(before.georgia,after.georgia);
}
assert.equal(JSON.stringify(normalizeGuide(null)),'{}');
assert.match(html,/taxSection/);
console.log('Guided form coverage, legacy values, independent eligibility review and annual calculations passed');

// Historical reset clears all manually entered tax data, not imported activity.
const {canResetYear,resetYearInputs}=ctx.window.taxTest;
const original={status:'draft',settings:{grossReceipts:999,vehicleIds:['v_demo'],v_demoDep:100,guideAnswers:{vehicle:'yes'}},manual:{manualIncome:999},vehicles:[{name:'Demo'}],details:'old',actual:{fedBalance:123},notes:'keep',snapshot:{estimate:42}};
const reset=resetYearInputs('2024',original);
assert.equal(JSON.stringify(reset.settings),'{}');
assert.equal(reset.manual,null);
assert.equal(reset.vehicles.length,0);
assert.equal(reset.details,'');
assert.equal(reset.snapshot,null);
assert.equal(JSON.stringify(reset.actual),'{}');
assert.equal(reset.notes,'');
assert.equal(reset.status,'draft');
assert.equal(original.settings.grossReceipts,999);
assert.equal(resetYearInputs('2026',original),null);
assert.equal(resetYearInputs('2025',{...original,locked:true}),null);
assert.equal(canResetYear('2025',original),true);
assert.equal(canResetYear('2023',original),true);
assert.equal(canResetYear('2022',original),true);
assert.match(fs.readFileSync('tax.js','utf8'),/Reset .* inputs/);
console.log('Historical year reset isolation and locked/current year protections passed');

// Build 290: source-based factual entries, meal limit, regular first-year depreciation,
// single-page complete field coverage, prior data and conservative special-case fallback.
const {pageLayout,factualVehicle,simpleSale}=ctx.window.taxTest;
for(const year of [2023,2024,2025,2026]){
 const source={year,groups:[],bills:[],rides:[],to:year+'-12-31'};
 const inputs={status:'single',incomeSource:'gross',grossEntry:'platforms',grossUber:50000,grossLyft:20000,grossOther:4000,feeMode:'separate',feeUber:8000,feeLyft:3000,feeOther:500,mealMode:'facts',mealPaid:1000,vehicleIds:['v_car'],v_car:'actual',v_carType:'owned',v_carStart:year+'-07-01',v_carCostMode:'facts',v_carTotalMiles:20000,v_carActualMiles:15000,v_carRawCost:8000,v_carDepMode:'regular',v_carPurchaseCost:40000,v_carPurchaseCredit:4000,v_carFirstUse:year+'-07-01',v_carNewBusinessCar:'yes',v_carDepClass:'passenger',v_carOnlyAsset:'yes'};
 const s=defaults(source,inputs),v=factualVehicle(s,'v_car');
 assert.equal(v.share,.75);assert.equal(v.cost,6000);assert.equal(v.basis,27000);assert.equal(v.dep,5400);
 const r=calculate(source,s);
 assert.equal(r.gross,74000);assert.equal(r.receipts,62500);assert.equal(r.costs,11900);
 assert.equal(r.profit,50600);
 const grouped=Object.values(pageLayout(source,s)).flat().map(f=>f[0]);
 const legacy=guideLayout(source,s);
 const original=[...legacy.simple.flat(),...legacy.topics.flatMap(t=>t[3])].map(f=>f[0]);
 assert.equal(new Set(grouped).size,grouped.length);assert.deepEqual([...grouped].sort(),[...original].sort());
 assert.equal(factualVehicle({...s,v_carTotalMiles:1000},'v_car').dep,0);
 assert.equal(factualVehicle({...s,v_carOnlyAsset:'review'},'v_car').dep,0);
 assert.equal(factualVehicle({...s,v_carStart:year+'-10-01',v_carFirstUse:year+'-10-01'},'v_car').dep,1350);
 assert.equal(factualVehicle({...s,v_carActualMiles:10000},'v_car').dep,1800);
 assert.equal(factualVehicle({...s,v_carPurchaseCost:200000},'v_car').dep,({2023:12200,2024:12400,2025:12200,2026:12300})[year]*.75);
 const old=defaults(source,{status:'single',incomeSource:'gross',grossReceipts:50000,fees:3000,scMeals:250,vehicleIds:['v_car'],v_car:'actual',v_carCost:1000,v_carDep:2000});
 assert.equal(old.grossEntry,'total');assert.equal(old.mealMode,'verified');assert.equal(calculate(source,old).costs,3250);
 assert.equal(simpleSale({...s,v_carSaleHistory:'yes',v_carPurchaseDate:'2020-01-01',v_carSaleDate:year+'-12-01',v_carSalePrice:18000,v_carPurchasePrice:30000,v_carPriorDep:15000,v_carActualMiles:20000,v_carDepMode:'verified'},'v_car',0),3000);
}
assert.doesNotMatch(fs.readFileSync('tax.js','utf8'),/mountDocuments|taxDocForm|\['documents','Documents'\]/);
console.log('Factual platform income, meals, first-year depreciation, sale recapture, single-page field coverage and legacy data passed');
const full=resetYearInputs('2025',{...original,filingStatus:'joint',federalFiled:'2026-04-01',georgiaFiled:'2026-04-01',customLegacyValue:123});
assert.equal(full.filingStatus,'');assert.equal(full.federalFiled,'');assert.equal(full.georgiaFiled,'');
assert.equal(full.customLegacyValue,undefined);assert.equal(Object.keys(full.actual).length,0);
assert.equal(original.actual.fedBalance,123);
console.log('Full historical reset removes every manually entered field and preserves other years');

// Tax mobile tables must include theme-aware styles and meaningful column labels.
assert.match(html, /#tax \.taxHistory tbody tr\{[^}]*background:var\(--dm-panel2\)/);
assert.match(html, /#tax input\[type=date\]\{[^}]*max-width:100%!important/);
assert.match(fs.readFileSync('tax.js','utf8'), /\['Calculated','Filed','Difference'\]\[i\]/);
for(const label of ['Status','Rule version','Deposits','Net paid bills','Estimated federal','Estimated Georgia','Filed federal','Filed Georgia']) assert.ok(fs.readFileSync('tax.js','utf8').includes('data-label="'+label+'"'));
console.log('Tax mobile comparison, annual history and date sizing safeguards passed');

const {saveEstimateRecord,estimatePrefill}=ctx.window.taxTest;
const saveSrc={year:2025,to:'2025-12-31',groups:[],bills:[],rides:[]};
const saveInputs=defaults(saveSrc,{status:'joint',extra:10000});
const saveResult=calculate(saveSrc,saveInputs);
const priorRecord={status:'ready',actual:{fedBalance:123,gaBalance:0},notes:'keep',federalFiled:'2026-04-01'};
const savedRecord=saveEstimateRecord(priorRecord,saveSrc,saveInputs,saveResult,'2026-12-28T00:00:00.000Z');
assert.equal(savedRecord.savedEstimate.values.fedBalance,saveResult.federal);
assert.equal(savedRecord.savedEstimate.filingStatus,'joint');
assert.equal(savedRecord.actual.fedBalance,123);
assert.equal(savedRecord.status,'ready');
assert.equal(priorRecord.savedEstimate,undefined);
assert.equal(saveEstimateRecord({...priorRecord,locked:true},saveSrc,saveInputs,saveResult),null);
const filled=estimatePrefill(savedRecord.savedEstimate,priorRecord.actual);
assert.equal(filled.fedBalance,undefined);assert.equal(filled.gaBalance,undefined);
assert.equal(filled.gross,saveResult.gross);
assert.equal(estimatePrefill({values:{fedBalance:0,gaBalance:null}},{}).fedBalance,0);
assert.equal(resetYearInputs('2025',savedRecord).savedEstimate,undefined);
assert.ok(annualRows({taxYears:{2025:savedRecord}},2025,'2026-12-28').some(row=>row[0]==='Saved calculator estimate (not a filed return)'));
console.log('Saved estimate, non-overwriting filed prefill, reset and archive report passed');

const {isFinal,isProtected,saveAnnualRecord,createAmendment,archivedState,revisionNumber}=ctx.window.taxTest;
const draftState={taxYears:{2025:{status:'draft',settings:{status:'single',extra:12000},actual:{fedBalance:100},notes:'original'}},incomes:[],bills:[]};
const ready=saveAnnualRecord(draftState,'2025',{status:'ready',filingStatus:'joint',actual:{fedBalance:120}},'2026-12-28');
assert.equal(ready.next.settings.status,'joint');assert.equal(ready.next.locked,undefined);
const final=saveAnnualRecord(draftState,'2025',{status:'filed',filingStatus:'joint',actual:{fedBalance:120}},'2026-12-28').next;
assert.equal(final.locked,true);assert.ok(final.snapshot);assert.equal(final.settings.status,'joint');assert.equal(isFinal(final),true);
const finalState={...draftState,taxYears:{2025:final}};
assert.equal(saveAnnualRecord(finalState,'2025',{status:'draft'},'2026-12-28'),null);
assert.equal(resetYearInputs('2025',final),null);
assert.equal(canResetYear('2025',{status:'filed'}),false);
assert.equal(isProtected({status:'settled'}),true);
assert.equal(saveEstimateRecord(final,saveSrc,saveInputs,saveResult),null);
const amended=createAmendment(finalState,'2025','2026-12-28');
assert.equal(amended.status,'draft');assert.equal(amended.locked,false);assert.equal(revisionNumber(amended),2);
assert.equal(amended.settings.extra,12000);assert.equal(amended.actual.fedBalance,undefined);assert.equal(amended.savedEstimate,null);
assert.equal(amended.revisions[0].actual.fedBalance,120);
assert.equal(revisionNumber(amended.revisions[0]),1);
const before=JSON.stringify(amended.revisions[0]);
amended.settings.extra=30000;assert.equal(amended.revisions[0].settings.extra,12000);
assert.equal(JSON.stringify(amended.revisions[0]),before);
assert.equal(resetYearInputs('2025',amended).revisions[0].actual.fedBalance,120);
const amendedState={...draftState,taxYears:{2025:amended}};
const settled=saveAnnualRecord(amendedState,'2025',{status:'settled',filingStatus:'joint',actual:{fedBalance:150}},'2026-12-28').next;
const second=createAmendment({...draftState,taxYears:{2025:settled}},'2025','2026-12-28');
assert.equal(second.revisions.length,2);assert.equal(second.revisions[1].actual.fedBalance,150);assert.equal(second.revisions[1].revisions,undefined);
assert.equal(JSON.stringify(second.revisions[0]),before);
assert.equal(yearSummary(archivedState(amendedState,'2025',second.revisions[0]),'2025','2027-01-01').estimate.federal,final.snapshot.estimate.federal);
const state2026={tax2026:{status:'single',extra:12000},taxYears:{2026:{status:'draft'}},incomes:[],bills:[]};
const f26=saveAnnualRecord(state2026,'2026',{status:'filed',filingStatus:'joint',actual:{fedBalance:60}},'2026-12-28');
assert.equal(f26.settings2026.status,'joint');assert.ok(f26.next.snapshot);
const a26=createAmendment({...state2026,tax2026:f26.settings2026,taxYears:{2026:f26.next}},'2026','2026-12-28');
assert.equal(a26.revisions[0].settings.status,'joint');
assert.equal(createAmendment(draftState,'2025','2026-12-28'),null);
assert.match(fs.readFileSync('tax.js','utf8'),/Finalize and lock record/);
console.log('Finalized records, immutable amendments, reset isolation, 2026 filing status sync and archive calculations passed');

const {mileageEntry,loggedMiles,applyMileageLog,rulesFor,buildRule,ruleFields}=ctx.window.taxTest;
const year27={taxYears:{2027:{settings:{status:'joint',vehicleIds:['owned'],owned:'miles',ownedName:'Personal car',ownedStart:'2027-01-01',ownedMileageOK:'yes',ownedH1:99999}}},incomes:[],bills:[]};
let src27=sources(year27,'2027-12-31',2027),s27=defaults(src27,year27.taxYears[2027].settings);
assert.equal(s27.ownedMileageSource,'log');
const trip={id:'m_1',date:'2027-01-02',vehicle:'owned',start:'10000',stop:'10150',miles:'125',purpose:'Rideshare',destination:'Atlanta'};
const t1=mileageEntry(trip,s27,[],'2027-12-31');
const t2=mileageEntry({...trip,id:'m_2',date:'2027-07-01',start:10150,stop:10250,miles:75},s27,[t1],'2027-12-31');
assert.throws(()=>mileageEntry({...trip,id:'m_3'},s27,[t1],'2027-12-31'),/overlap/);
assert.throws(()=>mileageEntry({...trip,miles:200},s27,[],'2027-12-31'),/odometer/);
assert.throws(()=>mileageEntry({...trip,date:'2027-02-30'},s27,[],'2027-12-31'),/date/);
assert.throws(()=>mileageEntry(trip,s27,[],'2027-01-01'),/date/);
assert.throws(()=>mileageEntry({...trip,vehicle:'rental'},s27,[],'2027-12-31'),/vehicle/);
year27.taxYears[2027].mileageLog=[t1,t2];
src27=sources(year27,'2027-12-31',2027);s27=defaults(src27,year27.taxYears[2027].settings);
assert.equal(loggedMiles(src27,s27,'owned').total,200);
assert.equal(applyMileageLog(src27,s27).ownedH1,200);
assert.equal(calculate(src27,s27).costs,153);
assert.equal(calculate(src27,{...s27,ownedMileageOK:'no'}).costs,0);
assert.equal(calculate(src27,{...s27,ownedMileageSource:'manual',ownedH1:100}).costs,76.5);
assert.equal(calculate(src27,{...s27,owned:'actual',ownedCostMode:'facts',ownedTotalMiles:400,ownedRawCost:1000,ownedDepMode:'none'}).costs,500);
const mid27=sources(year27,'2027-02-01',2027);
assert.equal(calculate(mid27,defaults(mid27,year27.taxYears[2027].settings)).costs,95.63);
assert.equal(calculate(src27,defaults(src27,{status:'joint',wages:100000})).regular,7504);
assert.equal(eicLookup(20000,1,true,2027),4573);
assert.equal(eicLookup(60787,1,true,2027),0);
assert.equal(calculate(src27,defaults(src27,{status:'joint',wages:30000,children:1})).refundable,1800);
const values27=Object.fromEntries(ruleFields().flatMap(([,fields])=>fields.map(([key])=>[key,key==='gaRate'?4.99:key==='passengerCap'?'':key.split('.').reduce((a,k)=>a[k],RULES[2027])]))); 
Object.assign(values27,{source:'Test annual rules',qbiMin:'yes',tips:'yes',fedVerified:'yes',gaVerified:'no','mileage.0':.8,'mileage.1':.9});
const r28=buildRule(2028,RULES[2027],values27,'test');
assert.equal(r28.year,2028);assert.equal(r28.mileage[1],.9);assert.equal(RULES[2027].mileage[1],.765);
assert.throws(()=>buildRule(2026,RULES[2027],values27,'test'),/2027/);
assert.throws(()=>buildRule(2028,RULES[2027],{...values27,'brackets.single.1':1},'test'),/increasing/);
assert.throws(()=>buildRule(2028,RULES[2027],{...values27,'rates.1':101},'test'),/Percentage/);
const rule27=buildRule(2027,RULES[2027],values27,'custom');
year27.taxYears[2027].taxRule=rule27;
src27=sources(year27,'2027-12-31',2027);s27=defaults(src27,year27.taxYears[2027].settings);
assert.equal(calculate(src27,s27).costs,167.5);
assert.equal(rulesFor(year27,2026).mileage[1],.76);
const frozen27=saveAnnualRecord(year27,'2027',{status:'filed',filingStatus:'joint'},'2027-12-31').next;
assert.equal(frozen27.taxRule.mileage[1],.9);
assert.equal(frozen27.mileageLog.length,2);
const locked27={...year27,taxYears:{2027:frozen27}};
const amend27=createAmendment(locked27,'2027','2027-12-31');
assert.equal(amend27.revisions[0].taxRule.mileage[1],.9);
amend27.taxRule.mileage[1]=.75;amend27.mileageLog[0].miles=5;
assert.equal(amend27.revisions[0].taxRule.mileage[1],.9);
assert.equal(amend27.revisions[0].mileageLog[0].miles,125);
assert.ok(annualRows(locked27,2027,'2027-12-31').some(row=>row[0]==='Business mileage log'));
const future28={taxYears:{2028:{taxRule:r28,settings:{status:'joint',extra:50000}}},incomes:[],bills:[]};
assert.equal(yearSummary(future28,2028,'2028-12-31').estimate.version,r28.version);
assert.equal(sources(future28,'2027-12-31',2028).groups.length,0);
console.log('2027 published limits, dated mileage log, nonduplicate deduction, custom annual rules, separate years and protected amendments passed');

// Mileage log can correct a missing or out-of-range vehicle date in the same save.
const {mileageDatePatch}=ctx.window.taxTest;
const missingStart={...s27,ownedStart:''};
const patchStart=mileageDatePatch(trip,missingStart,'2027-12-31');
assert.equal(patchStart.ownedStart,'2027-01-02');
assert.equal(mileageEntry(trip,{...missingStart,...patchStart},[],'2027-12-31').miles,125);
assert.equal(missingStart.ownedStart,'');
assert.equal(mileageDatePatch(trip,{...s27,ownedStart:'2027-02-01'},'2027-12-31').ownedStart,'2027-01-02');
assert.equal(mileageDatePatch({...trip,date:'2027-08-01'},{...s27,ownedEnd:'2027-07-31'},'2027-12-31').ownedEnd,'2027-08-01');
assert.equal(Object.keys(mileageDatePatch(trip,s27,'2027-12-31')).length,0);
assert.throws(()=>mileageDatePatch({...trip,date:'2027-08-01'},{...s27,ownedSale:'yes',ownedSaleDate:'2027-07-31'},'2027-12-31'),/sold/);
assert.throws(()=>mileageDatePatch(trip,s27,'2027-01-01'),/completed trip/);
assert.throws(()=>mileageDatePatch({...trip,vehicle:'rental'},s27,'2027-12-31'),/vehicle/);
assert.equal(mileageEntry(trip,{...s27,ownedSale:'no',ownedSaleDate:'2027-01-01'},[],'2027-12-31').miles,125);
console.log('Mileage date setup, explicit range corrections, sale boundaries and future date validation passed');

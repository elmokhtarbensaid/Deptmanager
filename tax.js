(() => {
'use strict';
const from='2026-01-01', end='2026-12-31';
const round=x=>Math.round((x+Number.EPSILON)*100)/100, pos=x=>Math.max(0,x);
const money=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'});
const total=rows=>round(rows.reduce((a,b)=>a+b.amount,0));
const status={joint:'Married filing jointly',separate:'Married filing separately',single:'Single',head:'Head of household'};
const limits={
 joint:[24800,100800,211400,403550,512450,768700],
 single:[12400,50400,105700,201775,256225,640600],
 separate:[12400,50400,105700,201775,256225,384350],
 head:[17700,67450,105700,201750,256200,640600]
};
const methods={none:'No vehicle deduction',miles:'Standard mileage',actual:'Actual expenses'};
const kinds={review:'Needs review',skip:'Not deductible / excluded',general:'Business expense (not vehicle operating costs)',byDate:'Vehicle operating cost — match by payment date'};
const vehicleIds=raw=>Array.isArray(raw?.vehicleIds)?[...new Set(raw.vehicleIds.filter(k=>typeof k==='string'&&/^(owned|rental|v_[a-z0-9]+)$/.test(k)))].slice(0,40):
 ['owned','rental'].filter(k=>raw?.[k]!=null&&raw[k]!=='none'||raw?.[k+'H1']||raw?.[k+'H2']||raw?.[k+'Cost']||Object.values(raw||{}).includes(k));
const nameOf=(s,k)=>s[k+'Name']||(k==='owned'?'Previous personal vehicle':k==='rental'?'Rental vehicle':'Unnamed vehicle');
const vehicleKinds=raw=>({...kinds,...Object.fromEntries(vehicleIds(raw).map(k=>[k,nameOf(raw,k)+' · operating costs']))});
function mileageRange(s,k,half,cutoff=end){
 const [start,stop]=period(s,k,{to:cutoff});
 const a=half==='H1'?from:'2026-07-01',b=half==='H1'?'2026-06-30':end;
 const first=start>a?start:a,last=stop<b?stop:b;
 return first<=last?[first,last]:null;
}
function mileageLabel(s,k,half){
 const range=mileageRange(s,k,half,s.cutoff||end);
 return 'Business miles · '+(range?range.join(' to '):(half==='H1'?'Jan–Jun (outside use dates)':'Jul–Dec (outside use dates)'));
}
const vehicleFields=(k,raw)=>[
 [k+'Name','Vehicle name','text',null,'For example, your previous car or a rental.'],
 [k+'Type','Ownership',{owned:'Owned / financed',rental:'Rented / leased'}],
 [k+'Start','First day used for business in 2026','date',null,'Use the first day of actual business use, not necessarily the purchase date.'],
 [k+'End','Last day used for business (blank if still using)','date'],
 [k,'Deduction method',methods,null,'Choose one method per vehicle. If unsure what was claimed previously, leave this as no deduction until confirmed.'],
 [k+'MileageOK','Mileage eligibility',{no:'Not confirmed',yes:'Confirmed eligible'},null,'Owned: standard mileage used in first business year. Leased: use mileage throughout the lease. Confirm prior depreciation and IRS restrictions.',k,'miles'],
 [k+'H1',mileageLabel(raw,k,'H1'),'miles',k,'Only documented business miles, at $0.725/mile.'],
 [k+'H2',mileageLabel(raw,k,'H2'),'miles',k,'Only documented business miles, at $0.76/mile.'],
 [k+'Cost','Other actual vehicle costs ($)','actual',k,'Business portion only, not already counted in paid bills. Include eligible rent, fuel, insurance and maintenance; no loan principal.'],
 [k+'Dep','Allowed 2026 depreciation ($)','actual',k,'Owned vehicles only. Enter the business deduction confirmed from Form 4562, not purchase price or loan payments.'],
 [k+'Sale','Sold this vehicle?',{no:'No',yes:'Yes'},null,'Record the sale separately from Income Planner.'],
 [k+'PurchaseDate','Original purchase date','date',null,'For your tax preparer; can be before 2026.',k+'Sale','yes'],
 [k+'PurchasePrice','Original purchase price ($)',null,null,'Full purchase cost, not the loan balance.',k+'Sale','yes'],
 [k+'SaleDate','Date sold','date',null,'Enter the actual sale date.',k+'Sale','yes'],
 [k+'SalePrice','Sale price before loan payoff ($)',null,null,'The full sale amount, not just cash received.',k+'Sale','yes'],
 [k+'SaleFees','Selling expenses ($)',null,null,'Direct costs of the sale.',k+'Sale','yes'],
 [k+'LoanPayoff','Loan paid off at sale ($)',null,null,'For records only; loan payoff does not reduce taxable gain.',k+'Sale','yes'],
 [k+'PriorDep','Prior depreciation (if known) ($)',null,null,'Include depreciation allowed or allowable, including the depreciation part of mileage. Leave blank if unknown; ask your preparer.',k+'Sale','yes'],
 [k+'SaleMode','Tax treatment of this sale',{pending:'Not reviewed / unsure',none:'Confirmed no taxable effect',ordinary:'Confirmed ordinary gain or loss only',complex:'Capital gain or mixed treatment — review'},null,'Your preparer should determine the business portion, adjusted basis and recapture (Form 4797). The sale itself is not driving income.',k+'Sale','yes'],
 [k+'SaleOrdinary','Confirmed ordinary gain (+) or loss (−) ($)','signed',null,'Enter only the verified ordinary amount; it affects AGI, not self-employment earnings.',k+'SaleMode','ordinary']
];
const expenses=raw=>Array.isArray(raw?.expenseIds)?[...new Set(raw.expenseIds.filter(k=>typeof k==='string'&&/^x_[a-z0-9]+$/.test(k)))].slice(0,100):[];
const incomeIds=raw=>Array.isArray(raw?.incomeIds)?[...new Set(raw.incomeIds.filter(k=>typeof k==='string'&&/^i_[a-z0-9]+$/.test(k)))].slice(0,100):[];
const incomeFields=k=>[[k+'Name','Income description','text',null,'For example: cash ride, cash tip, or other taxable income.'],[k+'Date','Date received','date'],[k+'Amount','Amount received ($)'],[k+'Kind','Tax treatment',{business:'Business income (including cash rides & tips)',ordinary:'Other ordinary taxable income (not work earnings)'},null,'Do not enter vehicle sale proceeds, personal transfers, gifts or income already in Planner. Use W-2 wages in Filing & household.']];
const expenseFields=(k,raw)=>[[k+'Name','Expense description','text'],[k+'Date','Date paid','date'],[k+'Amount','Deductible business amount ($)',null,null,'Only the business portion, not already in Bills or another deduction.'],[k+'Kind','Tax treatment',{general:'Other business expense',review:'Needs review / excluded',...Object.fromEntries(vehicleIds(raw).map(v=>[v,nameOf(raw,v)+' · operating cost']))},null,'Choose a vehicle for fuel, rental, repairs or insurance. These count only with actual expenses; tolls and parking may be separate business expenses.']];
function sources(state,today){
 const to=today>end?end:today;
 const read=type=>window.financeStatements.collect(state,{type,from,to},to,()=>[]);
 const {income}=read('income'),{payments,receipts}=read('business');
 for(const r of [...income,...payments,...receipts])r.amount/=100; // Statement rows use integer cents.
 const group=(rows,key)=>{
  const map=new Map();
  for(const r of rows){
   const id=key(r);
   if(!map.has(id))map.set(id,{id,name:r.name,rows:[]});
   map.get(id).rows.push(r);
  }
  return [...map.values()].map(g=>({...g,amount:total(g.rows)}));
 };
 const bills=group([...payments,...receipts.map(r=>({...r,refund:true,amount:-r.amount}))].sort((a,b)=>a.date.localeCompare(b.date)),r=>'bill_'+r.b.id);
 const rides=[];
 for(const r of state.privateRides||[]){
  const s=r.settlement;
  const date=s?billISO(new Date(s.at)):r.paidOn;
  if(date>=from&&date<=to&&(s||!r.settledAt))rides.push({date,amount:s?total(s.parts.map(p=>({amount:p.total}))):Number(r.quote?.total||0)});
 }
 return {to,groups:group(income,r=>'income_'+r.name),bills,rides};
}
function fields(src,raw={}){
 const sections=[
 ['Filing & household','One self-employed driver, ordinary income and full-year Georgia residency. Confirm filing status and eligibility. Use combined amounts only for a joint return.',[
 ['status','Filing status',{...{'':'Select filing status'},...status}],
 ['children','Eligible children under 17 for federal credit','count'],
 ['dependents','Georgia qualifying dependents','count'],
 ['wages','Your W-2 wages'],['spouse','Spouse W-2 wages (joint only)'],['other','Other ordinary taxable income'],
 ['health','Allowed self-employed health insurance'],['retire','Allowed self-employed retirement deduction'],['adjust','Other adjustments to income']]],
 ['Income Planner','Bank deposits after fees. Exclude transfers, gifts and wages already entered above. Other and Limousine include private work. Never subtract fees withheld from deposits again.',[
 ...src.groups.map(g=>[g.id,g.name+' · '+money(g.amount),{yes:'Business income',no:'Exclude'}]),
 ['extra','Business receipts missing from Planner',null,null,'Cash, tips or other payments not already recorded.'],['remove','Nonbusiness or duplicate deposits to remove',null,null,'Exclude transfers, vehicle sale receipts and duplicate entries.'],
 ['fees','Optional withheld platform fees',null,null,'For reconciliation only: already deducted from your bank deposits, so they do not reduce profit again.'],...incomeIds(raw).flatMap(incomeFields)]],
 ['Vehicles','Add each car you used in 2026, including owned, financed, rented and replacement cars. Use one record per vehicle and enter its business-use dates; never combine mileage and operating costs for the same car.',vehicleIds(raw).flatMap(k=>vehicleFields(k,raw))],
 ['Paid business bills','Automatically reads paid business bills minus recorded reimbursements, not future bills. Review each category, and enter the deductible percentage. Choose a specific vehicle for its costs, or match by payment date only when that date identifies the correct vehicle. Exclude loan principal, personal costs, tax payments and fees already withheld.',src.bills.flatMap(g=>[[g.id,g.name+' · '+money(g.amount),vehicleKinds(raw)],[g.id+'_pct','Business share (%)','percent',g.id]])],
 ['Additional business expenses','Enter only costs missing from Bills. Use named, dated entries for other expenses. Business tolls, parking and loan interest may qualify separately from mileage; never enter costs twice.',[
 ['tolls','Business tolls & parking'],['phone','Business phone & data'],['supplies','Supplies & equipment expensed'],['insurance','Business coverage outside vehicles'],['licenses','Permits & professional fees'],['misc','Other allowable expenses'],...expenses(raw).flatMap(k=>expenseFields(k,raw))]],
 ['Deductions & credits','Use verified allowable amounts. QBI assumes one active qualified business, no capital gains or carryovers. Enter the allowed federal tips deduction after eligibility, caps and phaseouts. Tips stay in business income.',[
 ['qbi','Qualified business income (QBI)',{off:'Excluded',auto:'Calculate if eligible',manual:'Enter verified deduction'}],['qbiAmount','Verified QBI deduction','manual','qbi'],
 ['ded','Federal deduction',{standard:'Standard',custom:'Enter allowed amount'}],['item','Federal deduction amount','custom','ded'],
 ['tips','Allowed federal tips deduction'],['special','Other federal deductions after AGI'],
 ['credit','Other federal nonrefundable credits'],['eitc','Verified federal Earned Income Tax Credit (EITC)',null,null,'Refundable if eligible. Enter a verified amount from the IRS worksheet or preparer; negative AGI alone does not qualify.'],['ref','Other federal refundable credits'],['tax','Additional federal taxes'],
 ['gaAdd','Georgia additions'],['gaSub','Georgia subtractions, including eligible tips'],['gaDed','Georgia deduction',{standard:'Standard',custom:'Enter allowed amount'}],['gaItem','Georgia deduction amount','custom','gaDed'],['gaCredit','Georgia nonrefundable credits'],['gaRef','Georgia refundable credits']]],
 ['Payments & withholding','Enter payments for tax year 2026 only. Do not include payments toward an older return.',[
 ['withheld','Federal withholding'],['paid','Federal estimated payments'],['gaWithheld','Georgia withholding'],['gaPaid','Georgia estimated payments']]],
 ['Year-end scenario','In what-if mode, add income or expenses beyond the imported amounts. You can also change any other form, add vehicles or enter hypothetical sale details without changing actual settings.',[
 ['future','Additional expected deposits'],['cost','Additional expected deductions']]]
 ];
 return sections;
}
function defaults(src,raw={}){
 const s={vehicleIds:vehicleIds(raw),expenseIds:expenses(raw),incomeIds:incomeIds(raw),cutoff:src.inputTo||src.to||end};
 for(const [,,items] of fields(src,{...raw,cutoff:src.inputTo||src.to||end}))for(const [key,,type] of items){
  if(typeof type==='object'&&type!==null){
   s[key]=Object.hasOwn(type,raw[key])?raw[key]:Object.keys(type)[0];
   if(/Type$/.test(key)&&key==='rentalType'&&!raw[key])s[key]='rental';
   // The previous calculator already used mileage if selected; preserve it, but ask for confirmation.
  }else if(type==='text'||type==='date')s[key]=String(raw[key]??'');
  else s[key]=Number(raw[key]??(type==='percent'?100:0));
 }
 return s;
}
function period(s,k,src){return [s[k+'Start']||from,s[k+'End']||(s[k+'Sale']==='yes'&&s[k+'SaleDate'])||src.inputTo||src.to||end]}
function matchVehicle(s,date,src){
 const matches=s.vehicleIds.filter(k=>s[k+'Start']&&date>=period(s,k,src)[0]&&date<=period(s,k,src)[1]);
 return matches.length===1?matches[0]:null;
}
function validateVehicle(src,s,k){
 const [start,stop]=period(s,k,src),n=nameOf(s,k),cutoff=src.inputTo||src.to||end;
 if(s[k+'Start']&&(start<from||start>cutoff)||s[k+'End']&&(stop<from||stop>cutoff)||start>stop)throw Error(n+': choose valid business-use dates through '+cutoff+'.');
 if(s[k]==='miles'&&['H1','H2'].some(h=>s[k+h]&&!mileageRange(s,k,h,cutoff)))throw Error(n+': mileage is outside your business-use period.');
 if(s[k+'Sale']==='yes'&&s[k+'SaleDate']&&(s[k+'SaleDate']<from||s[k+'SaleDate']>cutoff||s[k+'Start']&&s[k+'SaleDate']<start||s[k+'End']&&s[k+'SaleDate']<stop))throw Error(n+': sale date must be in 2026 and no earlier than the business-use period.');
 if(s[k+'Sale']==='yes'&&s[k+'PurchaseDate']&&s[k+'SaleDate']&&s[k+'PurchaseDate']>s[k+'SaleDate'])throw Error(n+': purchase date cannot be after sale date.');
}
function calculate(src,s,forecast=false){
 const rows=[],ledger=[],warnings=[];
 const line=(label,value)=>rows.push([label,money(value)]),heading=t=>rows.push([t]);
 const add=(label,key)=>{if(s[key])line(label,s[key]);return s[key]};
 const joint=s.status==='joint',separate=s.status==='separate';
 const kindsFor=vehicleKinds(s);
 if(src.bills.some(g=>s[g.id]==='review'))warnings.push('Review business bills marked Needs review. They are imported but not deducted until classified.');
 if(src.bills.some(g=>s[g.id]==='byDate'))warnings.push('Date-matched vehicle bills use the actual payment date as a proxy; verify it identifies the car that incurred each cost.');
 if(src.bills.some(g=>s[g.id]==='skip'))warnings.push('Some paid business bills are intentionally excluded.');
 for(const k of s.vehicleIds)validateVehicle(src,s,k);
 if(src.groups.some(g=>g.name==='Other'&&s[g.id]==='yes'))warnings.push('Other is counted as work income. Remove any personal transfers or gifts.');
 if(!s.eitc)warnings.push('Earned Income Tax Credit is not included unless you enter a verified amount in Deductions & credits.');
 let deposits=0,bills=0,manualBusiness=0,manualOrdinary=0;
 heading('01   Business income');
 for(const g of src.groups){
  const use=s[g.id]==='yes';
  line(g.name+(use?'':' (excluded)'),use?g.amount:0);
  if(use)deposits+=g.amount;
  for(const r of g.rows)ledger.push([r.date+'   '+g.name+(use?'':' (excluded)'),money(r.amount)]);
 }
 deposits=round(deposits);
 line('Included deposits',deposits);
 for(const k of s.incomeIds){
  const date=s[k+'Date'],amount=s[k+'Amount'];
  if(amount&&(!s[k+'Name'].trim()||!date||date<from||date>(src.inputTo||src.to||end)))warnings.push('Additional income not included: enter a description and receipt date within the estimate period.');
  else if(amount){
   const business=s[k+'Kind']==='business';
   if(business)manualBusiness+=amount;else manualOrdinary+=amount;
   line(date+' / '+s[k+'Name']+' ('+(business?'business':'other ordinary taxable income')+')',amount);
   ledger.push([date+'   '+s[k+'Name']+' (manual '+(business?'business':'ordinary')+' income)',money(amount)]);
  }
 }
 const receipts=round(deposits+manualBusiness+add('Missing income','extra')-add('Less excluded deposits','remove')+(forecast?add('Expected deposits','future'):0));
 if(receipts<0)throw Error('Removed deposits exceed included income.');
 line('Gross receipts reconstructed with '+money(s.fees)+' in withheld fees',round(receipts+s.fees));
 line('Less the same withheld fees',s.fees);
 line('Income after platform fees',receipts);
 heading('02   Business deductions');
 for(const g of src.bills){
  const kind=s[g.id],pct=s[g.id+'_pct'];
  let amount=0,unmatched=0,excluded=0;
  for(const r of g.rows){
   const v=kind==='byDate'?matchVehicle(s,r.date,src):s.vehicleIds.includes(kind)?kind:null;
   // Reimbursements follow their originating payment's car, not a changed vehicle on the reimbursement date.
   const linked=kind==='byDate'&&r.refund?g.rows.find(p=>!p.refund&&p.key===r.key):null;
   const selected=kind==='byDate'&&r.refund?(linked?matchVehicle(s,linked.date,src):null):v;
   const use=kind==='general'||(selected&&s[selected]==='actual');
   if(kind==='byDate'&&!selected)unmatched++;
   if(selected&&!use)excluded++;
   const deducted=use?round(r.amount*pct/100):0;
   amount+=deducted;
   ledger.push([r.date+'   '+g.name+(r.refund?' reimbursement':'')+(r.legacy?' *':'')+(selected?' / '+nameOf(s,selected):'')+(use?' · '+pct+'%':' (excluded)'),money(r.amount)]);
  }
  amount=round(amount);bills+=amount;
  line(g.name+' / '+kindsFor[kind]+' / '+money(g.amount)+' x '+pct+'%',amount);
  if(unmatched)warnings.push(g.name+': '+unmatched+' payment/reimbursement record(s) not uniquely matched to a vehicle. No deduction for those records.');
  if(excluded)warnings.push(g.name+': '+excluded+' record(s) omitted because the vehicle is not using actual expenses.');
 }
 if(src.bills.some(g=>g.rows.some(r=>r.legacy)))warnings.push('* Verify inferred bill payment dates or amounts.');
 let costs=round(bills),saleOrdinary=0;
 for(const k of s.vehicleIds){
  const n=nameOf(s,k),[start,stop]=period(s,k,src);
  heading(n+' · business use '+start+' to '+stop+' / '+methods[s[k]]);
  if(!s[k+'Start'])warnings.push(n+': enter the business-use start date; automatic date matching is unavailable until then.');
  if(s[k]==='miles'){
   if(s[k+'MileageOK']!=='yes')warnings.push(n+': mileage eligibility not yet confirmed. Mileage is excluded until verified.');
   else for(const [h,rate] of [['H1',.725],['H2',.76]]){
    const miles=s[k+h],a=round(miles*rate);
    if(miles)line(n+' / '+(mileageRange(s,k,h,src.inputTo||src.to||end)||[]).join(' to ')+' / '+miles+' mi x $'+rate,a);costs+=a;
   }
  }else if(s[k]==='actual'){
   line(n+' / additional documented actual costs',s[k+'Cost']);costs+=s[k+'Cost'];
   if(s[k+'Type']==='owned'){line(n+' / verified depreciation',s[k+'Dep']);costs+=s[k+'Dep']}
   else if(s[k+'Dep'])warnings.push(n+': depreciation is excluded for a rental.');
  }
  if(s[k+'Sale']==='yes'){
   const mode=s[k+'SaleMode'];
   line(n+' / sale price (record only, not driving revenue)',s[k+'SalePrice']);
   line(n+' / sale costs (record only)',s[k+'SaleFees']);
   if(!s[k+'SaleDate']||!s[k+'SalePrice'])warnings.push(n+': sale date or proceeds missing.');
   if(mode==='ordinary'&&s[k+'SaleDate']&&s[k+'Type']==='owned')saleOrdinary+=s[k+'SaleOrdinary'];
   else if(mode!=='none'||s[k+'Type']!=='owned')warnings.push(n+': vehicle sale tax impact is not included. Ask your tax preparer to determine gain/loss, depreciation recapture and any capital gain.');
  }
 }
 for(const [key,label] of fields(src,s)[4][2].filter(([key])=>!key.startsWith('x_')))costs+=add(label,key);
 for(const k of s.expenseIds){
  const date=s[k+'Date'],amount=s[k+'Amount'];
  if(amount&&(!s[k+'Name'].trim()||!date||date<from||date>(src.inputTo||src.to||end)))warnings.push('Additional expense not included: enter a description and a payment date within the recorded year.');
  else if(amount){
   const kind=s[k+'Kind'],included=kind==='general'||s[kind]==='actual';
   if(!included)warnings.push(s[k+'Name']+(kind==='review'?': choose a tax treatment to include this expense.':': vehicle expense is excluded because the selected car does not use actual expenses.'));
   line(date+' / '+s[k+'Name']+(kind==='general'?'':' / '+nameOf(s,kind))+(included?'':' (excluded)'),included?amount:0);
   if(included)costs+=amount;
   ledger.push([date+'   '+s[k+'Name']+' (manual business expense'+(included?'':', excluded')+')',money(amount)]);
  }
 }
 costs=round(costs+(forecast?add('Expected additional expenses','cost'):0));
 const profit=round(receipts-costs);
 line('Total business deductions',costs);line('Net profit = income less deductions',profit);
 heading('03   Self-employment and household income');
 const earnings=round(pos(profit)*.9235),base=earnings>=400?earnings:0;
 line('Positive profit x 92.35% (below $400 exempt from SE tax)',earnings);
 const ssBase=Math.min(base,pos(184500-s.wages)),ss=round(ssBase*.124),med=round(base*.029),se=round(ss+med),half=round(se/2);
 line('Social Security / '+money(ssBase)+' x 12.4% ($184,500 less own wages cap)',ss);
 line('Medicare / '+money(base)+' x 2.9%',med);line('Self-employment tax',se);
 const wages=s.wages+(joint?s.spouse:0),threshold=joint?250000:separate?125000:200000;
 const extraMed=round(pos(base+wages-threshold)*.009);
 line('Additional Medicare / 0.9% of wages + SE base above '+money(threshold),extraMed);
 line('Wages plus other ordinary income',round(wages+s.other+manualOrdinary));line('Deductible half of SE tax',half);
 line('Verified ordinary vehicle-sale gain or loss (not SE income)',saleOrdinary);
 const agi=round(profit+wages+s.other+manualOrdinary+saleOrdinary-half-s.health-s.retire-s.adjust);
 line('Health, retirement and other adjustments',round(s.health+s.retire+s.adjust));line('Adjusted gross income (AGI)',agi);
 heading('04   Federal income tax');
 const deduction=s.ded==='custom'?s.item:joint?32200:s.status==='head'?24150:16100;
 line('Federal '+s.ded+' deduction',deduction);line('Allowed tips and other special deductions',round(s.tips+s.special));
 if(s.tips&&(separate||s.tips>Math.min(25000,pos(profit))))throw Error('Check the allowed driver tips deduction against filing status, net profit and the $25,000 limit.');
 const before=round(pos(agi-deduction-s.tips-s.special)),qualified=round(pos(profit-half-s.health-s.retire));
 let qbi=0;
 if(s.qbi==='auto'){
  if(before>(joint?403500:separate?201775:201750))warnings.push('QBI excluded above the simple calculation threshold. Enter a verified deduction.');
  else{
   line('Qualified profit after half SE tax, health and retirement',qualified);
   line('Taxable income before QBI',before);
   qbi=round(Math.max(qualified>=1000?400:0,.2*Math.min(qualified,before)));
  }
 }else if(s.qbi==='manual')qbi=s.qbiAmount;
 line(s.qbi==='auto'?'QBI / 20% of lesser amount, $400 minimum if qualified profit >= $1,000':'QBI deduction',qbi);
 const taxable=round(pos(before-qbi));line('Federal taxable income',taxable);
 let regular=0,low=0;
 [...limits[s.status],Infinity].forEach((high,i)=>{
  const rate=[10,12,22,24,32,35,37][i],part=round(pos(Math.min(taxable,high)-low)),tax=round(part*rate/100);
  if(part)line(money(low)+' to '+money(Math.min(high,taxable))+' / '+money(part)+' x '+rate+'%',tax);
  regular+=tax;low=high;
 });
 regular=round(regular);line('Federal tax before credits',regular);
 const phase=50*Math.ceil(pos(agi-(joint?400000:200000))/1000);
 const eligible=pos(s.children*2200-phase),used=Math.min(regular,eligible);
 const refundable=round(Math.min(eligible-used,1700*s.children,pos(wages+profit-half-2500)*.15));
 if(s.children){
  line(s.children+' x $2,200 less $50 per started $1,000 AGI above '+money(joint?400000:200000),eligible);
  line('Child tax credit used against income tax',used);
  line('Refundable / least of unused, $1,700 per child, 15% of earned income over $2,500',refundable);
  if(s.children>=3)warnings.push('Check the alternate refundable child credit for three or more children.');
 }
 const fedIncome=round(pos(regular-used-s.credit)),fed=round(fedIncome+se+extraMed+s.tax);
 line('Income tax after nonrefundable credits',fedIncome);line('Income + SE + additional Medicare + other taxes',fed);
 const fedPaid=round(s.withheld+s.paid+s.ref+s.eitc+refundable),federal=round(fed-fedPaid);
 line('Federal withholding and estimated payments',round(s.withheld+s.paid));line('Verified earned income credit',s.eitc);line('Other refundable credits',s.ref);line('Less withholding, payments and refundable credits',fedPaid);line('Federal balance (negative = refund)',federal);
 heading('05   Georgia and total');
 const gaDed=s.gaDed==='custom'?s.gaItem:joint?30000:15000;
 const gaBase=round(pos(agi+s.gaAdd-s.gaSub-gaDed-5000*s.dependents));
 line('AGI with Georgia additions less subtractions',round(agi+s.gaAdd-s.gaSub));
 line('Georgia '+s.gaDed+' deduction',gaDed);line(s.dependents+' dependents x $5,000',s.dependents*5000);
 line('Georgia taxable income',gaBase);
 const gaGross=round(gaBase*.0499),ga=round(pos(gaGross-s.gaCredit)),georgia=round(ga-s.gaPaid-s.gaWithheld-s.gaRef);
 line(money(gaBase)+' x 4.99%',gaGross);line('After nonrefundable credits',ga);
 line('Less Georgia payments, withholding and refundable credits',round(s.gaPaid+s.gaWithheld+s.gaRef));
 line('Georgia balance (negative = refund)',georgia);
 const due=round(pos(federal)+pos(georgia)),refund=round(pos(-federal)+pos(-georgia));
 line('Combined tax before payments and refundable credits',round(fed+ga));
 line('Total still owed across separate returns',due);line('Estimated refunds, kept separate',refund);
 return {rows,ledger,warnings,due,refund,federal,georgia,receipts,costs,profit,se,fed,ga,agi,taxable,refundable,saleOrdinary};
}
const scope='2026 planning estimate if income stopped at the cutoff. Annual deductions and credits apply in full. W-2 amounts assume equal taxable, Social Security and Medicare wages. AGI approximates modified AGI. Verify eligibility and reconcile deposits with annual tax summaries.';
const limitsNote='Enter verified amounts for EITC, tips and other special deductions or credits. Unreviewed vehicle sales, capital gain or mixed sale treatment, investment rates, AMT, marketplace insurance reconciliation and penalties require separate review. This is not a filing or an installment calculation.';
const review=src=>'Private Rides cross-check only · '+src.rides.length+' recorded payments totaling '+money(total(src.rides))+'. Log any missing deposits in Income Planner. Quotes, scheduled bills, card repayments and payoff plans are excluded.';
const hidden=(s,type,parent,condition,expected)=>!!(parent&&(type==='percent'?['skip','review'].includes(s[parent]):s[parent]!==type)||condition&&s[condition]!==expected);
function report(src,s,result,forecast){
 const {wrap,buildPdf}=window.financeStatements,pages=[];
 const ink='#193247',accent='#14645f';
 let page,y;
 function text(s,x,top,size=10,bold=false,color=ink,align='left'){page.push({type:'text',s,x,top,size,bold,color,align})}
 function start(){
  page=[];pages.push(page);
  text('PERSONAL FINANCE MANAGER     /     2026',38,29,9,true,accent);
  text('Tax estimate',38,46,20,true);
  text(forecast?'Year-end scenario':'Year to date',574,32,11,true,accent,'right');
  text('Records through '+src.to,574,51,10,false,ink,'right');
  text('Planning only    /    '+status[s.status]+'    /    Georgia',38,755,9);
  text('Page '+pages.length,574,755,9,true,accent,'right');y=83;
 }
 function row(label,value){
  const title=value===undefined;
  const lines=wrap(label,title?515:value?386:516,10,title);
  const h=lines.length*13+8;
  if(y+h+(title?34:0)>738)start();
  if(title)page.push({type:'rect',x:38,top:y,w:536,h,fill:'#e5f1ef'});
  else page.push({type:'line',x:38,x2:574,top:y+h,color:'#dce5ea'});
  if(value)text(value,568,y+4,10,true,accent,'right');
  for(const line of lines){text(line,44,y+4,10,title,title?accent:ink);y+=13}
  y+=8;
 }
 start();
 row('Estimated amount to set aside',money(result.due));
 row('Estimated refunds',money(result.refund));
 for(const line of result.rows)row(...line);
 row('06   Inputs and assumptions');
 for(const [name,,items] of fields(src,s)){
  if(name==='Paid business bills'||(!forecast&&name==='Year-end scenario'))continue;
  for(const [k,label,type,parent,,condition,expected] of items){
   if(hidden(s,type,parent,condition,expected)||k.startsWith('income_')||(!s[k]&&(!type||typeof type!=='object'))||(k==='spouse'&&s.status!=='joint'))continue;
   row(name==='Vehicles'?(nameOf(s,s.vehicleIds.find(id=>k===id||k.startsWith(id)&&k.slice(id.length).match(/^[A-Z]/))||'')+' / '+label):label,type&&typeof type==='object'?type[s[k]]:['count','miles','date','text'].includes(type)?String(s[k]):money(s[k]));
  }
 }
 for(const t of [review(src),...result.warnings,forecast?scope.replace('if income stopped at the cutoff','including remaining amounts entered'):scope,limitsNote,
 'Rates and methods: IRS Publication 505 (2026), Revenue Procedure 2025-32, Schedules SE and 8812, Form 8995, IRS standard mileage rates and Georgia Form 500 instructions. Amounts rounded to cents.'])row(t,'');
 row('07   Source records before adjustments and business percentages');
 for(const entry of result.ledger.sort((a,b)=>a[0].localeCompare(b[0])))row(...entry);
 return buildPdf(pages);
}
if(typeof document==='undefined'){window.taxTest={calculate,sources,defaults,report};return}
const root=document.getElementById('tax');
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const get=id=>root.querySelector('#'+id);
const active=()=>root.classList.contains('active')&&document.documentElement.dataset.appAccess==='open'&&databaseReady&&!databaseBlocked;
let owner,src,form,scenario=false,formMeta,scenarioDraft=null;
function saveSettings(next){
 if(scenario){
  scenarioDraft={...scenarioDraft,...next};
  if(get('taxSaved'))get('taxSaved').textContent='What-if changes only. Your actual tax settings are unchanged.';
  return true;
 }
 const prev=data.tax2026;
 const {cutoff,...settings}=next;
 data.tax2026={...prev,...settings};
 const ok=autoSaveDatabase();
 if(!ok)data.tax2026=prev;
 if(get('taxSaved'))get('taxSaved').textContent=ok?'Saved on this device.':'Could not save. Changes are not stored.';
 return ok;
}
const readForm=()=>defaults(src,{...formMeta,...Object.fromEntries(new FormData(form))});
function modifyList(action,k){
 if(!active()||owner!==data)return;
 const s=readForm();
 if(!form.checkValidity()&&s.status){get('taxSaved').textContent='Check invalid fields before changing the list.';return}
 const isVehicle=action.includes('Vehicle'),isIncome=action.includes('Income'),key=isVehicle?'vehicleIds':isIncome?'incomeIds':'expenseIds';
 if(action.startsWith('add')){
  if(s[key].length>=(isVehicle?40:100))return;
  const id=(isVehicle?'v_':isIncome?'i_':'x_')+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  s[key]=[...s[key],id];
  if(isVehicle)s[id+'Name']='Vehicle '+s[key].length;
  if(saveSettings(s)){mount();const detail=get('taxItem_'+id);if(detail){detail.open=true;detail.querySelector('input')?.focus()}}
 }else{
  if(!confirm('Remove this '+(isVehicle?'vehicle and its tax settings':isIncome?'additional income':'additional expense')+' from the estimate? Existing Income Planner and Bills records will not be deleted.'))return;
  s[key]=s[key].filter(id=>id!==k);
  if(isVehicle){for(const g of src.bills)if(s[g.id]===k)s[g.id]='review';for(const x of s.expenseIds)if(s[x+'Kind']===k)s[x+'Kind']='review'}
  if(saveSettings(s))mount();
 }
}
function mount(){
 if(!active()){
  root.replaceChildren();owner=src=form=null;scenario=false;scenarioDraft=null;
  if(databaseBlocked&&document.documentElement.dataset.appAccess==='open')root.textContent='Tax calculator unavailable while data protection is active.';
  return;
 }
 const opened=[...root.querySelectorAll('details[open]')].map(d=>d.id);
 if(owner&&owner!==data){scenario=false;scenarioDraft=null}
 owner=data;
 try{
  src=sources(data,billISO(new Date()));
  if(scenario)src.inputTo=end;
  const s=defaults(src,scenario?scenarioDraft:data.tax2026);
  formMeta={vehicleIds:s.vehicleIds,expenseIds:s.expenseIds,incomeIds:s.incomeIds};
  const control=([key,label,type,parent,help,condition,expected])=>{
   const name=' name="'+esc(key)+'"';
   const value=esc(s[key]??'');
   const isSelect=type&&typeof type==='object';
   const input=isSelect?'<select'+name+'>'+Object.entries(type).map(([v,l])=>'<option value="'+esc(v)+'"'+(v===s[key]?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select>':
    type==='text'?'<input type="text" maxlength="100"'+name+' value="'+value+'">':
    type==='date'?'<input type="date"'+name+' value="'+value+'">':
    '<input type="number" inputmode="decimal" min="'+(type==='signed'?-999999999:0)+'" step="'+(type==='count'?1:.01)+'" max="'+(type==='percent'?100:type==='count'?50:999999999)+'"'+name+' placeholder="0" value="'+(s[key]?value:'')+'">';
   return '<label><span>'+esc(label)+'</span>'+input+(help?'<small>'+esc(help)+'</small>':'')+'</label>';
  };
  const grid=items=>'<div class="taxGrid">'+items.map(control).join('')+'</div>';
  const item=(id,title,body,action)=>'<details class="taxItem" id="taxItem_'+id+'"><summary>'+esc(title)+'</summary>'+body+'<button type="button" class="secondary taxRemove" data-tax-action="'+action+'" data-key="'+id+'">Remove '+(action==='removeVehicle'?'vehicle':action==='removeIncome'?'income':'expense')+'</button></details>';
  const section=([name,hint,items],i)=>{
   if(i===7&&!scenario)return '<div id="taxGroup7" hidden>'+grid(items)+'</div>';
   let content=grid(items);
   if(i===1)content=grid(items.filter(([k])=>k.startsWith('income_')))+
    s.incomeIds.map(k=>item(k,(s[k+'Name']||'New income')+' · '+money(s[k+'Amount']),grid(incomeFields(k)),'removeIncome')).join('')+
    '<button type="button" class="secondary" data-tax-action="addIncome">+ Add cash / other income</button><details id="taxIncomeAdjust"><summary>Income adjustments / platform fees</summary>'+grid(items.filter(([k])=>!k.startsWith('income_')&&!k.startsWith('i_')))+'</details>';
   if(i===2)content=s.vehicleIds.map(k=>item(k,nameOf(s,k)+' · '+methods[s[k]],grid(vehicleFields(k,s)),'removeVehicle')).join('')+
    '<button type="button" class="secondary" data-tax-action="addVehicle">+ Add vehicle</button>';
   if(i===3)content=src.bills.length?src.bills.map(g=>'<div class="taxBill"><strong>'+esc(g.name)+'</strong><span>'+money(g.amount)+' net paid · '+g.rows.length+' records</span>'+grid([[g.id,'Tax treatment',vehicleKinds(s)],[g.id+'_pct','Business share (%)','percent',g.id]])+'</div>').join(''):'<p>No paid business bills in this period.</p>';
   if(i===4)content=s.expenseIds.map(k=>item(k,(s[k+'Name']||'New expense')+' · '+money(s[k+'Amount']),grid(expenseFields(k,s)),'removeExpense')).join('')+
    '<button type="button" class="secondary" data-tax-action="addExpense">+ Add expense</button><details id="taxLegacyExpenses"><summary>Category totals / existing manual amounts</summary>'+grid(items.filter(([k])=>!k.startsWith('x_')))+'<p>Use a category total OR dated entries for the same expense, not both.</p></details>';
   const suffix=i===1?' · '+money(total(src.groups)):i===2?' · '+s.vehicleIds.length:i===3?' · '+money(total(src.bills)):i===4?' · '+s.expenseIds.length+' entries':'';
   return '<details id="taxGroup'+i+'"'+(!i&&!s.status?' open':'')+'><summary>'+name+suffix+'</summary><p>'+hint+'</p>'+content+(i===1?'<p>'+review(src)+'</p>':'')+'</details>';
  };
  root.innerHTML='<div class="panel"><h2>Tax calculator</h2><p>2026 · Georgia · Records through '+src.to+'</p><div id="taxOverview" aria-live="polite"></div>'+
   '<div class="taxActions"><button id="taxPdf" class="primary">Download tax PDF</button><button id="taxMode" class="secondary"></button></div>'+
   (scenario?'<p class="taxScenarioNote"><strong>What-if mode.</strong> Change any setting below or add expected income or expenses through December 31. Your actual records and saved tax settings will not change. Switching back discards this scenario.</p>':'')+
   '<details id="taxMath"><summary>How it’s calculated</summary><div id="taxSteps"></div></details>'+
   '<h3>Tax information</h3><p id="taxSaved" role="status"></p><form id="taxForm">'+fields(src,s).map(section).join('')+'</form>'+
   '<details id="taxInfo"><summary>Estimate assumptions & limits</summary><p>'+scope+'</p><p>'+limitsNote+'</p><p><a href="https://www.irs.gov/instructions/i1040sc" target="_blank" rel="noopener">IRS Schedule C vehicle rules</a> · <a href="https://www.irs.gov/publications/p544" target="_blank" rel="noopener">IRS sale of business assets</a></p></details></div>';
  for(const id of opened)if(get(id))get(id).open=true;
  form=get('taxForm');
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{get('taxSaved').textContent=scenario?'Editing what-if scenario.':'Editing · changes save when you finish each field.';update()};
  form.onchange=e=>{update(true);if(/^(v_[a-z0-9]+|owned|rental|x_[a-z0-9]+|i_[a-z0-9]+)Name$/.test(e.target.name))mount()};
  form.onclick=e=>{const btn=e.target.closest('[data-tax-action]');if(btn)modifyList(btn.dataset.taxAction,btn.dataset.key)};
  get('taxMode').onclick=()=>{
   if(scenario){if(!confirm('Exit what-if mode and discard this scenario? Your actual tax settings are unchanged.'))return;scenario=false;scenarioDraft=null}
   else{if(!form.checkValidity()){get('taxSaved').textContent='Correct invalid fields before starting a scenario.';return}scenarioDraft=structuredClone(readForm());scenario=true}
   mount();if(scenario)get('taxGroup7').open=true;
  };
  get('taxPdf').onclick=()=>{
   if(!active()||owner!==data)return;
   const snapshot=update();
   if(!snapshot)return;
   const file=new Blob([report(src,snapshot.s,snapshot.result,scenario)],{type:'application/pdf'});
   const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download='Tax-2026-'+(scenario?'scenario-':'YTD-')+src.to+'.pdf';
   root.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  };
  get('taxSaved').textContent=scenario?'What-if changes are not saved to your real tax settings.':'Changes save automatically. Review business bills and credit eligibility.';
  update();
 }catch(e){root.textContent='Tax estimate unavailable. '+e.message}
}
function update(save=false){
 if(!active()||owner!==data)return;
 const s=readForm();
 get('taxMode').textContent=scenario?'Return to actual records':'Try a what-if scenario';
 get('taxPdf').disabled=true;get('taxSteps').replaceChildren();
 const summary=get('taxOverview');
 for(const [,,items] of fields(src,s))for(const [key,label,type,parent,,condition,expected] of items){
  const input=form.elements.namedItem(key);
  if(type==='miles')input.parentElement.querySelector('span').textContent=label;
  input.parentElement.hidden=hidden(s,type,parent,condition,expected)||(key==='spouse'&&s.status!=='joint')||
   s.vehicleIds.some(k=>key===k+'Dep'&&s[k+'Type']==='rental'||key===k+'Sale'&&s[k+'Type']==='rental'&&s[k+'Sale']!=='yes'||key===k+'SaleOrdinary'&&s[k+'Sale']!=='yes'||['H1','H2'].some(h=>key===k+h&&!s[key]&&!mileageRange(s,k,h,src.inputTo||src.to||end)));
  if(!input.parentElement.hidden&&!input.closest('[hidden]')&&!input.validity.valid&&key!=='status'){
   summary.textContent='Check the amount for '+input.parentElement.textContent;return;
  }
 }
 if(save)saveSettings(s);
 for(const k of s.vehicleIds){const d=get('taxItem_'+k);if(d)d.querySelector('summary').textContent=nameOf(s,k)+' · '+methods[s[k]]+(s[k+'Start']?' · '+s[k+'Start']+' to '+(s[k+'End']||'ongoing'):'')}
 for(const k of [...s.expenseIds,...s.incomeIds]){const d=get('taxItem_'+k);if(d)d.querySelector('summary').textContent=(s[k+'Name']||'New entry')+' · '+money(s[k+'Amount'])}
 if(!s.status){summary.textContent='Imported '+money(total(src.groups))+' in income and '+money(total(src.bills))+' in net business bills. Select your filing status to calculate an estimate.';return}
 try{
  const result=calculate(src,s,scenario);
  const card=(label,x)=>'<div><span>'+label+'</span><strong>'+money(x)+'</strong></div>';
  const balance=(label,x)=>card(label+(x<0?' refund':' due'),Math.abs(x));
  summary.innerHTML='<div class="taxHero"><span>'+(scenario?'Year-end scenario':'Year to date')+(result.due===0&&result.refund?' · Estimated refund':' · Estimated amount to set aside')+'</span><strong>'+money(result.due===0&&result.refund?result.refund:result.due)+'</strong><span>'+status[s.status]+(result.refund&&result.due?' · Separate refunds '+money(result.refund):'')+'</span></div>'+
   '<div class="taxGrid">'+balance('Federal',result.federal)+balance('Georgia',result.georgia)+card('Business deposits',result.receipts)+card('Deductions',result.costs)+card('Net profit',result.profit)+card('Adjusted gross income (AGI)',result.agi)+card('Self-employment tax',result.se)+card('Refundable child credit',result.refundable)+'</div>'+
   '<p>'+(scenario?'Includes your remaining income and expense estimates.':'If earnings stopped today, using full annual deductions.')+' Review deposits, deductions and credits before relying on this estimate.</p>'+
   (result.agi<0?'<p>Negative AGI does not automatically give you a refund. Refundable credits and tax payments determine your refund; earned income can differ from AGI.</p>':'')+
   (result.warnings.length?'<details><summary>Estimate needs review ('+result.warnings.length+')</summary>'+result.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>':'');
  get('taxSteps').innerHTML=result.rows.map(([l,v])=>v?'<div><span>'+esc(l)+'</span><b>'+v+'</b></div>':'<h4>'+esc(l)+'</h4>').join('');
  get('taxPdf').disabled=false;
  return {s,result};
 }catch(e){summary.textContent=e.message}
}
new MutationObserver(mount).observe(root,{attributeFilter:['class']});
new MutationObserver(mount).observe(document.documentElement,{attributeFilter:['data-app-access']});
window.renderTax=()=>{if(root.classList.contains('active'))mount()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active()&&src?.to!==[billISO(new Date()),end].sort()[0])mount()});
mount();
})();

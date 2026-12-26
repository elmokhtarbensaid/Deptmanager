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
const kinds={skip:'Excluded',general:'Business expense',owned:'Owned car cost',rental:'Rental car cost'};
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
function fields(src){
 const sections=[
 ['Filing & household','One self-employed driver, ordinary income and full-year Georgia residency. Confirm filing status and eligibility. Use combined amounts only for a joint return.',[
 ['status','Filing status',{...{'':'Select filing status'},...status}],
 ['children','Eligible children under 17 for federal credit','count'],
 ['dependents','Georgia qualifying dependents','count'],
 ['wages','Your W-2 wages'],['spouse','Spouse W-2 wages (joint only)'],['other','Other ordinary taxable income'],
 ['health','Allowed self-employed health insurance'],['retire','Allowed self-employed retirement deduction'],['adjust','Other adjustments to income']]],
 ['Income Planner','Bank deposits after fees. Exclude transfers, gifts and wages already entered above. Other and Limousine include private work. Never subtract fees withheld from deposits again.',[
 ...src.groups.map(g=>[g.id,g.name+' · '+money(g.amount),{yes:'Business income',no:'Exclude'}]),
 ['extra','Business receipts missing from Planner'],['remove','Nonbusiness or duplicate deposits to remove'],
 ['fees','Optional withheld fees to reconcile gross receipts']]],
 ['Vehicles','Choose separately for each vehicle. Enter only documented business miles or the business share of costs missing from Bills. Check prior depreciation and lease eligibility before choosing mileage. Review any sale with your preparer.',
 ['owned','rental'].flatMap((k,i)=>{
 const n=i?'Rental car':'Owned car';
 return [[k,n+' method',methods],[k+'H1',n+' miles · Jan–Jun','miles',k],[k+'H2',n+' miles · Jul–Dec','miles',k],[k+'Cost',n+' actual costs not in Bills','actual',k]];
 })],
 ['Paid business bills','Payments less recorded reimbursements. Assign each bill and enter the deductible percentage. Vehicle costs only count under actual expenses. For mixed vehicles, exclude the bill and split amounts manually. Exclude taxes, loan principal and fees already withheld.',src.bills.flatMap(g=>[[g.id,g.name+' · '+money(g.amount),kinds],[g.id+'_pct','Deductible share (%)','percent',g.id]])],
 ['Additional business expenses','Business amounts missing from selected bills only. Exclude commuting and personal use.',[
 ['tolls','Business tolls & parking'],['phone','Business phone & data'],['supplies','Supplies & equipment expensed'],['insurance','Business coverage outside vehicles'],['licenses','Permits & professional fees'],['misc','Other allowable expenses']]],
 ['Deductions & credits','Use verified allowable amounts. QBI assumes one active qualified business, no capital gains or carryovers. Enter the allowed federal tips deduction after eligibility, caps and phaseouts. Tips stay in business income.',[
 ['qbi','Qualified business income (QBI)',{off:'Excluded',auto:'Calculate if eligible',manual:'Enter verified deduction'}],['qbiAmount','Verified QBI deduction','manual','qbi'],
 ['ded','Federal deduction',{standard:'Standard',custom:'Enter allowed amount'}],['item','Federal deduction amount','custom','ded'],
 ['tips','Allowed federal tips deduction'],['special','Other federal deductions after AGI'],
 ['credit','Other federal nonrefundable credits'],['eitc','Verified earned income credit'],['ref','Other federal refundable credits'],['tax','Additional federal taxes'],
 ['gaAdd','Georgia additions'],['gaSub','Georgia subtractions, including eligible tips'],['gaDed','Georgia deduction',{standard:'Standard',custom:'Enter allowed amount'}],['gaItem','Georgia deduction amount','custom','gaDed'],['gaCredit','Georgia nonrefundable credits'],['gaRef','Georgia refundable credits']]],
 ['Payments & withholding','Enter payments for tax year 2026 only. Do not include payments toward an older return.',[
 ['withheld','Federal withholding'],['paid','Federal estimated payments'],['gaWithheld','Georgia withholding'],['gaPaid','Georgia estimated payments']]],
 ['Year-end scenario','Optional remaining business amounts through December 31. Update these amounts as actual deposits arrive. All other settings stay the same.',[
 ['future','Additional expected deposits'],['cost','Additional expected deductions']]]
 ];
 return sections;
}
function defaults(src,raw={}){
 const s={};
 for(const [,,items] of fields(src))for(const [key,,type] of items){
  s[key]=typeof type==='object'?(Object.hasOwn(type,raw[key])?raw[key]:Object.keys(type)[0]):Number(raw[key]??(type==='percent'?100:0));
 }
 return s;
}
function calculate(src,s,forecast=false){
 const rows=[],ledger=[],warnings=[];
 const line=(label,value)=>rows.push([label,money(value)]),heading=t=>rows.push([t]);
 const add=(label,key)=>{if(s[key])line(label,s[key]);return s[key]};
 const joint=s.status==='joint',separate=s.status==='separate';
 if(src.bills.some(g=>s[g.id]==='skip'))warnings.push('Some paid business bills are excluded. Review their categories and deductible shares.');
 if(src.bills.some(g=>['owned','rental'].includes(s[g.id])&&s[s[g.id]]!=='actual'))warnings.push('Vehicle bills count only when that vehicle uses actual expenses.');
 if(src.groups.some(g=>g.name==='Other'&&s[g.id]==='yes'))warnings.push('Other is counted as work income. Remove any personal transfers or gifts.');
 if(s.children&&!s.eitc)warnings.push('Earned income credit is set to zero. Check eligibility before relying on this balance.');
 let deposits=0,bills=0;
 heading('01   Business income');
 for(const g of src.groups){
  const use=s[g.id]==='yes';
  line(g.name+(use?'':' (excluded)'),use?g.amount:0);
  if(use)deposits+=g.amount;
  for(const r of g.rows)ledger.push([r.date+'   '+g.name+(use?'':' (excluded)'),money(r.amount)]);
 }
 deposits=round(deposits);
 line('Included deposits',deposits);
 const receipts=round(deposits+add('Missing income','extra')-add('Less excluded deposits','remove')+(forecast?add('Expected deposits','future'):0));
 if(receipts<0)throw Error('Removed deposits exceed included income.');
 line('Gross receipts reconstructed with '+money(s.fees)+' in withheld fees',round(receipts+s.fees));
 line('Less the same withheld fees',s.fees);
 line('Income after platform fees',receipts);
 heading('02   Business deductions');
 for(const g of src.bills){
  const kind=s[g.id],pct=s[g.id+'_pct'];
  const use=kind==='general'||s[kind]==='actual';
  const amount=use?round(g.amount*pct/100):0;
  bills+=amount;
  line(g.name+' / '+kinds[kind]+' / '+money(g.amount)+(use?' x '+pct+'%':' excluded'),amount);
  for(const r of g.rows)ledger.push([r.date+'   '+g.name+(r.refund?' reimbursement':'')+(r.legacy?' *':'')+(use?'':' (excluded)'),money(r.amount)]);
 }
 if(src.bills.some(g=>g.rows.some(r=>r.legacy)))warnings.push('* Verify inferred bill payment dates or amounts.');
 let costs=round(bills);
 for(const k of ['owned','rental']){
  const n=k==='owned'?'Owned car':'Rental car';
  if(s[k]==='miles'){
   for(const [h,rate] of [['H1',.725],['H2',.76]]){
    const miles=s[k+h],a=round(miles*rate);
    line(n+(h==='H1'?' Jan-Jun ':' Jul-Dec ')+miles+' mi x $'+rate,a);costs+=a;
   }
  }else line(n+' / '+methods[s[k]]+' outside Bills',s[k]==='actual'?s[k+'Cost']:0);
  if(s[k]==='actual')costs+=s[k+'Cost'];
 }
 for(const [key,label] of fields(src)[4][2])costs+=add(label,key);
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
 line('Wages plus ordinary income',round(wages+s.other));line('Deductible half of SE tax',half);
 const agi=round(profit+wages+s.other-half-s.health-s.retire-s.adjust);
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
 line('Less withholding, payments and refundable credits',fedPaid);line('Federal balance (negative = refund)',federal);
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
 return {rows,ledger,warnings,due,refund,federal,georgia,receipts,costs,profit,se,fed,ga,agi,taxable,refundable};
}
const scope='2026 planning estimate if income stopped at the cutoff. Annual deductions and credits apply in full. W-2 amounts assume equal taxable, Social Security and Medicare wages. AGI approximates modified AGI. Verify eligibility and reconcile deposits with annual tax summaries.';
const limitsNote='Enter verified amounts for EITC, tips and other special deductions or credits. Vehicle sale and depreciation recapture, investment rates, AMT, marketplace insurance reconciliation and penalties require separate review. This is not a filing or an installment calculation.';
const review=src=>'Private Rides cross-check only · '+src.rides.length+' recorded payments totaling '+money(total(src.rides))+'. Log any missing deposits in Income Planner. Quotes, scheduled bills, card repayments and payoff plans are excluded.';
const hidden=(s,type,parent)=>parent&&(type==='percent'?s[parent]==='skip':s[parent]!==type);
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
 for(const [name,,items] of fields(src)){
  if(name==='Paid business bills'||(!forecast&&name==='Year-end scenario'))continue;
  for(const [k,label,type,parent] of items){
   if(hidden(s,type,parent)||k.startsWith('income_')||(!s[k]&&typeof type!=='object')||(k==='spouse'&&s.status!=='joint'))continue;
   row(label,typeof type==='object'?type[s[k]]:type==='count'||type==='miles'?String(s[k]):money(s[k]));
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
let owner,src,form,scenario=false;
function mount(){
 if(!active()){
  root.replaceChildren();owner=src=form=null;
  if(databaseBlocked&&document.documentElement.dataset.appAccess==='open')root.textContent='Tax calculator unavailable while data protection is active.';
  return;
 }
 const opened=[...root.querySelectorAll('details[open]')].map(d=>d.id);
 owner=data;
 try{
  src=sources(data,billISO(new Date()));
  const s=defaults(src,data.tax2026);
  const control=([key,label,type,parent])=>{
   const name=' name="'+esc(key)+'"';
   const input=typeof type==='object'?'<select'+name+' required>'+Object.entries(type).map(([v,l])=>'<option value="'+v+'"'+(v===s[key]?' selected':'')+'>'+l+'</option>').join('')+'</select>':
    '<input type="number" inputmode="decimal" min="0" step="'+(type==='count'?1:.01)+'" max="'+(type==='percent'?100:type==='count'?50:999999999)+'"'+name+' placeholder="0" value="'+(s[key]||'')+'">';
   return '<label>'+esc(label)+input+'</label>';
  };
  root.innerHTML='<div class="panel"><h2>Tax calculator</h2><p>2026 · Georgia · Records through '+src.to+'</p><div id="taxOverview" aria-live="polite"></div>'+
   '<div class="taxActions"><button id="taxPdf" class="primary">Download tax PDF</button><button id="taxMode" class="secondary"></button></div>'+
   '<details id="taxMath"><summary>How it’s calculated</summary><div id="taxSteps"></div></details>'+
   '<h3>Tax settings</h3><p id="taxSaved" role="status"></p><form id="taxForm">'+fields(src).map(([name,hint,items],i)=>
    '<details id="taxGroup'+i+'"'+(!i&&!s.status?' open':'')+'><summary>'+name+'</summary><p>'+hint+'</p><div class="taxGrid">'+items.map(control).join('')+'</div>'+
    (i===1?'<p>'+review(src)+'</p>':i===3&&!items.length?'<p>No paid business bills in this period.</p>':'')+'</details>').join('')+'</form>'+
   '<details id="taxInfo"><summary>Estimate assumptions & limits</summary><p>'+scope+'</p><p>'+limitsNote+'</p></details></div>';
  for(const id of opened)if(get(id))get(id).open=true;
  form=get('taxForm');
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{get('taxSaved').textContent='Editing · changes save when you finish each field.';update()};
  form.onchange=()=>update(true);
  get('taxMode').onclick=()=>{scenario=!scenario;update();if(scenario)get('taxGroup7').open=true};
  get('taxPdf').onclick=()=>{
   if(!active()||owner!==data)return;
   const snapshot=update();
   if(!snapshot)return;
   const file=new Blob([report(src,snapshot.s,snapshot.result,scenario)],{type:'application/pdf'});
   const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download='Tax-2026-'+(scenario?'scenario-':'YTD-')+src.to+'.pdf';
   root.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  };
  get('taxSaved').textContent='Changes save automatically. Review business bills and credit eligibility.';
  update();
 }catch(e){root.textContent='Tax estimate unavailable. '+e.message}
}
function update(save=false){
 if(!active()||owner!==data)return;
 const s=defaults(src,Object.fromEntries(new FormData(form)));
 get('taxMode').textContent=scenario?'Show year to date':'Year-end scenario';
 get('taxPdf').disabled=true;get('taxSteps').replaceChildren();
 const summary=get('taxOverview');
 for(const [,,items] of fields(src))for(const [key,,type,parent] of items){
  const input=form.elements.namedItem(key);
  input.parentElement.hidden=!!hidden(s,type,parent)||(key==='spouse'&&s.status!=='joint');
  if(!input.validity.valid&&key!=='status'){
   summary.textContent='Check the amount for '+input.parentElement.textContent;return;
  }
 }
 if(save){
  const prev=data.tax2026;
  data.tax2026={...prev,...s};
  const ok=autoSaveDatabase();
  if(!ok)data.tax2026=prev;
  get('taxSaved').textContent=ok?'Saved on this device.':'Could not save. This preview has unsaved changes.';
 }
 if(!s.status){summary.textContent='Select your filing status below to see your estimate.';return}
 try{
  const result=calculate(src,s,scenario);
  const card=(label,x)=>'<div><span>'+label+'</span><strong>'+money(x)+'</strong></div>';
  const balance=(label,x)=>card(label+(x<0?' refund':' due'),Math.abs(x));
  summary.innerHTML='<div class="taxHero"><span>'+(scenario?'Year-end scenario':'Year to date')+' · Estimated amount to set aside</span><strong>'+money(result.due)+'</strong><span>'+status[s.status]+(result.refund?' · Separate refunds '+money(result.refund):'')+'</span></div>'+
   '<div class="taxGrid">'+balance('Federal',result.federal)+balance('Georgia',result.georgia)+card('Business deposits',result.receipts)+card('Deductions',result.costs)+card('Net profit',result.profit)+card('SE tax in federal',result.se)+'</div>'+
   '<p>'+(scenario?'Includes your remaining income and expense estimates.':'If earnings stopped today, using full annual deductions.')+' Review deposits, deductions and credits before relying on this estimate.</p>'+
   result.warnings.map(w=>'<p>'+esc(w)+'</p>').join('');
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

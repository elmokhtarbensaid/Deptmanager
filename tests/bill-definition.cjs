const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync('app1.js','utf8'),html=fs.readFileSync('index.html','utf8');
const keys=['name','amount','shared','fullAmount','amountType','category','start','frequency','planBalance','planInterest','planApr'];
const fields=Object.fromEntries(keys.map(k=>[k,{value:'',checked:false}]));fields.namedItem=k=>fields[k];
const nodes=new Map(),node=q=>{if(!nodes.has(q))nodes.set(q,{});return nodes.get(q)};
const choices=[...html.matchAll(/data-bill-choice="([^"]+)" data-bill-value="([^"]+)"/g)].map(m=>({dataset:{billChoice:m[1],billValue:m[2]},setAttribute(k,v){this[k]=v}}));
const f={elements:fields,querySelector:node,querySelectorAll:s=>s==='[data-bill-choice]'?choices:[]},d={querySelector:()=>f,showModal(){this.open=true},close(){this.open=false}};
class FixtureDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-20T12:00:00']))}}
class FD{get(k){return fields[k].value}}
const state={cards:[],bills:[{id:'rental',name:'Rental',category:'business',amount:425,start:'2026-12-01',frequency:'weekly',amountType:'fixed',paid:{'2026-12-01':true,'2026-12-08':true,'2026-12-15':true},actual:{'2026-12-01':375,'2026-12-08':390,'2026-12-15':390,'2026-12-29':500},paidDates:{'2026-12-01':'2026-12-01','2026-12-08':'2026-12-08','2026-12-15':'2026-12-15'},cashPaidDates:{'2026-12-01':'2026-12-02','2026-12-08':'2026-12-08','2026-12-15':'2026-12-16'},cashPaidAmounts:{'2026-12-01':375,'2026-12-08':390,'2026-12-15':390},paymentDates:{'2026-12-22':'2026-12-23','2026-12-29':'2026-12-30'},includePlanner:false}]};
let saves=0;const ctx={Date:FixtureDate,data:state,document:{getElementById:()=>d},FormData:FD,structuredClone,uid:()=>('new'+saves),autoSaveDatabase(){saves++;return true},render(){},toast(){},confirm:()=>true,console};vm.createContext(ctx);
vm.runInContext(js.slice(js.indexOf('function billISO('),js.indexOf('function renderBills('))+'\n'+js.slice(js.indexOf('function openBill(i='),js.indexOf('function editBillAmount(')),ctx);
const run=s=>vm.runInContext(s,ctx),submit=()=>f.onsubmit({preventDefault(){}});
run('openBill(0)');assert.equal(choices.find(x=>x.dataset.billValue==='business')['aria-pressed'],'true');assert.equal(fields.start.value,'2026-12-23');fields.start.value='2026-12-28';fields.amount.value='450';submit();assert(!d.open);assert.equal(saves,1);
const b=state.bills[0];assert.equal(b.start,'2026-12-01');assert.equal(b.cashPaidDates['2026-12-01'],'2026-12-02');assert.equal(b.cashPaidAmounts['2026-12-01'],375);assert.equal(b.actual['2026-12-08'],390);
assert.equal(run("billRows('2026-12-28','2026-12-28')[0].amount"),450);assert.equal(run("billRows('2027-01-04','2027-01-04')[0].amount"),450);assert.equal(run("billRows('2026-12-23','2026-12-23').length"),0);
run('openBill(-1)');fields.name.value='Variable gas';choices.find(x=>x.dataset.billValue==='variable').onclick();assert.equal(choices.find(x=>x.dataset.billValue==='variable')['aria-pressed'],'true');assert.equal(fields.amount.required,false);fields.amount.value='';submit();
assert.equal(saves,2);assert.equal(state.bills[1].amount,0);assert.equal(run("billRows('2026-12-20','2026-12-20').find(x=>x.b.name==='Variable gas').estimated"),true);
run('openBill(-1)');fields.name.value='Variable with estimate';fields.amountType.value='variable';fields.amountType.onchange();fields.amount.value='70';submit();assert.equal(saves,3);assert.equal(state.bills[2].amount,70);
run('openBill(-1)');fields.name.value='Fixed missing';fields.amount.value='';submit();assert.equal(saves,3);assert(d.open);assert.match(node('[data-bill-definition-status]').textContent,/valid due date and amount/);
run('openBill(-1)');fields.name.value='Klarna';choices.find(x=>x.dataset.billValue==='installment').onclick();assert.equal(node('[data-bill-shared-toggle]').hidden,true);fields.frequency.value='monthly';fields.start.value='2026-12-24';fields.amount.value='140.02';fields.planBalance.value='500';fields.planInterest.value='included';fields.planInterest.onchange();assert(fields.shared.disabled);assert(!fields.planBalance.disabled);assert(fields.planApr.disabled);submit();assert.equal(saves,4);assert.equal(state.bills[3].installment.balance,500);
assert.deepEqual(Array.from(run("billRows('2026-12-24','2027-05-01',[data.bills[3]])"),x=>x.amount),[140.02,140.02,140.02,79.94]);
run('openBill(3)');assert.equal(fields.planBalance.value,500);fields.planBalance.value='350';submit();assert.equal(saves,5);assert.equal(state.bills[3].installment.balance,350);
run('openBill(3)');fields.planInterest.value='apr';fields.planInterest.onchange();assert(!fields.planApr.disabled);fields.planApr.value='12';submit();assert.equal(saves,6);assert.equal(state.bills[3].installment.interestType,'apr');
run('openBill(3)');fields.amountType.value='fixed';fields.amountType.onchange();submit();assert.equal(saves,6);assert(d.open);assert.match(node('[data-bill-definition-status]').textContent,/cannot be converted/);
// Shared bill uses full amount and own share as independently saved values.
run('openBill(-1)');fields.name.value='Shared phone';choices.find(x=>x.dataset.billValue==='business').onclick();fields.shared.checked=true;fields.shared.onchange();
assert.equal(node('[data-full-amount]').hidden,false);assert.equal(fields.fullAmount.disabled,false);assert.equal(node('[data-own-label]').textContent,'My share / estimate');
fields.amount.value='153.86';fields.fullAmount.value='438.92';submit();assert.equal(saves,7);assert.equal(state.bills[4].amount,153.86);assert.equal(state.bills[4].fullAmount,438.92);assert.equal(state.bills[4].category,'business');
run('openBill(4)');assert.equal(fields.amount.value,153.86);assert.equal(fields.fullAmount.value,438.92);assert.equal(choices.find(x=>x.dataset.billValue==='business')['aria-pressed'],'true');
run('openBill(-1)');assert.equal(node('[data-full-amount]').hidden,true);assert.equal(node('[data-installment]').hidden,true);assert.equal(choices.find(x=>x.dataset.billValue==='fixed')['aria-pressed'],'true');
assert.match(html,/<div class="bill-editor-hero">[\s\S]*?name="amount"[\s\S]*?<div class="bill-editor-body">/);
assert.match(html,/<label>Due date<input name="start"/);assert.doesNotMatch(html,/name="includePlanner"/);
console.log('PASS definition editor: next unpaid due date, recurring amount propagation, untouched paid dates and amounts, blank variable estimate, explicit estimate, fixed amount required');

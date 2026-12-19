const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const code=fs.readFileSync('app1.js','utf8');
const state={cards:[],bills:[{id:'sample',name:'Rental',category:'business',amount:425,start:'2026-05-15',frequency:'weekly',paid:{'2026-05-15':true,'2026-05-22':true,'2026-05-29':true},actual:{'2026-05-15':375,'2026-05-22':390,'2026-05-29':390},cashPaidDates:{'2026-05-15':'2026-05-16','2026-05-22':'2026-05-22','2026-05-29':'2026-05-29'},cashPaidAmounts:{'2026-05-15':375,'2026-05-22':390,'2026-05-29':390}}]};
const b=state.bills[0],old=JSON.stringify(b.cashPaidDates),oldAmounts=JSON.stringify(b.cashPaidAmounts);
const elements=Object.fromEntries(['actual','paymentDate','actualPaymentDate','fullActual','futureAmount','futureDate'].map(k=>[k,{value:'',checked:false}]));
let changes=0,toastMsg='',opened=false,saveFails=false;const nodes={};
function get(n){return nodes[n]??={hidden:false,disabled:false,textContent:''}}
const f={elements,querySelector:get,reportValidity:()=>!!elements.actualPaymentDate.value};
const d={querySelector:q=>q==='form'?f:get(q),showModal(){opened=true},close(){opened=false}};
class FixtureDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-19T12:00:00']))}}
const ctx={data:state,document:{getElementById:id=>d},autoSaveDatabase(){if(saveFails)return false;changes++;return true},render(){},toast:m=>toastMsg=m,confirm:()=>true,console,Date:FixtureDate,structuredClone};
vm.createContext(ctx);
vm.runInContext(code.slice(code.indexOf('function billISO('),code.indexOf('function renderBills('))+'\n'+code.slice(code.indexOf('function editBillAmount(')),ctx);
const click=()=>get('[data-save-bill-occurrence]').onclick({preventDefault(){}});
vm.runInContext("editBillAmount(billRows('2026-06-05','2026-06-05')[0],true)",ctx);
assert(opened);assert.equal(elements.actualPaymentDate.value,'');click();assert(opened);assert.equal(changes,0);assert.match(get('[data-bill-save-status]').textContent,/required/);
elements.actualPaymentDate.value='2026-06-08';elements.futureDate.checked=true;click();
assert.equal(changes,1);assert.equal(opened,false);assert.equal(toastMsg,'Bill payment saved on this device');
assert.equal(b.cashPaidDates['2026-06-05'],'2026-06-08');assert.equal(b.cashPaidAmounts['2026-06-05'],425);assert.equal(b.paidDates['2026-06-05'],'2026-06-05');
for(const [k,v] of Object.entries(JSON.parse(old)))assert.equal(b.cashPaidDates[k],v);for(const [k,v] of Object.entries(JSON.parse(oldAmounts)))assert.equal(b.cashPaidAmounts[k],v);
assert.equal(vm.runInContext("billRows('2026-06-12','2026-06-12').length",ctx),1);
vm.runInContext("editBillAmount(billRows('2026-06-12','2026-06-12')[0],true)",ctx);
elements.paymentDate.value='2026-06-15';elements.actualPaymentDate.value='2026-06-15';elements.futureDate.checked=true;click();
assert.equal(changes,2);assert.equal(b.cashPaidDates['2026-06-12'],'2026-06-15');assert.equal(vm.runInContext("billRows('2026-06-22','2026-06-22').length",ctx),1);
vm.runInContext("billSetPaid(data.bills[0],'2026-06-05',false);editBillAmount(billRows('2026-06-05','2026-06-05')[0],true)",ctx);
assert.equal(elements.actualPaymentDate.value,'');click();assert.equal(changes,2);assert(opened);elements.actualPaymentDate.value='2026-06-09';click();assert.equal(b.cashPaidDates['2026-06-05'],'2026-06-09');assert.equal(changes,3);assert(!opened);
vm.runInContext("editBillAmount(billRows('2026-06-22','2026-06-22')[0],true)",ctx);elements.actualPaymentDate.value='2026-06-22';const prior=JSON.stringify(b);saveFails=true;click();assert(opened);assert.equal(JSON.stringify(b),prior);assert.match(get('[data-bill-save-status]').textContent,/No bill payment changes were saved/);assert.equal(changes,3);
console.log('PASS explicit click handler: missing date visible error, exact screenshot save, due and actual dates separate, future shift, earlier payments unchanged, undo and enter a new date');

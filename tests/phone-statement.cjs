const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app1.js','utf8'),bill=app.slice(app.indexOf('function billISO('),app.indexOf('function renderBills('));
class FixedDate extends Date{constructor(...a){super(...(a.length?a:['2026-12-30T12:00:00']))}}
const ctx={window:{PFM_TEST_MODE:true},structuredClone,Date:FixedDate,Intl,TextEncoder,console,uid:p=>p+'_test'};
vm.createContext(ctx);vm.runInContext(bill+'\n'+fs.readFileSync('phone.js','utf8')+'\n'+fs.readFileSync('phone-statement.js','utf8'),ctx);
const api=ctx.window.phoneLines,statement=ctx.window.phoneStatement;
const line=(id,label,owner)=>({id,label,userName:'User '+id,deviceName:'iPhone',assignments:[{date:'2026-01-01',personId:owner}]});
const state={cards:[],bills:[],phoneLines:{people:[{id:'a',name:'Alice'},{id:'b',name:'Bob'}],lines:[line('l1','404-555-0101','a'),line('l2','404-555-0102','a'),line('l3','404-555-0103','a')],settings:{carrier:'Verizon',selfName:'Me',dueDay:20}}};
const row=(l,personId,service,adjustment=0)=>({lineId:l,lineName:state.phoneLines.lines.find(x=>x.id===l).label,personId,ownerName:api.name(state,personId),service,device:0,insurance:0,taxes:0,adjustment});
const make=(m,baseRows,shared=[])=>{const total=api.total(baseRows)/100+shared.reduce((n,x)=>n+x.amount,0);const detail={description:'Verizon bill',statementTotal:total,previousBalance:0,baseRows,shared};const charges=api.billDetailCharges(detail).charges;state.bills.push({id:m,phoneMonths:{[m+'-20']:{month:m,total,charges,detail}}})};
make('2026-05',[row('l1','a',75),row('l2','a',45),row('l3','a',30)],[{title:'National Discount',amount:-15,lines:['r0','r1','r2'],customAmounts:{}}]);
make('2026-06',[row('l1','a',80),row('l2','a',40),row('l3','a',30)]);
make('2026-07',[row('l1','a',0,-30),row('l2','a',30),row('l3','a',30)]);
state.phoneLines.lines[2].assignments.push({date:'2026-08-01',personId:'b'});
make('2026-08',[row('l1','a',80),row('l2','a',40),row('l3','b',60)]);
state.phoneLines.paymentRecords=[{id:'p1',phonePersonId:'a',date:'2026-06-19',amount:200,phoneNote:'May payment'},{id:'p2',phonePersonId:'a',date:'2026-09-01',amount:250},{id:'p3',phonePersonId:'b',date:'2026-09-01',amount:500},{id:'p4',phonePersonId:'a',date:'2027-01-01',amount:999},{id:'p5',date:'2026-10-01',amount:100}];
const before=JSON.stringify(state),m=statement.buildModel(state,'a');
assert.equal(m.lines.length,3);assert.equal(m.netBalance,api.members(state,'2026-12-30').find(x=>x.id==='a').balance/100);
assert.equal(m.netBalance,-15);assert.equal(m.payments,450);assert.equal(m.alloc.length,11);assert.equal(m.receipts.length,2);
assert.equal(m.alloc[0].items[1].title,'National Discount');assert.equal(m.alloc[0].items[1].amount,-5);
assert.equal(m.alloc[0].applied[0].credit,true);assert.equal(m.alloc[0].applied[0].amount,30);
const partial=statement.buildModel(state,'a',['l1'],{ms:['2026-05']});assert.equal(partial.partial,true);assert.equal(partial.alloc.length,1);assert.equal(partial.alloc[0].billed,70);assert.equal(partial.netBalance,0);
assert.equal(statement.buildModel(state,'b').netBalance,-440);assert.equal(JSON.stringify(state),before);
console.log('PASS legacy statement respects historical payer, line filters, credit-first allocation, payment dates, account credits, and itemized adjustments; no data writes');
// Render original PDF generator with lightweight DOM stand-ins.
class Element{constructor(){this.children=[];this.style={};this.classList={add(){}};this.open=false}append(...els){this.children.push(...els)}setAttribute(){}addEventListener(){}showModal(){this.open=true}close(){this.open=false}remove(){}}
const root=new Element(),doc={documentElement:{dataset:{appAccess:'open'}},body:root,createElement(n){const x=new Element();if(n==='canvas')x.getContext=()=>({fillRect(){},drawImage(){},getImageData:()=>({data:new Uint8Array(96*96*4)})});return x},createElementNS(){return new Element()}};
Object.assign(ctx,{document:doc,data:state,MutationObserver:class{observe(){}disconnect(){}},Image:class{async decode(){}},File:class{constructor(parts,name){this.content=parts.join('');this.name=name}}});
(async()=>{for(const detail of [false,true]){const file=await statement.exportStatement('a',null,null,{detailed:detail});assert(file.content.startsWith('%PDF-1.4'));assert(file.content.includes('AVAILABLE CREDIT'));assert(file.content.includes('404-555-0101'));assert(file.content.includes(detail?'National Discount':'Billing history'));if(process.env.PHONE_PDF_SAMPLE)fs.writeFileSync(process.env.PHONE_PDF_SAMPLE+(detail?'-detail':'-summary')+'.pdf',file.content)}console.log('PASS restored summary and detailed PDF renderer')})().catch(e=>{console.error(e);process.exitCode=1});

assert.doesNotMatch(fs.readFileSync('phone.js','utf8'),/Export Statement|case 'statement':/);
assert.match(fs.readFileSync('app6.js','utf8'),/if\(type.value==='phone'\)\{invalidate\(\);window.phoneStatement.chooseStatement\(\);return\}/);
console.log('PASS phone statement entry point is exclusively in Statements');

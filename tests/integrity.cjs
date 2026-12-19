const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app1.js','utf8'),syn=fs.readFileSync('app3.js','utf8'),pay=fs.readFileSync('app2.js','utf8');
const bc=app.slice(app.indexOf('function billISO('),app.indexOf('function renderBills('));
const dataStore=new Map(),ctx={console,TextEncoder,structuredClone,window:{},navigator:{userAgent:''},localStorage:{getItem:k=>dataStore.get(k)??null,setItem:(k,v)=>dataStore.set(k,v)},uid:()=> 'generated',data:{cards:[]},setStatus(){},clearTimeout(){},setTimeout(){},alert(){},cardMinimum:()=>100,payoffCardOverrides:()=>({})};
vm.createContext(ctx);vm.runInContext(bc+'\n'+syn.slice(0,syn.indexOf('function toast('))+'\n'+syn.slice(syn.indexOf('function normalize()'),syn.indexOf('function changed()'))+'\n'+syn.slice(syn.indexOf('function cloudRef('),syn.indexOf('function applyRemote('))+'\n'+syn.slice(syn.indexOf('async function saveCloud()'),syn.indexOf('async function loadCloud('))+'\n'+pay.slice(pay.indexOf('function payoffDueDate('),pay.indexOf('function payoffMinimumAmountEdit(')),ctx);
let n=0;const test=(name,fn)=>{fn();console.log('PASS '+name);n++};
test('Normalization retains unknown fields and zero budget overrides',()=>{
 ctx.data={cards:[],customHistory:[{amount:55}],payoffAdjustments:{weekly:[{period:1,amount:0,scope:'once'}]}};vm.runInContext('normalize()',ctx);assert.equal(ctx.data.customHistory[0].amount,55);assert.equal(ctx.data.payoffAdjustments.weekly[0].amount,0)
});
test('Invalid paid bill blocks normalization, without silently dropping records',()=>{
 ctx.data={cards:[],bills:[{id:'a',name:'Paid',amount:425,start:'05/15/2026',frequency:'weekly',paid:{'2026-05-15':true}}]};const before=JSON.stringify(ctx.data);assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid bill/);assert.equal(JSON.stringify(ctx.data),before)
});
test('Lossy override normalization is rejected',()=>{
 ctx.data={cards:[],payoffAdjustments:{weekly:[{period:1,amount:-1,scope:'once'}]}};const before=JSON.stringify(ctx.data);assert.throws(()=>vm.runInContext('normalize()',ctx),/would remove/);assert.equal(JSON.stringify(ctx.data),before)
});
test('Local backup contains untouched prior payload; quota failure blocks replacement',()=>{
 ctx.data={cards:[],example:1};assert(vm.runInContext('saveLocal()',ctx));ctx.data.example=2;assert(vm.runInContext('saveLocal()',ctx));const raw=vm.runInContext('localStorage.getItem(BACKUP_KEY)',ctx);assert.equal(JSON.parse(JSON.parse(raw)[0].payload).example,1);
 const set=ctx.localStorage.setItem;ctx.localStorage.setItem=(k,v)=>{if(k.endsWith('-backups'))throw Error('Quota exceeded');set(k,v)};ctx.data.example=3;assert.equal(vm.runInContext('saveLocal()',ctx),false);assert.equal(JSON.parse(vm.runInContext('localStorage.getItem(LOCAL_KEY)',ctx)).example,2);ctx.localStorage.setItem=set
});
test('Overdue confirmed credit card minimum stays visible and late payment is not counted twice',()=>{
 ctx.data={minimumAmountOverrides:{'card|2026-12-16':141,'card|2027-01-16':100}};const r=vm.runInContext("payoffCurrentCycle({id:'card',dueDay:16,transactions:[]},new Date('2026-12-19T12:00:00'))",ctx);assert.equal(r.remaining,141);assert(r.overdue);
 const paid=vm.runInContext("payoffCurrentCycle({id:'card',dueDay:16,transactions:[{type:'payment',date:'2026-12-18',amount:150}]},new Date('2026-12-19T12:00:00'))",ctx);assert.equal(paid.remaining,91);assert.equal(paid.paid,9);
});
(async()=>{
 // Mock transactional writes; never connect to Firebase.
 let current={revision:2,payload:JSON.stringify({cards:[{name:'NEW REMOTE'}]}),updatedAt:0},backups=[],writes=0;
 ctx.fake={doc:(_, ...path)=>path.join('/'),serverTimestamp:()=>1,runTransaction:async(_,handler)=>{const staged=[];const v=await handler({get:async()=>({exists:()=>true,data:()=>current}),set:(ref,value)=>staged.push([ref,value])});for(const [ref,value] of staged){if(ref.endsWith('/state')){current=value;writes++}else backups.push(value)}return v}};
 vm.runInContext("user={uid:'u'};fb=fake;cloudReady=true;localUid='u';localRevision=0;savedRevision=0;remoteRevision=1;data={cards:[{name:'OLD'}]};",ctx);
 const queued=vm.runInContext('saveCloud()',ctx);
 ctx.fresh=JSON.parse(current.payload);vm.runInContext('remoteRevision=2;data=fresh',ctx);
 assert(await queued);assert.equal(writes,0);assert.equal(JSON.parse(current.payload).cards[0].name,'NEW REMOTE');console.log('PASS clean queued sync cannot overwrite newer remote snapshot');n++;
 vm.runInContext("localRevision=1;data={cards:[{name:'EDIT'}]}",ctx);assert(await vm.runInContext('saveCloud()',ctx));assert.equal(backups.length,1);assert.equal(JSON.parse(backups[0].payload).cards[0].name,'NEW REMOTE');assert.equal(JSON.parse(current.payload).cards[0].name,'EDIT');console.log('PASS prior cloud revision archived atomically before write (mock)');n++;
 current={revision:4,payload:JSON.stringify({cards:[{name:'OTHER DEVICE'}]}),updatedAt:2};
 vm.runInContext("localRevision=2;data={cards:[{name:'STALE'}]}",ctx);assert.equal(await vm.runInContext('saveCloud()',ctx),false);assert.equal(JSON.parse(current.payload).cards[0].name,'OTHER DEVICE');console.log('PASS conflicting dirty writer cannot overwrite newer revision');n++;
 console.log(n+' integrity regression tests passed.')
})().catch(e=>{console.error(e);process.exitCode=1});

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
test('Only current local data is saved; quota failure leaves last successful data',()=>{
 ctx.data={cards:[],example:1};assert(vm.runInContext('saveLocal()',ctx));ctx.data.example=2;assert(vm.runInContext('saveLocal()',ctx));assert.equal([...dataStore.keys()].filter(k=>k.includes('backup')).length,0);
 const set=ctx.localStorage.setItem;ctx.localStorage.setItem=(k,v)=>{if(k===vm.runInContext('LOCAL_KEY',ctx))throw Error('Quota exceeded');set(k,v)};ctx.data.example=3;assert.equal(vm.runInContext('saveLocal()',ctx),false);assert.equal(JSON.parse(vm.runInContext('localStorage.getItem(LOCAL_KEY)',ctx)).example,2);ctx.localStorage.setItem=set
});
test('Undo removes payment and re-mark requires a new date without recovery history',()=>{
 const b={name:'Rental',amount:425,start:'2026-05-15',frequency:'weekly',paid:{}};ctx.b=b;
 vm.runInContext("billSetPaid(b,'2026-05-15',true,'2026-05-16');billSetPaid(b,'2026-05-15',false)",ctx);
 assert(!b.cashPaidDates['2026-05-15']);assert(!b.cashPaidAmounts['2026-05-15']);assert(!b.cashPaidSources['2026-05-15']);assert(!b.unpaidHistory);
 assert.throws(()=>vm.runInContext("billSetPaid(b,'2026-05-15',true,'')",ctx),/valid actual payment date/);
 vm.runInContext("billSetPaid(b,'2026-05-15',true,'2026-05-17')",ctx);assert.equal(b.cashPaidDates['2026-05-15'],'2026-05-17');assert(!b.unpaidHistory);
});
test('Rental delay moves this and following due dates without touching earlier paid records',()=>{
 const b={id:'r',name:'Rental',amount:425,start:'2026-05-15',frequency:'weekly',paid:{'2026-05-15':true,'2026-05-22':true,'2026-05-29':true},cashPaidDates:{'2026-05-15':'2026-05-16','2026-05-22':'2026-05-22','2026-05-29':'2026-05-29'},cashPaidAmounts:{'2026-05-15':375,'2026-05-22':390,'2026-05-29':390},actual:{'2026-05-15':375,'2026-05-22':390,'2026-05-29':390}};ctx.data={cards:[],bills:[b]};ctx.b=b;
 const prior=JSON.stringify(b.cashPaidDates),amounts=JSON.stringify(b.cashPaidAmounts);
 vm.runInContext("saveBillOccurrence(b,'2026-06-05',{amount:425,full:425,paymentDate:'2026-06-08',futureDate:true})",ctx);
 assert.equal(JSON.stringify(b.cashPaidDates),prior);assert.equal(JSON.stringify(b.cashPaidAmounts),amounts);assert.equal(b.start,'2026-05-15');
 assert.deepEqual(Array.from(vm.runInContext("billRows('2026-06-01','2026-06-30')",ctx),r=>r.date),['2026-06-08','2026-06-15','2026-06-22','2026-06-29']);
 assert.throws(()=>vm.runInContext("billValidateDefinitionEdit(b,{...b,start:'2026-06-08'})",ctx),/protected/);
});
test('Overdue confirmed credit card minimum stays visible and late payment is not counted twice',()=>{
 ctx.data={minimumAmountOverrides:{'card|2026-12-16':141,'card|2027-01-16':100}};const r=vm.runInContext("payoffCurrentCycle({id:'card',dueDay:16,transactions:[]},new Date('2026-12-19T12:00:00'))",ctx);assert.equal(r.remaining,141);assert(r.overdue);
 const paid=vm.runInContext("payoffCurrentCycle({id:'card',dueDay:16,transactions:[{type:'payment',date:'2026-12-18',amount:150}]},new Date('2026-12-19T12:00:00'))",ctx);assert.equal(paid.remaining,91);assert.equal(paid.paid,9);
});
test('Installment metadata and an explicit zero daily income limit survive normalization',()=>{
 const b={id:'p',name:'Payment plan',amount:100,start:'2026-12-20',frequency:'monthly',amountType:'installment',paid:{},installment:{balance:250,asOf:'2026-12-20',paidAtAnchor:0,interestType:'included',apr:0}};
 ctx.data={cards:[],bills:[b],maximumDailyIncome:0};vm.runInContext('normalize()',ctx);assert.equal(ctx.data.maximumDailyIncome,0);assert.equal(JSON.stringify(ctx.data.bills[0].installment),JSON.stringify(b.installment));
 ctx.data.bills[0].installment.balance=-1;const before=JSON.stringify(ctx.data);assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid payment plan/);assert.equal(JSON.stringify(ctx.data),before);
});

test('Saved ride payment methods and old ride totals are preserved on normalization',()=>{
 const ride={id:'R-TEST',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',paidOn:null,miles:12,minutes:25,quote:{base:5,distance:30,duration:12.5,extra:3,minimumAdjustment:0,total:50.5}};
 const card={...ride,id:'R-CARD',quote:{...ride.quote,method:'credit',customMethod:'',processingRate:3.5,processingFee:1.77,cashRounding:0,total:52.27}};
 const cash={...ride,id:'R-CASH',quote:{...ride.quote,method:'cash',customMethod:'',processingRate:0,processingFee:0,cashRounding:.5,total:51}};
 const custom={...ride,id:'R-CUSTOM',quote:{...ride.quote,method:'custom',customMethod:'Zelle',processingRate:0,processingFee:0,cashRounding:0}};
 ctx.data={cards:[],privateRides:[ride,card,cash,custom],rideRates:{base:5,mile:2.5,minute:.5,minimum:20,business:'Example',cardFeeRate:3.5}};
 const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);
 assert.equal(JSON.stringify(ctx.data.privateRides),before);assert.equal(ctx.data.rideRates.cardFeeRate,3.5);
 card.quote.total=52.28;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride total/);
 card.quote.total=52.27;card.quote.processingFee=1.78;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride payment adjustment/);
});

test('Custom fee snapshots validate and older custom payment records are unchanged',()=>{
 const ride={id:'R-CUSTOM',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',paidOn:null,miles:12,minutes:25,quote:{base:5,distance:30,duration:12.5,extra:3,minimumAdjustment:0,method:'custom',customMethod:'Zelle',processingRate:0,processingFee:0,cashRounding:0,customFeeType:'percent',customFeeValue:4,customFee:2.02,total:52.52}};
 ctx.data={cards:[],privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ride.quote.customFee=2.03;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid custom payment fee/);
 ride.quote.customFee=2;ride.quote.customFeeType='fixed';ride.quote.customFeeValue=2;ride.quote.total=52.5;vm.runInContext('normalize()',ctx);
});
test('Card payment verification remains private ride metadata and rejects unexpected sensitive fields',()=>{
 const ride={id:'R-CARD',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',paidOn:'2026-12-22',miles:12,minutes:25,quote:{base:5,distance:30,duration:12.5,extra:3,minimumAdjustment:0,method:'credit',customMethod:'',processingRate:3.5,processingFee:1.77,cashRounding:0,total:52.27},cardPayment:{name:'Alex Example',last4:'0123',idCheck:'matched'}};
 ctx.data={cards:[],privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ride.cardPayment.last4='1234567812345678';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride card payment details/);
 ride.cardPayment.last4='0123';ride.cardPayment.cvv='123';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride card payment details/);
 delete ride.cardPayment.cvv;ride.paidOn=null;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride card payment details/);
 ride.paidOn='2026-12-22';delete ride.cardPayment;vm.runInContext('normalize()',ctx);
});
test('Ride authorization and completion snapshots are preserved and manual entry is rejected',()=>{
 const ride={id:'R-CARD',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',paidOn:'2026-12-22',miles:12,minutes:25,quote:{base:5,distance:30,duration:12.5,extra:3,minimumAdjustment:0,method:'credit',customMethod:'',processingRate:3.5,processingFee:1.77,cashRounding:0,total:52.27},cardPayment:{name:'Alex Example',last4:'0123',idCheck:'matched',entryMethod:'tap'},completedAt:'2026-12-22T18:30:00.000Z',authorizations:[{signer:'Alex Example',signature:'0640640c80c8',signedAt:'2026-12-22T18:00:00.000Z',amount:52.27,method:'credit',methodLabel:'Credit card',text:'I confirm that I requested this transportation service, agree to the fare and payment method shown, and authorize the stated payment.'}]};
 ctx.data={cards:[],privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ride.cardPayment.entryMethod='manual';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride card payment details/);
 ride.cardPayment.entryMethod='chip';ride.authorizations[0].signature='064064';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride signature/);
 ride.authorizations[0].signature='0640640c80c8';ride.completedAt='invalid';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride completion/);
});
test('Mileage rates and saved pricing snapshots survive normalization; rising rates and invalid boundaries are rejected',()=>{
 const r={base:5,mile:3,minute:.5,minimum:20,business:'Example',mileageBrackets:{firstLimit:10,secondLimit:30,secondRate:2,thirdRate:1.5}};
 const ride={id:'R-NEW',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',miles:40,minutes:0,pricingRates:{base:5,mile:3,minute:.5,minimum:20,mileageBrackets:{...r.mileageBrackets}},quote:{base:5,distance:85,duration:0,extra:0,minimumAdjustment:0,total:90}};
 ctx.data={cards:[],rideRates:r,privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.rideRates.mileageBrackets.secondRate=4;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid private ride mileage brackets/);
 ctx.data.rideRates.mileageBrackets.secondRate=2;ctx.data.privateRides[0].pricingRates.mileageBrackets.secondLimit=10;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid saved ride pricing rates/);
});
test('New fare methods and discounts validate without modifying saved quotes',()=>{
 const base={id:'R-NEW',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',miles:0,minutes:0};
 const q={base:100,distance:0,duration:0,extra:5,minimumAdjustment:0,fareType:'rideshare',appFare:100,discountPercent:15,discountAmount:15,total:90};
 const r={...base,quote:q},h={...base,id:'R-H',minutes:90,quote:{base:0,distance:0,duration:90,extra:0,minimumAdjustment:0,hourlyRate:60,fareType:'hourly',discountPercent:10,discountAmount:9,total:81}};
 ctx.data={cards:[],privateRides:[r,h]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.privateRides[0].quote.discountAmount=14;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride discount/);
 ctx.data.privateRides[0].quote.discountAmount=15;ctx.data.privateRides[1].quote.duration=89;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid hourly fare/);
});
test('Signed surge and discounts validate alongside old discount records',()=>{
 const base={id:'R-SURGE',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',miles:0,minutes:0};
 const q={base:100,distance:0,duration:0,extra:5,minimumAdjustment:0,fareType:'rideshare',appFare:100,adjustmentPercent:20,adjustmentAmount:20,total:125};
 const d={...base,id:'R-DISC',quote:{...q,adjustmentPercent:-20,adjustmentAmount:-20,total:85}};
 ctx.data={cards:[],privateRides:[{...base,quote:q},d]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.privateRides[0].quote.adjustmentAmount=19;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride surge/);
 ctx.data.privateRides[0].quote.adjustmentAmount=20;ctx.data.privateRides[1].quote.adjustmentPercent=-101;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride surge/);
});
test('Unlimited mileage tiers and legacy finite pricing snapshots survive normalization',()=>{
 const rates={base:5,mile:3,minute:0,minimum:20,business:'Example',mileageBrackets:{firstLimit:null,secondLimit:null,secondRate:4,thirdRate:5}};
 const ride={id:'R-TIER',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-22',miles:40,minutes:0,pricingRates:{base:5,mile:3,minute:0,minimum:20,mileageBrackets:{firstLimit:50,secondLimit:150,secondRate:2,thirdRate:1.5}},quote:{base:5,distance:120,duration:0,extra:0,minimumAdjustment:0,total:125}};
 ctx.data={cards:[],rideRates:rates,privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.rideRates.mileageBrackets={firstLimit:0,secondLimit:null,secondRate:2,thirdRate:5};vm.runInContext('normalize()',ctx);
 ctx.data.rideRates.mileageBrackets={firstLimit:40,secondLimit:100,secondRate:2,thirdRate:1.5};vm.runInContext('normalize()',ctx);
 ctx.data.rideRates.mileageBrackets.firstLimit=null;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid private ride mileage brackets/);
});
test('Travel-time snapshots and exact elapsed adjustments validate and preserve existing rides',()=>{
 const rates={base:0,mile:2,minute:0,minimum:0,business:'Example',travelTime:{enabled:true,includedMinutesPerMile:1.3,ratePerMinute:.7}};
 const ride={id:'R-TIME',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-23',miles:20,minutes:0,pricingRates:{...rates},tripTiming:{startedAt:'2026-12-23T13:00:00.000Z',endedAt:'2026-12-23T13:40:00.000Z'},quote:{base:0,distance:40,duration:0,extra:0,minimumAdjustment:0,fareType:'mileage',adjustmentPercent:0,adjustmentAmount:0,travelTimeAdjustment:9.8,total:49.8}};
 ctx.data={cards:[],rideRates:rates,privateRides:[ride]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.privateRides[0].quote.travelTimeAdjustment=9;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride travel time adjustment/);
 ctx.data.privateRides[0].quote.travelTimeAdjustment=9.8;ctx.data.privateRides[0].tripTiming.endedAt='2026-12-23T12:00:00.000Z';assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride travel time adjustment/);
 delete ctx.data.privateRides[0].tripTiming.endedAt;delete ctx.data.privateRides[0].quote.travelTimeAdjustment;ctx.data.privateRides[0].quote.total=40;vm.runInContext('normalize()',ctx);
});
test('New adjustment rule validates surges and final discounts without rewriting existing records',()=>{
 const rates={base:5,mile:2,minute:0,minimum:20,travelTime:{enabled:true,includedMinutesPerMile:1.3,ratePerMinute:.7}};
 const base={id:'R-FINAL-DISCOUNT',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-23',miles:20,minutes:0,pricingRates:rates,tripTiming:{startedAt:'2026-12-23T13:00:00.000Z',endedAt:'2026-12-23T13:40:00.000Z'}};
 const q={base:5,distance:40,duration:0,extra:5,minimumAdjustment:0,fareType:'mileage',adjustmentRule:'distance-surge-final-discount',adjustmentPercent:-10,adjustmentAmount:-5.98,travelTimeAdjustment:9.8,total:53.82};
 const old={...q,adjustmentPercent:-10,adjustmentAmount:-4.5,total:55.3};delete old.adjustmentRule;
 const surge={...q,adjustmentPercent:20,adjustmentAmount:8,total:67.8};
 ctx.data={cards:[],privateRides:[{...base,quote:q},{...base,id:'R-OLD',quote:old},{...base,id:'R-SURGE',quote:surge}]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.privateRides[0].quote.adjustmentAmount=-4.5;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride surge/);
 ctx.data.privateRides[0].quote.adjustmentAmount=-5.98;ctx.data.privateRides[2].quote.adjustmentAmount=9;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride surge/);
});
test('Rideshare discount-only rule preserves legacy surges but rejects new rideshare surges',()=>{
 const base={id:'R-APP',pickup:'A',dropoff:'B',customer:'',business:'',email:'',phone:'',date:'2026-12-23',miles:0,minutes:0};
 const q={base:100,distance:0,duration:0,extra:10,minimumAdjustment:0,fareType:'rideshare',appFare:100,adjustmentRule:'mileage-hourly-surge-final-discount',adjustmentPercent:-10,adjustmentAmount:-11,total:99};
 const old={...q,adjustmentRule:'distance-surge-final-discount',adjustmentPercent:20,adjustmentAmount:20,total:130};
 ctx.data={cards:[],privateRides:[{...base,quote:q},{...base,id:'R-OLD-APP',quote:old}]};const before=JSON.stringify(ctx.data.privateRides);vm.runInContext('normalize()',ctx);assert.equal(JSON.stringify(ctx.data.privateRides),before);
 ctx.data.privateRides[1].quote.adjustmentRule=q.adjustmentRule;assert.throws(()=>vm.runInContext('normalize()',ctx),/Invalid ride surge/);
});
(async()=>{
 // Mock transactional writes; never connect to Firebase.
 let current={revision:2,payload:JSON.stringify({cards:[{name:'NEW REMOTE'}]}),updatedAt:0},backups=[],writes=0;
 ctx.fake={doc:(_, ...path)=>path.join('/'),serverTimestamp:()=>1,runTransaction:async(_,handler)=>{const staged=[];const v=await handler({get:async()=>({exists:()=>true,data:()=>current}),set:(ref,value)=>staged.push([ref,value])});for(const [ref,value] of staged){if(ref.endsWith('/state')){current=value;writes++}else backups.push(value)}return v}};
 vm.runInContext("user={uid:'u'};fb=fake;cloudReady=true;localUid='u';localRevision=0;savedRevision=0;remoteRevision=1;data={cards:[{name:'OLD'}]};",ctx);
 const queued=vm.runInContext('saveCloud()',ctx);
 ctx.fresh=JSON.parse(current.payload);vm.runInContext('remoteRevision=2;data=fresh',ctx);
 assert(await queued);assert.equal(writes,0);assert.equal(JSON.parse(current.payload).cards[0].name,'NEW REMOTE');console.log('PASS clean queued sync cannot overwrite newer remote snapshot');n++;
 vm.runInContext("localRevision=1;data={cards:[{name:'EDIT'}]}",ctx);assert(await vm.runInContext('saveCloud()',ctx));assert.equal(backups.length,0);assert.equal(JSON.parse(current.payload).cards[0].name,'EDIT');console.log('PASS cloud write saves current records only (mock)');n++;
 current={revision:4,payload:JSON.stringify({cards:[{name:'OTHER DEVICE'}]}),updatedAt:2};
 vm.runInContext("localRevision=2;data={cards:[{name:'STALE'}]}",ctx);assert.equal(await vm.runInContext('saveCloud()',ctx),false);assert.equal(JSON.parse(current.payload).cards[0].name,'OTHER DEVICE');console.log('PASS conflicting dirty writer cannot overwrite newer revision');n++;
 console.log(n+' integrity regression tests passed.')
})().catch(e=>{console.error(e);process.exitCode=1});

// Native date field regression audit; also renders in Chrome when available.
require("./date-layout.cjs");

require("./header-account.cjs");

require("./settings-layout.cjs");

require("./account-profile.cjs");

require("./bill-history.cjs");
require("./grocery.cjs");
require("./grocery-updates.cjs");

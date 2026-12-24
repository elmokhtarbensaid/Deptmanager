const W=612,H=792,M=36,END=746,ink='#202b35',muted='#52616b',teal='#285d66',edge='#d7e0e3',pale='#eef4f5';
const winAnsi={8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
function printable(s){return Array.from(String(s??'').replace(/\r/g,'').replace(/\t/g,' '),c=>{const n=c.codePointAt(0);if(n===10||(n>=32&&n<=126)||(n>=160&&n<=255)||winAnsi[n])return c;return c.normalize('NFKD').replace(/[^\x20-\x7e]/g,'')||'?'}).join('')}
const fontWidths=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,278,556,278,278,278,278,278,278,278,278,278,278,278,556,278,556,556,278,278,278,278,278,278,278,278,278,278,278,278,556,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,278,611,278,278,278,278,278,278,278,278,278,278,278,611,278,611,611,278,278,278,278,278,278,278,278,278,278,278,278,611,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
function textWidth(s,size,bold=false){let w=0;for(const c of printable(s)){const cp=c.codePointAt(0),code=winAnsi[cp]||cp;w+=fontWidths[bold?1:0][code-32]||556}return w*size/1000}
const color=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
const n=v=>Number(v.toFixed(2));
function pdfString(s){return '('+Array.from(printable(s),c=>{const x=c.codePointAt(0),v=winAnsi[x]||x;if(v===40||v===41||v===92)return '\\'+String.fromCharCode(v);if(v<32||v>126)return '\\'+v.toString(8).padStart(3,'0');return c}).join('')+')'}
function buildPdf(pages,logo=null){
 const objects=[null,'','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 let logoId=0;if(logo?.hex){logoId=objects.length;const stream=logo.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+logo.width+' /Height '+logo.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 const kids=[];
 for(const page of pages){
  let stream='';
  for(const op of page){
   if(op.type==='rect')stream+=color(op.fill)+' rg '+n(op.x)+' '+n(H-op.top-op.h)+' '+n(op.w)+' '+n(op.h)+' re f\n';
   else if(op.type==='line')stream+=color(op.color)+' RG 0.5 w '+n(op.x)+' '+n(H-op.top)+' m '+n(op.x2)+' '+n(H-op.top)+' l S\n';
   else if(op.type==='path'&&op.points.length>1)stream+=color(op.color)+' RG 1.4 w 1 J 1 j '+op.points.map(([x,y],i)=>n(x)+' '+n(H-y)+(i?' l ':' m ')).join('')+'S\n';
   else if(op.type==='logo'&&logoId)stream+='q '+op.w+' 0 0 '+op.h+' '+op.x+' '+(H-op.top-op.h)+' cm /Logo Do Q\n';
   else if(op.type==='text'){const x=op.align==='right'?op.x-textWidth(op.s,op.size,op.bold):op.x;stream+='BT /'+(op.bold?'F2':'F1')+' '+op.size+' Tf '+color(op.color)+' rg 1 0 0 1 '+n(x)+' '+n(H-op.top-op.size*0.84)+' Tm '+pdfString(op.s)+' Tj ET\n'}
  }
  const content=objects.length;objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const id=objects.length;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+(logoId?' /XObject << /Logo '+logoId+' 0 R >>':'')+' >> /Contents '+content+' 0 R >>');
 }
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}

// Private ride estimates are separate from payment records; saved fares are immutable snapshots.
(()=>{
 const rateKeys=['base','mile','minute','minimum'];
 const amount=x=>Math.round((x+Number.EPSILON)*100)/100;
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 function mileageRate(r,miles){
  if(!r||!valid(r.mile)||!valid(miles))return null;
  if(r.mileageBrackets==null)return r.mile;
  const {firstLimit:a,secondLimit:b,secondRate:y,thirdRate:z}=r.mileageBrackets;
  // Null limits represent the last active tier (unlimited). Legacy finite limits
  // remain valid for historical quote snapshots even if above today's UI caps.
  if(![y,z].every(valid))return null;
  if(a===null)return b===null?r.mile:null;
  if(!valid(a)||a>=10000||y>r.mile)return null;
  if(b===null)return miles<=a?r.mile:y;
  if(!valid(b)||b<=a||b>10000||z>y)return null;
  return miles<=a?r.mile:miles<=b?y:z;
 }
 function distanceCharge(r,miles,rate){
  const b=r.mileageBrackets;
  if(!b?.progressive||b.firstLimit===null)return amount(miles*rate);
  const first=Math.min(miles,b.firstLimit),end=Math.min(miles,b.secondLimit??miles);
  return amount(first*r.mile+(end-first)*b.secondRate+(miles-end)*b.thirdRate+1e-9);
 }
 function calculate(r,miles,minutes,extras=0){
  if(!r||!rateKeys.every(k=>valid(r[k]))||![miles,minutes,extras].every(valid))return null;
  const rate=mileageRate(r,miles);if(rate===null)return null;
  const base=amount(r.base),distance=distanceCharge(r,miles,rate),duration=amount(minutes*r.minute),extra=amount(extras);
  const subtotal=amount(base+distance+duration),minimumAdjustment=amount(Math.max(0,r.minimum-subtotal));
  const total=amount(subtotal+minimumAdjustment+extra);
  return Number.isFinite(total)?{base,distance,duration,extra,minimumAdjustment,total}:null;
 }
 const fareTypes={mileage:'Mileage',hourly:'Hourly',rideshare:'Rideshare app fare'};
 // undefined = invalid entry; null = unlimited (JSON safe).
 function parseMileageLimit(value,cap){
  const text=String(value??'Unlimited').trim();
  if(/^unlimited$/i.test(text))return null;
  if(!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text))return undefined;
  const n=Number(text);return Number.isFinite(n)?(n>cap?null:n):undefined;
 }
 function followingMileageLimit(first,second){
  return first!==null&&second!==null&&second<=first?Math.floor(first)+1:second;
 }
 // Legacy discounts are positive reductions; new adjustments carry their actual sign.
 const adjustmentPercent=q=>q.adjustmentPercent??-(q.discountPercent||0);
 const adjustmentAmount=q=>q.adjustmentAmount??-(q.discountAmount||0);
 const validAdjustment=n=>typeof n==='number'&&Number.isFinite(n)&&n>=-100&&Number.isSafeInteger(Math.round(n*100));
 const signedCents=(gross,percent)=>Math.sign(percent)*Math.round(gross*Math.abs(Math.round(percent*100))/10000);
 const PREVIOUS_ADJUSTMENT_RULE='distance-surge-final-discount',ADJUSTMENT_RULE='mileage-hourly-surge-final-discount';
 const fareSubtotalCents=q=>['base','distance','duration','extra','minimumAdjustment'].reduce((sum,k)=>sum+Math.round(q[k]*100),0)+Math.round((q.travelTimeAdjustment??0)*100);
 function adjustFare(q,percentValue){
  const percent=q.fareType==='rideshare'&&percentValue>0?0:Math.sign(percentValue)*amount(Math.abs(percentValue));
  const subtotal=fareSubtotalCents(q);
  // Surge affects mileage distance or booked hourly time, never the rideshare fare,
  // extras or travel time. Discounts include every charge before payment fees.
  const surgeBase=Math.round((q.fareType==='mileage'?q.distance:q.fareType==='hourly'?q.duration:0)*100);
  const adjustment=signedCents(percent<0?subtotal:surgeBase,percent),totalCents=subtotal+adjustment;
  if(!Number.isSafeInteger(totalCents)||totalCents<0)return null;
  const result={...q,adjustmentRule:ADJUSTMENT_RULE,adjustmentPercent:percent||0,adjustmentAmount:adjustment/100||0,total:totalCents/100};
  delete result.discountPercent;delete result.discountAmount;
  return result;
 }
 function calculateFare(r,type,miles,minutes,extras=0,appFare=0,percentValue=0){
  if(!r||!Object.hasOwn(fareTypes,type)||![miles,minutes,extras].every(valid)||!validAdjustment(percentValue))return null;
  let q;
  if(type==='mileage'){
   if(miles<=0)return null;
   q=calculate({...r,minute:0},miles,0,extras);if(!q)return null;
  }else{
   const blank={base:0,distance:0,duration:0,extra:amount(extras),minimumAdjustment:0};
   if(type==='hourly'){
    if(!valid(r.hourlyRate)||r.hourlyRate<=0||minutes<=0)return null;
    const duration=Math.round(Math.round(minutes*100)*Math.round(r.hourlyRate*100)/6000)/100;
    q={...blank,duration,hourlyRate:r.hourlyRate};
   }else{
    if(!valid(appFare)||appFare<=0)return null;
    q={...blank,base:amount(appFare),appFare:amount(appFare)};
   }
  }
  return adjustFare({...q,fareType:type},percentValue);
 }
 function chargeItems(r){
  return r.extraCharges??(r.quote.extra?[{description:'Previous extra charge',amount:r.quote.extra}]:[]);
 }
 function replaceCharges(r,items){
  if(!editableRide(r)||!r.tripTiming?.startedAt||!Array.isArray(items))return null;
  let cents=0;
  for(const item of items){
   if(typeof item?.description!=='string'||!item.description.trim()||item.description.length>100||!valid(item.amount)||item.amount<=0||amount(item.amount)!==item.amount)return null;
   cents+=Math.round(item.amount*100);
  }
  if(cents>10000000)return null;
  const base=adjustFare({...r.quote,extra:cents/100},adjustmentPercent(r.quote));
  const quote=repriceTimedQuote(base,r.pricingRates,r.miles,r.tripTiming,r.quote);
  return validPayable(quote)?{...r,quote,extraCharges:items.map(x=>({description:x.description.trim(),amount:x.amount}))}:null;
 }
 function fareChargeRows(q,items){
  const rows=q.fareType==='hourly'?[['Hourly rate',money(q.hourlyRate)+'/hr'],['Hourly charge',money(q.duration)]]:q.fareType==='rideshare'?[['Rideshare app fare',money(q.appFare)]]:[['Base fare',money(q.base)],['Distance charge',money(q.distance)],...(q.fareType==='mileage'?[]:[['Time charge',money(q.duration)]])];
  const minimum=q.minimumAdjustment?[['Minimum fare adjustment',money(q.minimumAdjustment)]]:[],extra=items?.length?items.map(x=>['Extra · '+x.description,money(x.amount)]):q.extra?[['Extra charges',money(q.extra)]]:[],travel=q.travelTimeAdjustment>0?[['Travel Time Adjustment',money(q.travelTimeAdjustment)]]:[];
  const percent=adjustmentPercent(q),adjustment=percent?[[ (percent<0?'Discount':'Surge')+' ('+Math.abs(percent)+'%)',(percent<0?'-':'+')+money(Math.abs(adjustmentAmount(q)))]]:[];
  // Keep the old receipt order for historical quotes; the new order reflects
  // the new calculation (discount after extras and additional time).
  if(![ADJUSTMENT_RULE,PREVIOUS_ADJUSTMENT_RULE].includes(q.adjustmentRule))return [...rows,...minimum,...adjustment,...travel,...extra];
  return [...rows,...minimum,...(percent>0?adjustment:[]),...extra,...travel,...(percent<0?adjustment:[])];
 }
 const DEFAULT_TRAVEL_TIME={enabled:true,includedMinutesPerMile:1.3,ratePerMinute:.70};
 const validTravelTime=t=>!!t&&typeof t.enabled==='boolean'&&valid(t.includedMinutesPerMile)&&t.includedMinutesPerMile<=1000&&valid(t.ratePerMinute)&&t.ratePerMinute<=1000;
 const validTripTimestamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t));
 function travelTimeDetails(rates,miles,timing){
  const t=rates?.travelTime;
  if(!validTravelTime(t)||!t.enabled||!valid(miles)||!validTripTimestamp(timing?.startedAt)||!validTripTimestamp(timing?.endedAt))return null;
  const elapsed=(Date.parse(timing.endedAt)-Date.parse(timing.startedAt))/60000;
  if(elapsed<0||elapsed>100000)return null;
  const included=miles*t.includedMinutesPerMile,excess=Math.max(0,elapsed-included);
  return {elapsed,included,excess,charge:Math.round(excess*t.ratePerMinute*100+1e-8)/100};
 }
 const minutesText=n=>Number(n.toFixed(2))+' min';
 // Saved ISO timestamps represent actual instants. Show the receipt device's
 // local date, time, and timezone (including cross-midnight trips).
 const receiptTripTime=iso=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(iso));
 const tripTimeRows=r=>{
  const timing=r.tripTiming,rows=[];
  if(validTripTimestamp(timing?.startedAt))rows.push(['Trip start',receiptTripTime(timing.startedAt)]);
  if(validTripTimestamp(timing?.endedAt))rows.push(['Trip end',receiptTripTime(timing.endedAt)]);
  if(r.quote.fareType==='hourly'){
   if(timing?.endedAt&&valid(r.hourlyEstimate?.minutes)&&valid(r.hourlyEstimate?.total))rows.push(['Original estimate',minutesText(r.hourlyEstimate.minutes)+' / '+money(r.hourlyEstimate.total)]);
   return rows;
  }
  if(fixedTrip(r)){
   if(timing?.endedAt)rows.push(['Trip duration',minutesText((Date.parse(timing.endedAt)-Date.parse(timing.startedAt))/60000)]);
   return rows;
  }
  const d=travelTimeDetails(r.pricingRates,r.miles,timing);
  if(d)rows.push(['Actual travel time',minutesText(d.elapsed)],['Included travel time',minutesText(d.included)],['Additional travel time',minutesText(d.excess)]);
  return rows;
 };
 const DEFAULT_CARD_RATE=3.5;
 const methodNames={cash:'Cash',credit:'Credit card',custom:'Other'};
 const methodName=q=>q?.method==='custom'?(q.splitCash?'Cash + ':'')+q.customMethod:q?.methodLabel||methodNames[q?.method]||'Not specified';
 function applyPayment(q,method,customMethod='',cardRate=DEFAULT_CARD_RATE,customFeeType='fixed',customFeeValue=0,methodLabel='',splitCash=0){
  if(!q||!Object.hasOwn(methodNames,method)||!['base','distance','duration','extra','minimumAdjustment'].every(k=>valid(q[k])))return null;
  customMethod=String(customMethod).trim();
  if(method==='custom'&&(!customMethod||customMethod.length>60))return null;
  if(method==='credit'&&(!valid(cardRate)||cardRate>10))return null;
  if(q.travelTimeAdjustment!=null&&!valid(q.travelTimeAdjustment))return null;
  const subtotalCents=fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
  if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0)return null;
  if(method==='custom'&&(!['fixed','percent'].includes(customFeeType)||!valid(customFeeValue)||customFeeValue>(customFeeType==='percent'?100:100000)))return null;
  const type=method==='custom'?customFeeType:'fixed',value=method==='custom'?amount(customFeeValue):0;
  const cash=Math.round(splitCash*100);
  if(splitCash!==0&&(!valid(splitCash)||cash/100!==splitCash||cash<=0||cash>=subtotalCents||type!=='percent'))return null;
  const customFee=method==='custom'?(type==='percent'?Math.round((subtotalCents-cash)*Math.round(value*100)/10000):Math.round(value*100)):0;
  const rate=method==='credit'?amount(cardRate):0;
  const fee=method==='credit'?Math.round(subtotalCents*Math.round(rate*100)/10000):0;
  // Round the final cash subtotal once, in cents. A half dollar rounds up.
  const remainder=subtotalCents%100;
  const rounding=method==='cash'?(remainder>=50?100-remainder:-remainder):0;
  const result={...q,method,methodLabel,customMethod:method==='custom'?customMethod:'',processingRate:rate,processingFee:fee/100,cashRounding:rounding/100||0,cashRoundingRule:method==='cash'?'nearest':null,customFeeType:type,customFeeValue:value,customFee:customFee/100,total:(subtotalCents+fee+rounding+customFee)/100};
  if(cash)result.splitCash=splitCash;else delete result.splitCash;
  return result;
 }
 function validPayable(q){
  return !!q&&(q.total>0||q.total===0&&q.method==='cash'&&q.cashRoundingRule==='nearest'&&q.cashRounding<0);
 }
 function adjustmentRows(q){
  if(q.splitCash){
   const balance=tripCents(q)-Math.round(q.splitCash*100);
   return [['Cash paid',money(q.splitCash)],['Card before fee',money(balance/100)],['Card fee ('+q.customFeeValue+'%)',money(q.customFee)],['Card total',money((balance+Math.round(q.customFee*100))/100)]];
  }
  if(q.method==='credit')return [['Transaction Processing Fee ('+q.processingRate+'%)',money(q.processingFee)]];
  if(q.method==='cash'&&q.cashRounding!==0)return [['Cash rounding',money(q.cashRounding)]];
  if(q.method==='custom'&&(q.customFee||0)>0)return [['Transaction Processing Fee'+(q.customFeeType==='percent'?' ('+q.customFeeValue+'%)':''),money(q.customFee)]];
  return [];
 }
 function receiptMethod(r){return methodName(r.quote)}
 function documentTitle(){return 'Receipt'}
 const normalizedCustomer=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 function customerKey(r){
  const name=normalizedCustomer(r.customer);
  return name?JSON.stringify([name,normalizedCustomer(r.email),String(r.phone||'').replace(/\D/g,'')]):'';
 }
 function groupEligible(r){
  return !!customerKey(r)&&receiptReady(r)&&!!r.dropoff?.trim()&&!!(r.tripTiming?.endedAt||r.completedAt||r.paidOn||(!r.requiresTripCompletion&&!timingAvailable(r)));
 }
 // Saved fare components include extras and adjustments but exclude payment fees and rounding.
 const tripCents=q=>fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
 const tripOrder=(a,b)=>a.date.localeCompare(b.date)||String(a.tripTiming?.startedAt||'').localeCompare(b.tripTiming?.startedAt||'');
 // A saved individual method owns its final amount, including historical fees and rounding.
 const settled=t=>!!(t.quote.method||t.paidOn||t.cardPayment);
 const lineCents=t=>settled(t)?Math.round(t.quote.total*100):tripCents(t.quote);
 function deferredQuote(base){
  if(!base)return null;
  const q={...base,total:tripCents(base)/100};
  for(const key of ['method','customMethod','processingRate','processingFee','cashRounding','cashRoundingRule','customFeeType','customFeeValue','customFee','splitCash'])delete q[key];
  return {...q,methodLabel:'Pay later'};
 }
 const feeCents=q=>Math.round(100*(q.method==='credit'?q.processingFee||0:q.method==='custom'?q.customFee||0:0));
 // Total the actual saved adjustments in cents. Reapplying a rate to a group can change the fee.
 function paymentAdjustments(quotes){
  const fees=new Map();
  let rounding=0,cashBase=0,rounded=false;
  for(const q of quotes){
   if(q.method==='cash')cashBase+=tripCents(q);
   if(q.method==='cash'&&q.cashRounding){
    rounding+=Math.round(q.cashRounding*100);rounded=true;
   }
   const fee=feeCents(q);
   if(!fee)continue;
   const card=q.method==='credit'||/\bcard\b/i.test(q.customMethod||'');
   const rate=q.method==='credit'?q.processingRate:q.customFeeType==='percent'?q.customFeeValue:0;
   const label=card?'Credit card fee':'Processing fee',key=label+rate;
   const entry=fees.get(key)||{label,rate,cents:0,base:0,count:0};
   entry.count++;entry.cents+=fee;
   entry.base+=tripCents(q)-Math.round((q.splitCash||0)*100);
   fees.set(key,entry);
  }
  const rows=[];
  if(rounded)rows.push(['Cash rounding ('+money(cashBase/100)+' to '+money((cashBase+rounding)/100)+')',(rounding>0?'+':'')+money(rounding/100)]);
  for(const {label,rate,cents,base,count} of fees.values()){
   const basis=rate?rate+'%'+(count>1?' per payment, '+count+' payments':' on '+money(base/100)):'fixed';
   rows.push([label+' ('+basis+')',money(cents/100)]);
  }
  return rows;
 }
 function combinedFare(records){
  if(records.length<2||new Set(records.map(r=>r.id)).size!==records.length)return null;
  const first=records[0];
  if(!records.every(r=>groupEligible(r)&&customerKey(r)===customerKey(first)))return null;
  let paid=0,due=0,subtotal=0;
  for(const t of records){
   const cents=lineCents(t);subtotal+=tripCents(t.quote);
   if(!Number.isSafeInteger(cents)||cents<0)return null;
   if(settled(t))paid+=cents;else due+=cents;
  }
  if(!Number.isSafeInteger(paid+due))return null;
  return {base:due/100,distance:0,duration:0,extra:0,minimumAdjustment:0,paidCents:paid,subtotalCents:subtotal,savedAdjustments:paymentAdjustments(records.filter(settled).map(t=>t.quote))};
 }
 function paymentSummary(fare,payment){
  const paid=fare.paidCents,due=Math.round(fare.base*100);
  const rows=[['Trip subtotal before fees and rounding',money(fare.subtotalCents/100)],
   ...fare.savedAdjustments,['Paid on individual trips',money(paid/100)]];
  if(due)rows.push(['Unpaid before fees or rounding',money(fare.base)]);
  if(due&&!payment)return rows;
  const balance=due?Math.round(payment.total*100):0;
  if(due){
   rows.push(['Payment for balance',methodName(payment)]);
   if(payment.splitCash)rows.push(...adjustmentRows(payment));
   else for(const [label,value] of paymentAdjustments([payment]))rows.push([label+' on balance',value]);
  }
  rows.push(['Grand total',money((paid+balance)/100)],['Balance due',money((balance-Math.round((payment?.splitCash||0)*100))/100)]);
  return rows;
 }
 function pricingSnapshot(r){
  if(!r||!rateKeys.every(k=>valid(r[k]))||mileageRate(r,1)===null)return null;
  return {...Object.fromEntries(rateKeys.map(k=>[k,r[k]])),...(r.mileageBrackets?{mileageBrackets:{...r.mileageBrackets}}:{}),...(valid(r.hourlyRate)?{hourlyRate:r.hourlyRate}:{}),...(validTravelTime(r.travelTime)?{travelTime:{...r.travelTime}}:{})};
 }
 function editableRide(r){return !!r&&!r.paidOn&&!r.cardPayment&&!r.completedAt&&!r.authorizations?.length}
 function fixedTrip(r){
  return r.dropoffAtEnd===true&&(r.quote.fareType==='rideshare'||r.quote.fareType==='mileage'&&!r.pricingRates?.travelTime?.enabled);
 }
 function needsDropoff(r){return r.dropoffAtEnd===true&&!r.dropoff.trim()}
 function timingAvailable(r){return editableRide(r)&&(fixedTrip(r)||r.quote.fareType==='hourly'||r.quote.fareType==='mileage'&&validTravelTime(r.pricingRates?.travelTime)&&r.pricingRates.travelTime.enabled)}
 function receiptReady(r){return !needsDropoff(r)&&(!r.dropoffAtEnd||!!r.tripTiming?.endedAt)&&!tripInProgress(r)&&!(r.requiresTripCompletion&&r.quote.fareType==='hourly'&&!r.tripTiming?.endedAt)}
 function tripInProgress(r){return !!r.tripTiming?.startedAt&&!r.tripTiming?.endedAt}
 function repriceTimedQuote(base,rates,miles,timing,payment){
  if(!base)return null;
  let q={...base};delete q.travelTimeAdjustment;
  if(timing?.endedAt&&q.fareType==='mileage'&&rates.travelTime?.enabled){
   const d=travelTimeDetails(rates,miles,timing);if(!d)return null;
   q.travelTimeAdjustment=d.charge;
  }
  // Completing or correcting a trip recalculates the discount on actual time.
  // Starting an old saved quote leaves its recorded amount as agreed.
  if(q.adjustmentRule===ADJUSTMENT_RULE||timing?.endedAt){q=adjustFare(q,adjustmentPercent(q));if(!q)return null;}
  if(payment.method)return applyPayment(q,payment.method,payment.customMethod,payment.processingRate,payment.customFeeType??'fixed',payment.customFeeValue??0,payment.methodLabel||'',payment.splitCash??0);
  const subtotal=fareSubtotalCents(q)+Math.round(adjustmentAmount(q)*100);
  return payment.methodLabel==='Pay later'?deferredQuote(q):{...q,total:subtotal/100};
 }
 const localDateTime=iso=>{
  if(!iso)return '';const d=new Date(iso),local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,19);
 };
 function updateTripTiming(r,startedAt,endedAt=null){
  if(!timingAvailable(r)||!validTripTimestamp(startedAt)||endedAt!==null&&!validTripTimestamp(endedAt)||r.tripTiming?.endedAt&&endedAt===null)return null;
  const timing={startedAt,...(endedAt!==null?{endedAt}:{})};
  if(r.dropoffAtEnd)r={...r,date:localDateTime(startedAt).slice(0,10)};
  if(fixedTrip(r)){
   if(endedAt&&Date.parse(endedAt)<Date.parse(startedAt))return null;
   return {...r,tripTiming:timing};
  }
  if(r.quote.fareType==='hourly'){
   const next={...r,...(!r.tripTiming?{hourlyEstimate:{minutes:r.minutes,total:r.quote.total}}:{}),tripTiming:timing,date:localDateTime(startedAt).slice(0,10)};
   if(!endedAt)return next;
   const minutes=amount((Date.parse(endedAt)-Date.parse(startedAt))/60000);
   if(minutes<=0||minutes>100000)return null;
   const q=r.quote,base=calculateFare({hourlyRate:q.hourlyRate},'hourly',0,minutes,q.extra,0,adjustmentPercent(q));
   const quote=repriceTimedQuote(base,r.pricingRates,0,timing,q);
   return validPayable(quote)?{...next,minutes,quote}:null;
  }
  const quote=repriceTimedQuote(r.quote,r.pricingRates,r.miles,timing,r.quote);
  return validPayable(quote)?{...r,tripTiming:timing,quote}:null;
 }
 function setDropoff(r,value){
  if(!editableRide(r)||!needsDropoff(r)||!r.tripTiming?.endedAt||typeof value!=='string'||!value.trim()||value.length>200)return null;
  return {...r,dropoff:value.trim()};
 }
 function reviseRide(r,changes,currentRates){
  if(!editableRide(r))return null;
  const {pickup,dropoff,miles,minutes,extras}=changes,type=r.quote.fareType||'mileage';
  if(r.extraCharges&&extras!==r.quote.extra)return null;
  if(typeof pickup!=='string'||typeof dropoff!=='string'||!pickup.trim()||(needsDropoff(r)?dropoff!=='':!dropoff.trim())||pickup.length>200||dropoff.length>200||![miles,minutes,extras].every(valid)||miles>10000||minutes>100000||extras>100000)return null;
  if(!r.pricingRates&&miles===r.miles&&minutes===r.minutes&&extras===r.quote.extra&&(changes.adjustmentPercent??0)===0&&!r.quote.fareType)return {...r,pickup:pickup.trim(),dropoff:dropoff.trim()};
  const pricingRates=pricingSnapshot(r.pricingRates||currentRates);
  if(!pricingRates)return null;
  const q=r.quote,base=calculateFare(pricingRates,type,miles,minutes,extras,changes.appFare??q.appFare,changes.adjustmentPercent??adjustmentPercent(q));
  const quote=repriceTimedQuote(base,pricingRates,miles,r.tripTiming,q);
  if(!validPayable(quote))return null;
  return {...r,pickup:pickup.trim(),dropoff:dropoff.trim(),miles,minutes,pricingRates,quote};
 }
 const fareOnlyCents=q=>tripCents(q)-Math.round(q.extra*100);
 function rideType(t){
  return fareTypes[t.quote.fareType]||(t.quote.duration?'Mileage and time':'Mileage');
 }
 // Use only saved rates that reproduce the recorded amount. Older receipts can lack a rate snapshot.
 function fareCalculation(t){
  const q=t.quote,r=t.pricingRates,parts=[];
  const product=(n,unit,rate,per)=>n+' '+unit+' × '+money(rate)+'/'+per;
  if(q.fareType==='rideshare')parts.push(money(q.base));
  else if(q.fareType==='hourly'){
   parts.push(valid(q.hourlyRate)?t.minutes+' min ÷ 60 × '+money(q.hourlyRate)+'/hr':money(q.duration)+' time charge');
  }else{
   if(q.base)parts.push(money(q.base)+' base');
   const rate=mileageRate(r,t.miles),b=r?.mileageBrackets;
   if(rate===null||distanceCharge(r,t.miles,rate)!==q.distance)parts.push(money(q.distance)+' for '+t.miles+' mi');
   else if(b?.progressive&&b.firstLimit!==null){
    const first=Math.min(t.miles,b.firstLimit),end=Math.min(t.miles,b.secondLimit??t.miles);
    for(const [miles,price] of [[first,r.mile],[end-first,b.secondRate],[t.miles-end,b.thirdRate]]){
     if(miles>0)parts.push(product(Number(miles.toFixed(6)),'mi',price,'mi'));
    }
   }else parts.push(product(t.miles,'mi',rate,'mi'));
   if(q.duration)parts.push(valid(r?.minute)&&amount(t.minutes*r.minute)===q.duration?product(t.minutes,'min',r.minute,'min'):money(q.duration)+' time charge');
  }
  if(q.minimumAdjustment)parts.push(money(q.minimumAdjustment)+' minimum fare adjustment');
  const adjustment=adjustmentAmount(q),percent=Math.abs(adjustmentPercent(q));
  if(adjustment>0)parts.push(money(adjustment)+' surge ('+percent+'%)');
  if(q.travelTimeAdjustment){
   const time=travelTimeDetails(r,t.miles,t.tripTiming);
   parts.push(time?.charge===q.travelTimeAdjustment?product(Number(time.excess.toFixed(4)),'extra min',r.travelTime.ratePerMinute,'min'):money(q.travelTimeAdjustment)+' extra time');
  }
  const discount=adjustment<0?' - '+money(-adjustment)+' discount ('+percent+'%)':'';
  const result=money(fareOnlyCents(q)/100),expression=parts.join(' + ')+discount;
  return expression===result?result:expression+' = '+result;
 }
 function tripRows(r){
  const q=r.quote;
  return [
   ['Reference',r.id],['Ride date',r.date],...(r.customer?[['Customer',r.customer]]:[]),
   ['Ride type',rideType(r)],['Pickup',r.pickup],['Drop-off',r.dropoff],
   ...(q.fareType==='rideshare'?[]:q.fareType==='hourly'?[[r.tripTiming?.endedAt?'Trip duration':'Booked time',r.minutes+' minutes']]:[['Distance',r.miles+' miles'],...(q.fareType==='mileage'?[]:[['Travel time',r.minutes+' minutes']])]),
   ...tripTimeRows(r),['Fare calculation',fareCalculation(r)],...fareChargeRows(q,r.extraCharges)
  ];
 }
 function documentRows(r){
  const q=r.quote;
  return [...tripRows(r),
   ['Payment method',receiptMethod(r)],...adjustmentRows(q),['Total fare',money(q.total)]
  ];
 }
 function receiptIdentity(r){
  if(r.identityMode==='driver')return ['Driver: '+r.driver];
  if(r.identityMode==='company')return [r.business,'Driver: '+r.driver];
  return [r.business||'Private transportation'];
 }
 function message(r){return [...receiptIdentity(r),documentTitle(r),...documentRows(r).map(([k,v])=>k+': '+v)].join('\n')}
 function receiptFinePrint(r){
  const trips=r.trips||[r],payments=trips.map(t=>t.quote),clauses=[];
  if(r.trips&&r.quote.method)payments.push(r.quote);
  const minimums=new Set(),timeRules=new Set();
  for(const t of trips){
   const q=t.quote,pricing=t.pricingRates;
   if(q.fareType&&q.fareType!=='mileage')continue;
   const minimum=pricing?.minimum??(q.minimumAdjustment>0?amount(q.base+q.distance+q.duration+q.minimumAdjustment):0);
   if(minimum>0)minimums.add(money(minimum));
   const time=pricing?.travelTime;
   if(q.fareType!=='mileage'||!validTravelTime(time)||!time.enabled||!time.ratePerMinute)continue;
   const n=time.includedMinutesPerMile;
   const included=n?'Each mile includes '+n+(n===1?' minute':' minutes')+' of travel time. Additional time':'Travel time';
   timeRules.add(included+' is charged at '+money(time.ratePerMinute)+' per minute.');
  }
  if(minimums.size===1)clauses.push('The minimum fare is '+[...minimums][0]+' before extras and discounts.');
  else if(minimums.size)clauses.push('Mileage minimums before extras and discounts vary ('+[...minimums].join(', ')+').');
  if(timeRules.size>1)clauses.push('Different travel time rates apply.');
  for(const rule of timeRules)clauses.push(rule);
  if(trips.some(t=>adjustmentAmount(t.quote)<0))clauses.push('Fare includes applicable discounts.');
  if(payments.some(q=>q.method==='cash'&&q.cashRoundingRule==='nearest'))clauses.push('Cash payments are rounded to the nearest dollar.');
  const rates=new Set();
  for(const q of payments){
   if(q.method==='credit'&&q.processingFee>0)rates.add(q.processingRate);
   if(q.method==='custom'&&q.customFeeType==='percent'&&q.customFee>0&&/\bcard\b/i.test(q.customMethod))rates.add(q.customFeeValue);
  }
  if(rates.size===1)clauses.push('Credit card payments are subject to a '+[...rates][0]+'% processing fee, applied only to the amount paid by card.');
  else if(rates.size)clauses.push('Credit card processing fees ('+[...rates].map(n=>n+'%').join(', ')+') apply only to the amounts paid by card.');
  return clauses;
 }
 function receiptLayout(r){
  const pages=[],ink='#172b38', muted='#526775',teal='#175c63',edge='#dbe4e7',pale='#f0f6f6',white='#ffffff';
  let ops,y;
  const text=(s,x,top,size=11,bold=false,color=ink,align='left')=>ops.push({type:'text',s:String(s),x,top,size,bold,color,align});
  const rect=(x,top,w,h,fill)=>ops.push({type:'rect',x,top,w,h,fill});
  const line=(top)=>ops.push({type:'line',x:40,x2:572,top,color:edge});
  const wrap=(s,n)=>{const out=[];let row='';for(const word of String(s??'').split(/\s+/)){if(row&&row.length+word.length+1>n){out.push(row);row=''}if(word.length>n){if(row){out.push(row);row=''}for(let i=0;i<word.length;i+=n){const part=word.slice(i,i+n);if(part.length===n)out.push(part);else row=part}}else row+=(row?' ':'')+word}if(row||!out.length)out.push(row);return out};
  const heading=documentTitle(r);
  const issued=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(new Date());
  let period='';
  if(r.trips){
   const first=r.trips[0].date,last=r.trips.at(-1).date;
   const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
   const dateLabel=day=>fmt.format(new Date(day+'T00:00:00Z'));
   period=dateLabel(first)+(last===first?'':' – '+dateLabel(last))+'  ·  '+r.trips.length+' trips';
  }
  function newPage(){
   ops=[];pages.push(ops);rect(0,0,612,8,teal);
   let top=32;for(const [i,identity] of receiptIdentity(r).entries()){for(const v of wrap(identity,i?50:32)){text(v,40,top,i?11:15,!i,i?muted:teal);top+=i?14:18}}
   text(heading,40,top+8,23,true);
   text('Issued: '+issued,572,top+17,10,true,teal,'right');top+=40;
   text('Reference: '+r.id,40,top,10,false,muted);
   if(period){top+=16;text(period,40,top,10,true,teal)}
   top+=20;line(top);y=top+16;
  }
  const ensure=h=>{if(y+h>744)newPage()};
  function section(label){ensure(34);text(label.toUpperCase(),40,y,10,true,teal);y+=20}
  function row(label,value){
   const lines=wrap(value,34),h=lines.length*13+(r.trips?11:7);ensure(h);
   text(label,40,y+4,10,true,muted);lines.forEach((v,i)=>text(v,226,y+4+i*13,10));y+=h;line(y);
  }
  function paragraphs(value){for(const v of wrap(value,53)){ensure(16);text(v,40,y,10,false,muted);y+=14}y+=6}
  const finePrint=receiptFinePrint(r),width=textWidth;
  function fitLines(value,size){
   const lines=[];let line='';
   for(const word of value.split(' ')){
    const next=line?line+' '+word:word;
    if(line&&width(next,size)>526){lines.push(line);line=word}else line=next;
   }
   if(line)lines.push(line);
   return lines;
  }
  function formula(t,prefix=''){
   const lines=fitLines(prefix+fareCalculation(t),10);
   ensure(lines.length*14+4);
   for(const s of lines){text(s,40,y,10,false,ink);y+=14}
   y+=4;
  }
  newPage();
  if(r.trips){
   const fare=combinedFare(r.trips),payment=fare.base?r.quote:null;
   const summary=paymentSummary(fare,payment);
   row('Customer',r.customer);
   const compact=r.format==='compact';
   const extras=[],details=[];
   function cell(value,x,w,align='left',bold=false){
    const s=String(value);
    let size=9,display=s;
    while(size>7&&width(s,size,bold)>w)size-=.5;
    if(width(s,size,bold)>w){
     let n=s.length;
     while(n>0&&width(s.slice(0,n)+'...',size,bold)>w)n--;
     display=s.slice(0,n)+'...';
    }
    text(display,x,y+6,size,bold,bold?teal:ink,align);
    return display!==s;
   }
   function tableHead(){
    rect(40,y,532,22,pale);
    const columns=[['Start',121],['End',161],['Ride type',200],['Payment',261],['Fare',380,1],['Extras',440,1]];
    for(const [v,x,right] of [['#',44],['Date',64],...columns,['Fees',512,1],['Total',568,1]]){
     text(v,x,y+6,9,true,teal,right?'right':'left');
    }
    y+=22;
   }
   y+=10;ensure(46);tableHead();
   for(const [i,t] of r.trips.entries()){
    if(y+22>744){newPage();tableHead()}
    const q=t.quote,fee=feeCents(q),total=lineCents(t),method=settled(t)?receiptMethod(t):'Unpaid';
    cell(i+1,44,17);cell(t.date,64,53);
    const start=localDateTime(t.tripTiming?.startedAt),end=localDateTime(t.tripTiming?.endedAt);
    const type=q.fareType==='rideshare'?'Rideshare':!q.fareType&&q.duration?'Miles + time':rideType(t);
    cell(start?start.slice(11,16):'-',121,36);cell(end?end.slice(11,16):'-',161,35);
    cell(type,200,57);
    const longMethod=cell(method,261,64);
    cell(money(fareOnlyCents(q)/100),380,51,'right');
    cell(money(q.extra),440,56,'right');
    cell(fee?money(fee/100):'-',512,53,'right');
    cell(money(total/100),568,52,'right',true);
    y+=22;line(y);
    const detail=[];
    if(start&&end&&start.slice(0,10)!==end.slice(0,10))detail.push(receiptTripTime(t.tripTiming.startedAt)+' to '+receiptTripTime(t.tripTiming.endedAt));
    if(longMethod)detail.push(method);
    if(q.splitCash)detail.push(...adjustmentRows(q).map(([k,v])=>k+' '+v));
    const charges=chargeItems(t).map(x=>x.description+' '+money(x.amount));
    if(receiptIdentity(t).join()!==receiptIdentity(r).join())detail.push(...receiptIdentity(t));
    for(const [items,notes] of [[charges,extras],[detail,details]]){
     if(!items.length)continue;
     const prefix='Trip '+(i+1)+' · ';
     let note='';
     for(const item of items){
      const next=note?note+' / '+item:prefix+item;
      if(width(next,10)<=528){note=next;continue}
      if(note)notes.push(note);
      note=prefix;
      for(const word of wrap(item,50)){
       if(width(note+word,10)>528){notes.push(note.trim());note=prefix}
       note+=word+' ';
      }
      note=note.trim();
     }
     notes.push(note);
    }
   }
   if(!compact||r.includeAddresses){
    function addressesHead(){
     rect(40,y,532,21,pale);
     for(const [label,x] of [['#',44],['Pickup',74],['Drop-off',328]])text(label,x,y+5,9,true,teal);
     y+=21;
    }
    function addressLines(value){
     const lines=[];let line='';
     for(const word of value.trim().split(/\s+/)){
      if(line&&width(line+' '+word,9)>237){lines.push(line);line=''}
      if(line)line+=' ';
      for(const ch of word){
       if(width(line+ch,9)>237){lines.push(line);line=''}
       line+=ch;
      }
     }
     lines.push(line);
     return lines;
    }
    for(const [i,t] of r.trips.entries()){
     const pickup=addressLines(t.pickup),dropoff=addressLines(t.dropoff);
     const h=Math.max(pickup.length,dropoff.length)*12+9;
     if(!i||y+h>744){
      if(i)newPage();else {y+=12;ensure(41+h)}
      section('Addresses');addressesHead();
     }
     text(i+1,44,y+5,9);
     pickup.forEach((s,k)=>text(s,74,y+5+k*12,9));
     dropoff.forEach((s,k)=>text(s,328,y+5+k*12,9));
     y+=h;line(y);
    }
   }
   y+=12;ensure(60);section('Fare calculation');
   r.trips.forEach((t,i)=>formula(t,'Trip '+(i+1)+' · '));
   for(const [heading,notes] of [['Extra charges',extras],['Trip details',details]]){
    if(notes.length){y+=12;section(heading);for(const note of notes){ensure(17);text(note,40,y,10,false,muted);y+=17}}
   }
   ensure(96+summary.length*22+finePrint.length*13);y+=14;section('Payment summary');
   for(const [label,value] of summary){
    if(y+24>744){newPage();section('Payment summary (continued)')}
    const last=label==='Balance due';
    if(last)rect(40,y,532,24,pale);
    text(label,46,y+5,10,last||label==='Grand total',last?teal:ink);
    cell(value,564,285,'right',true);y+=22;
   }
  }else{
  section('Ride details');
  row('Ride date',r.date);if(r.customer)row('Customer',r.customer);row('Ride type',rideType(r));
  row('Pickup',r.pickup);row('Drop-off',r.dropoff);if(r.quote.fareType==='hourly')row(r.tripTiming?.endedAt?'Trip duration':'Booked time',r.minutes+' minutes');else if(r.quote.fareType==='mileage')row('Distance',r.miles+' miles');else if(r.quote.fareType!=='rideshare')row('Distance / duration',r.miles+' miles / '+r.minutes+' minutes');
  for(const [label,value] of tripTimeRows(r))row(label,value);
  y+=15;ensure(60);section('Fare calculation');formula(r);
  y+=6;section('Charge details');
  const q=r.quote,charges=[...fareChargeRows(q,r.extraCharges),...adjustmentRows(q)];
  for(const [k,v] of charges){
   const lines=wrap(k,39),h=20+14*(lines.length-1);
   ensure(h);lines.forEach((label,i)=>text(label,40,y+3+14*i,11));text(v,572,y+3,11,false,ink,'right');y+=h;line(y);
  }
  ensure(64);rect(40,y+8,532,51,pale);text('TOTAL FARE',54,y+22,11,true,teal);text(money(q.total),558,y+16,25,true,teal,'right');y+=70;
  row('Payment method',receiptMethod(r));
  }
  y+=15;paragraphs('Thank you for choosing '+(r.identityMode==='driver'?'our transportation service':r.business||'our transportation service')+'.');
  if(!r.trips&&!r.quote.splitCash)finePrint.push('Payment collection is not recorded in this receipt.');
  if(finePrint.length){
   const lines=finePrint.flatMap(s=>fitLines(s,8.5));
   ensure(10+13*Math.min(lines.length,6));y+=8;
   for(const s of lines){ensure(13);text(s,40,y,8.5,false,muted);y+=13}
  }
  for(let i=0;i<pages.length;i++){ops=pages[i];line(756);text(receiptIdentity(r)[0].slice(0,75),40,765,8,false,muted);text('Page '+(i+1)+' / '+pages.length,572,765,8,false,muted,'right')}
  return pages;
 }
 function pdf(r){return buildPdf(receiptLayout(r))}
 function estimateMinutes(value){
  const match=/^([0-9]{1,4}):([0-5][0-9])$/.exec(String(value).trim());
  if(!match)return null;
  const minutes=Number(match[1])*60+Number(match[2]);
  return minutes>0&&minutes<=100000?minutes:null;
 }
 function estimateText(minutes){
  const n=Math.round(minutes);
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 }
 window.rideQuotes={deferredQuote,paymentSummary,combinedFare,replaceCharges,setDropoff,estimateMinutes,estimateText,calculate,calculateFare,travelTimeDetails,updateTripTiming,timingAvailable,tripInProgress,receiptReady,mileageRate,parseMileageLimit,followingMileageLimit,applyPayment,methodName,pricingSnapshot,editableRide,reviseRide,receiptLayout,documentTitle,documentRows,message,pdf};
 if(typeof document==='undefined')return;
 const el=id=>document.getElementById(id),panel=el('rides');
 if(!panel)return;
 const rates=el('rideRateForm'), quoteForm=el('rideQuoteForm'), booking=el('rideBooking'), form=el('rideBookingForm'), list=el('rideList');
 const rateDialog=el('rideRateDetails');
 let accepted=null, lastData=null,lastRateKey=null,lastHistoryKey=null;
 const canWrite=()=>true;
 // Apply the new tariff to future bookings only. Stored quotes keep their own rates.
 const getRates=()=>data.rideRates?.mileageBrackets?.progressive?data.rideRates:{
  business:'',...data.rideRates,base:0,minute:0,minimum:20,mile:2.5,hourlyRate:75,
  mileageBrackets:{progressive:true,firstLimit:10,secondLimit:30,secondRate:1.5,thirdRate:1.25},
  travelTime:DEFAULT_TRAVEL_TIME
 };
 function methodsFor(r){
  // Existing card presets become regular percentage presets without changing past quotes.
  if(r?.paymentMethods)return r.paymentMethods.map(m=>m.kind==='credit'?{...m,kind:'percent'}:m);
  return [
   {id:'cash',name:'Cash',kind:'cash',fee:0},
   {id:'credit',name:'Credit card',kind:'percent',fee:r?.cardFeeRate??DEFAULT_CARD_RATE}
  ];
 }
 function methodOptions(){
  return [...methodsFor(getRates()).map(m=>[m.id,m.name]),['custom','Other / custom'],['later','Pay later']];
 }
 function splitOptions(){
  return methodsFor(getRates()).filter(m=>m.kind==='percent'||m.kind==='none').map(m=>['split:'+m.id,'Cash + '+m.name+' ('+m.fee+'%)']);
 }
 function syncSplit(id,input,base){
  const split=id.startsWith('split:');
  input.parentElement.hidden=input.disabled=!split;input.required=split;
  input.max=base?Math.max(0,tripCents(base)-1)/100:0;
 }
 function chargeMethod(base,id,name,type,fee,splitCash=0){
  if(id==='later')return deferredQuote(base);
  if(id.startsWith('split:')){
   const m=methodsFor(getRates()).find(x=>x.id===id.slice(6));
   if(!m||!['percent','none'].includes(m.kind)||!(splitCash>0))return null;
   return applyPayment(base,'custom',m.name,0,'percent',m.fee,m.name,splitCash);
  }
  if(id==='custom')return applyPayment(base,'custom',name,0,type,fee);
  const m=methodsFor(getRates()).find(x=>x.id===id);
  if(!m)return null;
  const kind=m.kind==='cash'?'cash':'custom';
  return applyPayment(base,kind,m.name,m.fee,m.kind==='percent'?'percent':'fixed',m.fee,m.name);
 }
 const methodList=el('rideMethods');
 function methodRow(m){
  const row=document.createElement('div');row.className='ride-pay-row';row.dataset.key=m.id;
  row.innerHTML='<label>Method name<input maxlength="60" required placeholder="e.g. Zelle"></label><label>Pricing<select><option value="none">No fee</option><option value="cash">Cash (nearest $1)</option><option value="fixed">Fixed amount ($)</option><option value="percent">Percentage (%)</option></select></label><label><span>Fee</span><input type="number" min="0" step=".01" inputmode="decimal" required></label><button type="button" class="secondary">Delete</button>';
  const [name,kind,fee,remove]=row.querySelectorAll('input,select,button');
  name.value=m.name;kind.value=m.kind;fee.value=m.fee;
  function update(){
   const pct=kind.value==='percent';
   fee.disabled=['cash','none'].includes(kind.value);
   fee.max=pct?100:100000;
   fee.previousElementSibling.textContent=pct?'Fee (%)':'Fee ($)';
   if(fee.disabled)fee.value=0;
  }
  kind.onchange=update;update();
  name.oninput=()=>{for(const field of methodList.querySelectorAll('input:not([type=number])'))field.setCustomValidity('')};
  remove.onclick=()=>{row.remove();name.oninput()};
  methodList.append(row);return name;
 }
 el('rideAddMethod').onclick=()=>methodRow({id:'pm-'+Array.from(crypto.getRandomValues(new Uint32Array(3)),x=>x.toString(36)).join('-'),name:'',kind:'none',fee:0}).focus();
 function readMethods(){
  const result=[],seen=new Set(['other / custom']);
  for(const row of methodList.children){
   const [field,kind,fee]=row.querySelectorAll('input,select');
   const name=field.value.trim(),key=name.toLowerCase();
   if(!name||seen.has(key)){
    field.setCustomValidity('Enter a unique payment method name.');field.reportValidity();return null;
   }
   seen.add(key);
   result.push({id:row.dataset.key,name,kind:kind.value,fee:fee.disabled?0:Number(fee.value)});
  }
  return result;
 }

 function syncCustom(select,wrap,input){const custom=select.value==='custom';wrap.hidden=!custom;input.required=custom;input.disabled=!custom;}
 function syncFeeControls(select,typeWrap,type,feeWrap,fee){
  const custom=select.value==='custom';typeWrap.hidden=feeWrap.hidden=!custom;type.disabled=fee.disabled=!custom;
  fee.max=type.value==='percent'?'100':'100000';
 }
 function syncQuoteMethod(){syncCustom(el('ridePaymentMethod'),el('rideCustomMethodWrap'),el('rideCustomMethod'));syncFeeControls(el('ridePaymentMethod'),el('rideCustomFeeTypeWrap'),el('rideCustomFeeType'),el('rideCustomFeeWrap'),el('rideCustomFee'));}
 function clearBooking(){accepted=null;booking.hidden=true;form.reset()}
 function syncFareMode(){
  const mode=el('rideFareType').value;
  for(const [id,show] of [['rideMiles',mode==='mileage'],['rideMinutes',mode==='hourly'],['rideAppFare',mode==='rideshare']]){
   const f=el(id);f.closest('label').hidden=!show;f.disabled=!show;f.required=show;
  }
  const rideAdjustment=el('rideAdjustmentValue'),discountOnly=mode==='rideshare';
  el('rideAdjustmentLabel').textContent=discountOnly?'Discount (%)':'Surge/Discount (%)';
  el('rideAdjustmentHint').textContent=discountOnly?(Number(rideAdjustment.value)>0?'Positive surge ignored for rideshare':'Use a negative value for discount · no surge'):'− Discount on subtotal · + Surge on distance/hourly charge';
  rideAdjustment.title=discountOnly?'Negative discount only; positive surge is ignored':'Discount applies before payment fees; surge applies to distance or hourly charge only';
 }
 function currentQuote(){
  const type=el('rideFareType').value;
  const fields=['rideMiles','rideMinutes','rideAppFare','rideAdjustmentValue'].map(id=>el(id));
  if(fields.some(f=>!f.disabled&&!f.validity.valid))return null;
  const [miles,minutes,appFare,adjustmentValue]=fields.map(f=>f.disabled?0:f.id==='rideMinutes'?estimateMinutes(f.value):Number(f.value||0));
  const r=getRates(),base=calculateFare(r,type,miles,minutes,0,appFare,adjustmentValue);
  const fee=el('rideCustomFee');
  if(el('ridePaymentMethod').value==='custom'&&!fee.validity.valid)return null;
  const q=chargeMethod(base,el('ridePaymentMethod').value,el('rideCustomMethod').value,el('rideCustomFeeType').value,Number(fee.value||0));
  return validPayable(q)?{miles,minutes,quote:q,pricingRates:pricingSnapshot({...r,travelTime:r.travelTime??DEFAULT_TRAVEL_TIME}),business:r.business||'',...(r.identityMode?{identityMode:r.identityMode,driver:r.driver}:{})}:null;
 }
 function updateQuote(){
  syncQuoteMethod();syncFareMode();
  const r=getRates(), v=currentQuote();
  el('rideAccept').disabled=!v||!canWrite();
  el('rideQuoteResult').querySelector('strong').textContent=v?money(v.quote.total):'—';
  const q=v?.quote;
  el('rideBreakdown').textContent=!r?'Open Rate & receipt settings to calculate a fare.':!q?(el('rideFareType').value==='hourly'&&!r.hourlyRate?'Set your hourly rate in Rate & receipt settings.':el('rideFareType').value==='hourly'&&!estimateMinutes(el('rideMinutes').value)?'Enter hours and minutes, e.g. 01:30 for 1 hour 30 minutes.':'Enter fare details and payment method.'):[
   ...fareChargeRows(q).map(([label,value])=>label+' '+value),...(q.fareType==='mileage'?['Progressive mileage']:[]),...adjustmentRows(q).map(([label,value])=>label+' '+value),...(q.fareType==='mileage'&&(r.travelTime??DEFAULT_TRAVEL_TIME).enabled?['Includes '+minutesText(v.miles*(r.travelTime??DEFAULT_TRAVEL_TIME).includedMinutesPerMile)+' travel time; additional '+money((r.travelTime??DEFAULT_TRAVEL_TIME).ratePerMinute)+'/min']:[])
  ].join(' · ');

 }
 function rideEditor(r){
  const q=r.quote,type=q.fareType||'mileage';
  const numeric=(name,label,value,max)=>'<label>'+label+'<input name="'+name+'" type="number" inputmode="decimal" min="0" max="'+max+'" step=".01" required value="'+esc(value)+'"></label>';
  const fields=type==='hourly'?(r.tripTiming?.endedAt?'':'<label>Estimated time (HH:MM)<input name="minutes" type="text" placeholder="01:30" maxlength="7" pattern="[0-9]{1,4}:[0-5][0-9]" title="Enter hours and minutes, for example 01:30" required value="'+estimateText(r.minutes)+'"></label>'):type==='rideshare'?numeric('appFare','Rideshare app fare ($)',q.appFare,100000):numeric('miles','Total distance (miles)',r.miles,10000);
  return '<form class="ride-method-editor" data-edit-ride-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Customer name<input name="customer" maxlength="100" value="'+esc(r.customer||'')+'"></label><label>Email<input name="email" type="email" maxlength="150" value="'+esc(r.email||'')+'"></label><label>Phone<input name="phone" type="tel" maxlength="40" value="'+esc(r.phone||'')+'"></label><label>Pickup address or business name<input name="pickup" maxlength="200" required value="'+esc(r.pickup)+'"></label>'+(needsDropoff(r)?'':'<label>Drop-off address<input name="dropoff" maxlength="200" required value="'+esc(r.dropoff)+'"></label>')+fields+ '<label>'+(type==='rideshare'?'Discount (%)':'Surge/Discount (%)')+'<input name="adjustmentPercent" type="text" inputmode="text" pattern="[+\\-]?(?:[0-9]+(?:\\.[0-9]{1,2})?|\\.[0-9]{1,2})" title="Negative discount; positive surge applies only to mileage or hourly fares" value="'+esc(type==='rideshare'?Math.min(0,adjustmentPercent(q)):adjustmentPercent(q))+'"></label></div><p data-edit-total class="muted" aria-live="polite"></p><div class="ride-actions"><button type="button" class="secondary" data-edit-cancel>Cancel</button><button class="primary" type="submit">Save changes</button></div></form>';
 }
 function editCandidate(f,r){
  if(!f.checkValidity())return null;
  return reviseRide({...r,customer:f.elements.customer.value.trim(),email:f.elements.email.value.trim(),phone:f.elements.phone.value.trim()},{pickup:f.elements.pickup.value,dropoff:f.elements.dropoff?.value??r.dropoff,miles:Number(f.elements.miles?.value??r.miles),minutes:f.elements.minutes&&f.elements.minutes.value!==estimateText(r.minutes)?estimateMinutes(f.elements.minutes.value):r.minutes,extras:r.quote.extra,appFare:f.elements.appFare?Number(f.elements.appFare.value):undefined,adjustmentPercent:Number(f.elements.adjustmentPercent.value||0)},getRates());
 }
 function updateRideEditor(f,r){
  const next=editCandidate(f,r);f.querySelector('[data-edit-total]').textContent=next?'Updated fare: '+money(next.quote.total)+' · '+fareChargeRows(next.quote).map(([label,value])=>label+' '+value).join(' · ')+(r.quote.fareType==='rideshare'&&Number(f.elements.adjustmentPercent.value)>0?' · Positive surge ignored for rideshare':''):'Enter valid fare details.';
 }
 function methodEditor(r){
  const q=r.quote,opts=[['saved','Current · '+methodName(q)],...methodOptions(),...(receiptReady(r)?splitOptions():[])];
  return '<form class="ride-method-editor" data-method-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Payment method<select name="method" required>'+opts.map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join('')+'</select></label><label hidden>Cash paid ($)<input name="splitCash" type="number" min=".01" step=".01" inputmode="decimal" placeholder="0.00" value="'+esc(q.splitCash||'')+'"></label><label data-custom-method hidden>Payment method name<input name="customMethod" maxlength="60" value="'+esc(q.customMethod||'')+'" placeholder="e.g. Zelle, debit card"></label><label data-custom-fee-type hidden>Transaction Processing Fee type<select name="customFeeType"><option value="fixed"'+(q.customFeeType==='percent'?'':' selected')+'>Fixed amount ($)</option><option value="percent"'+(q.customFeeType==='percent'?' selected':'')+'>Percentage (%)</option></select></label><label data-custom-fee hidden>Transaction Processing Fee<input name="customFeeValue" type="number" inputmode="decimal" min="0" max="100000" step=".01" value="'+esc(q.customFeeValue??0)+'"></label></div><p class="muted" data-method-total aria-live="polite"></p><div class="ride-actions"><button type="button" class="secondary" data-method-cancel>Cancel</button><button type="submit" class="primary">Save payment method</button></div></form>';
 }
 function editedQuote(editor,r){
  const method=editor.elements.method.value;
  if(method==='saved')return r.quote;
  const fee=editor.elements.customFeeValue;
  if(method==='custom'&&!fee.validity.valid)return null;
  return chargeMethod(r.quote,method,editor.elements.customMethod.value,editor.elements.customFeeType.value,Number(fee.value||0),editor.elements.splitCash.valueAsNumber);
 }
 function updateMethodEditor(editor,r){
  syncCustom(editor.elements.method,editor.querySelector('[data-custom-method]'),editor.elements.customMethod);
  syncFeeControls(editor.elements.method,editor.querySelector('[data-custom-fee-type]'),editor.elements.customFeeType,editor.querySelector('[data-custom-fee]'),editor.elements.customFeeValue);
  syncSplit(editor.elements.method.value,editor.elements.splitCash,r.quote);
  const q=editedQuote(editor,r);
  editor.querySelector('[data-method-total]').textContent=q?'New total: '+money(q.total)+(adjustmentRows(q).length?' · '+adjustmentRows(q).map(([name,value])=>name+' '+value).join(' · '):''):editor.elements.method.value.startsWith('split:')?'Enter cash above zero and below '+money(tripCents(r.quote)/100)+'.':'Select a payment method.';
 }
 const nowTripTime=()=>new Date(Math.floor(Date.now()/1000)*1000).toISOString();
 const fromLocalDateTime=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toISOString():null};
 function timingStatus(r){
  if(!timingAvailable(r))return '';
  const t=r.tripTiming,d=travelTimeDetails(r.pricingRates,r.miles,t);
  if(fixedTrip(r)){
   if(!t)return '<div class="ride-trip-status">Ready to start</div>';
   if(t.endedAt)return '<div class="ride-trip-status"><strong>Trip completed</strong><span>'+esc(receiptTripTime(t.startedAt))+' – '+esc(receiptTripTime(t.endedAt))+'</span></div>';
  }
  if(r.quote.fareType==='hourly'){
   if(!t)return '<div class="ride-trip-status">Ready to start · Final fare uses actual trip time.</div>';
   if(t.endedAt)return '<div class="ride-trip-status"><strong>Trip completed · '+minutesText(r.minutes)+' actual</strong><span>'+esc(receiptTripTime(t.startedAt))+' – '+esc(receiptTripTime(t.endedAt))+'</span></div>';
  }
  if(d)return '<div class="ride-trip-status"><strong>Trip completed</strong><span>'+esc(minutesText(d.elapsed))+' actual · '+esc(minutesText(d.included))+' included</span><span>'+esc(minutesText(d.excess))+' additional · '+money(d.charge)+'</span></div>';
  if(t?.startedAt)return '<div class="ride-trip-status"><strong>Trip in progress</strong><span>Started '+esc(new Date(t.startedAt).toLocaleString())+'</span></div>';
  return '<div class="ride-trip-status"><strong>Ready to start</strong><span>'+esc(minutesText(r.miles*r.pricingRates.travelTime.includedMinutesPerMile))+' included · '+money(r.pricingRates.travelTime.ratePerMinute)+'/extra min</span></div>';
 }
 function timingActions(r){
  if(!timingAvailable(r))return '';
  const t=r.tripTiming;
  if((r.dropoffAtEnd||r.quote.fareType==='hourly')&&!t?.endedAt)return t?'<button class="primary" type="button" data-ride="complete-trip">Complete Trip</button>':'<button class="primary" type="button" data-ride="start-trip">Start Trip</button>';
  return (!t?'<button class="primary" type="button" data-ride="start-trip">Start Trip</button>':!t.endedAt?'<button class="primary" type="button" data-ride="complete-trip">Complete Trip</button>':'')+'<button class="secondary" type="button" data-ride="edit-times">'+(t?'Edit times':'Enter times')+'</button>';
 }
 function dropoffForm(r){
  if(!needsDropoff(r)||!r.tripTiming?.endedAt)return '';
  return '<form class="ride-method-editor" data-dropoff-id="'+esc(r.id)+'"><label>Drop-off address<input name="dropoff" required maxlength="200" autocomplete="off" placeholder="Enter destination"></label><div class="ride-actions"><button class="primary" type="submit">Save drop-off</button></div></form>';
 }
 function timingEditor(r){
  const t=r.tripTiming||{};
  return '<form class="ride-method-editor" data-trip-id="'+esc(r.id)+'" hidden><div class="ride-grid"><label>Trip start<input type="datetime-local" name="tripStart" step="1" required value="'+esc(localDateTime(t.startedAt))+'"></label><label>Trip completion<input type="datetime-local" name="tripEnd" step="1" '+(t.endedAt?'required ':'')+'value="'+esc(localDateTime(t.endedAt))+'"></label></div><p class="muted">'+(t.endedAt?'Save to recalculate the fare.':'Leave completion empty if the ride is still in progress.')+'</p><div class="ride-actions"><button type="button" class="secondary" data-trip-cancel>Cancel</button><button type="submit" class="primary">Save times</button></div></form>';
 }
 const chargeDialog=el('rideCharges'),chargeForm=el('rideChargeForm'),chargeRows=el('chargeRows');
 let chargeRide=null,editing=-1;
 function resetCharge(){
  editing=-1;chargeForm.reset();el('chargeSubmit').textContent='Add charge';
  el('chargeCancel').hidden=true;el('chargeError').textContent='';
 }
 function renderCharges(r){
  chargeRide=r;resetCharge();
  el('chargeSum').textContent=money(r.quote.extra);
  el('chargeFare').textContent=(r.quote.fareType==='hourly'&&!r.tripTiming.endedAt?'Estimated fare · ':'Fare · ')+money(r.quote.total);
  chargeRows.innerHTML=chargeItems(r).map((item,i)=>'<div class="charge-line"><span>'+esc(item.description)+'</span><strong>'+money(item.amount)+'</strong><button class="secondary" type="button" data-change="'+i+'">Edit</button><button class="secondary" type="button" data-remove="'+i+'">Delete</button></div>').join('');
 }
 function storeCharges(items){
  const current=(data.privateRides||[]).find(x=>x.id===chargeRide.id);
  const error=el('chargeError');
  if(!current||JSON.stringify(current)!==JSON.stringify(chargeRide)){
   error.textContent='This ride changed. Close and reopen Extra charges.';return;
  }
  const next=replaceCharges(current,items);
  if(!next){error.textContent='Check the amount. Total extra charges cannot exceed $100,000.';return}
  const pending=Array.from(list.querySelectorAll('[data-dropoff-id]')).map(f=>[f.dataset.dropoffId,f.elements.dropoff.value]);
  if(!savePatch({privateRides:data.privateRides.map(r=>r.id===next.id?next:r)})){
   error.textContent='Unable to save changes. Check your save status.';return;
  }
  for(const f of list.querySelectorAll('[data-dropoff-id]'))f.elements.dropoff.value=pending.find(([id])=>id===f.dataset.dropoffId)?.[1]||'';
  renderCharges(next);
 }
 chargeForm.onsubmit=e=>{
  e.preventDefault();
  const description=el('chargeDescription').value.trim(),amount=el('chargeAmount').valueAsNumber;
  if(!description){el('chargeError').textContent='Enter a description.';el('chargeDescription').focus();return}
  const items=chargeItems(chargeRide).slice();
  items[editing<0?items.length:editing]={description,amount};
  storeCharges(items);
 };
 el('chargeCancel').onclick=resetCharge;
 el('chargeDone').onclick=()=>chargeDialog.close();
 chargeRows.onclick=e=>{
  const button=e.target.closest('button');if(!button)return;
  const items=chargeItems(chargeRide).slice();
  if(button.hasAttribute('data-change')){
   editing=Number(button.dataset.change);
   el('chargeDescription').value=items[editing].description;
   el('chargeAmount').value=items[editing].amount.toFixed(2);
   el('chargeSubmit').textContent='Save changes';el('chargeCancel').hidden=false;
   el('chargeError').textContent='';el('chargeDescription').focus();
  }else if(button.hasAttribute('data-remove')){
   if(editing>=0){el('chargeError').textContent='Save or cancel the edit first.';return}
   if(button.textContent==='Delete'){button.textContent='Confirm';return}
   items.splice(Number(button.dataset.remove),1);storeCharges(items);
  }
 };
 function updateHistory(){
  const records=Array.isArray(data.privateRides)?data.privateRides:[];
  const key=JSON.stringify(records);if(key===lastHistoryKey)return;lastHistoryKey=key;
  if(groupDialog.open)groupDialog.close();
  list.innerHTML=records.length?[...records].reverse().map(r=>'<article class="ride-record"><div class="ride-record-head"><strong>'+esc(r.customer||'Private ride')+'</strong><strong>'+(r.quote.fareType==='hourly'&&timingAvailable(r)?(r.tripTiming?.endedAt?'Final fare · ':'Estimate · '):'')+money(r.quote.total)+'</strong></div><p class="muted">'+esc(r.date)+' · '+esc(fareTypes[r.quote.fareType]||'Mileage')+' · '+(r.quote.fareType==='hourly'?esc(r.minutes)+' min · ':r.quote.fareType==='rideshare'?'':esc(r.miles)+' mi · ')+esc(methodName(r.quote))+'</p><p><strong>Pickup:</strong> '+esc(r.pickup)+'</p>'+(r.dropoff?'<p><strong>Drop-off:</strong> '+esc(r.dropoff)+'</p>':'')+timingStatus(r)+dropoffForm(r)+'<div class="ride-actions" data-id="'+esc(r.id)+'">'+timingActions(r)+(r.tripTiming?.startedAt&&editableRide(r)?'<button type="button" class="secondary charge-total" data-ride="charges">Extra charges · '+money(r.quote.extra)+'</button>':'')+(editableRide(r)?'<button class="secondary" type="button" data-ride="edit">Edit ride</button><button class="secondary" type="button" data-ride="method">Payment method</button>':'')+(receiptReady(r)?'<button class="primary" type="button" data-ride="pdf">Receipt PDF</button><button class="secondary" type="button" data-ride="share">Share</button><button class="secondary" type="button" data-ride="email">Email</button><button class="secondary" type="button" data-ride="sms">Text</button>':'')+'<button class="secondary" type="button" data-ride="delete">Delete</button></div>'+(editableRide(r)?rideEditor(r)+methodEditor(r):'')+(timingAvailable(r)?timingEditor(r):'')+'</article>').join(''):'<p class="muted">No rides saved yet.</p>';

 }
 function populateRates(r){
   for(const k of rateKeys.filter(k=>k!=='minute'))rates.elements[k].value=r?.[k]??'';
   rates.elements.hourlyRate.value=r?.hourlyRate??'';
   const travel=r?.travelTime??DEFAULT_TRAVEL_TIME;
   rates.elements.travelEnabled.checked=travel.enabled;
   rates.elements.includedMinutesPerMile.value=travel.includedMinutesPerMile;
   rates.elements.travelRatePerMinute.value=travel.ratePerMinute;
   rates.elements.defaultAdjustment.value=r?.defaultAdjustment??-(r?.defaultDiscount||0);
   const brackets=r?.mileageBrackets;
   rates.elements.firstLimit.value=brackets?brackets.firstLimit===null?"Unlimited":brackets.firstLimit:10;
   rates.elements.secondLimit.value=brackets?brackets.secondLimit===null?"Unlimited":brackets.secondLimit:30;
   rates.elements.secondRate.value=brackets?.secondRate??r?.mile??'';
   rates.elements.thirdRate.value=brackets?.thirdRate??r?.mile??'';
   updateMileageLabels(true);
   rates.elements.identityMode.value=r?.identityMode||(r?.business?'company':'driver');
   rates.elements.business.value=r?.business||'';
   rates.elements.driver.value=r?.driver||'';
   syncIdentity();
   methodList.replaceChildren();methodsFor(r).forEach(methodRow);
 }
 function refresh(){
  if(lastData!==data){lastData=data;lastRateKey=null;lastHistoryKey=null;clearBooking();quoteForm.reset()}
  const r=getRates(),key=JSON.stringify(r||null);
  if(key!==lastRateKey){
   lastRateKey=key;lastHistoryKey=null;
   const select=el('ridePaymentMethod'),prior=select.value;
   select.replaceChildren(new Option('Select method',''),...methodOptions().map(([v,label])=>new Option(label,v)));
   select.value=Array.from(select.options).some(o=>o.value===prior)?prior:'';
   el('rideAdjustmentValue').defaultValue=r?.defaultAdjustment??-(r?.defaultDiscount||0);el('rideAdjustmentValue').value=r?.defaultAdjustment??-(r?.defaultDiscount||0);
  }
  updateQuote();updateHistory();
 }
 function savePatch(patch){
  if(!canWrite())return false;
  const old=Object.fromEntries(Object.keys(patch).map(k=>[k,data[k]]));
  Object.assign(data,patch);
  if(persist())return true;
  Object.assign(data,old);refresh();return false;
 }
 function syncIdentity(){
  const company=rates.elements.identityMode.value==='company';
  el('rideCompanyWrap').hidden=!company;rates.elements.business.disabled=!company;rates.elements.business.required=company;
 }
 const limitFields=[{field:rates.elements.firstLimit,slider:el('rideFirstSlider'),cap:40},{field:rates.elements.secondLimit,slider:el('rideSecondSlider'),cap:100}];
 function updateMileageLabels(adjustFollowing=false){
  const [first,second]=limitFields;
  const a=parseMileageLimit(first.field.value,first.cap);
  let b=parseMileageLimit(second.field.value,second.cap);
  first.field.setCustomValidity(a===undefined?'Enter a distance from 0 to 40, or Unlimited.':'');
  if(a===undefined)return false;
  first.field.value=a===null?'Unlimited':a;
  first.slider.value=a===null?41:Math.round(a);
  first.slider.setAttribute('aria-valuetext',a===null?'Unlimited':a+' miles');
  const tier2=a!==null;
  el('rideTier2').hidden=!tier2;second.field.disabled=!tier2;second.slider.disabled=!tier2;
  rates.elements.secondRate.disabled=!tier2;
  if(tier2&&adjustFollowing&&b!==undefined&&b!==null)b=followingMileageLimit(a,b);
  const secondValid=!tier2||b!==undefined&&(b===null||b>a);
  second.field.setCustomValidity(secondValid?'':'Enter a distance greater than '+a+' miles, or Unlimited.');
  if(tier2){
   el('rideSecondMileageFrom').textContent='Over '+a+' mi';
   second.slider.min=Math.floor(a)+1;
   if(secondValid){
    second.field.value=b===null?'Unlimited':b;
    second.slider.value=b===null?101:Math.max(Number(second.slider.min),Math.round(b));
    second.slider.setAttribute('aria-valuetext',b===null?'Unlimited':b+' miles');
   }
  }
  const tier3=tier2&&secondValid&&b!==null;
  el('rideTier3').hidden=!tier3;rates.elements.thirdRate.disabled=!tier3;
  if(tier3)el('rideThirdMileageFrom').textContent='Over '+b+' mi';
  return secondValid;
 }
 for(const [i,{field,slider}] of limitFields.entries()){
  field.addEventListener('focus',()=>field.select());
  field.addEventListener('input',()=>field.setCustomValidity(''));
  field.addEventListener('change',()=>updateMileageLabels(i===0));
  field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();updateMileageLabels(i===0);field.reportValidity();field.blur()}});
  slider.addEventListener('input',()=>{field.value=slider.value;updateMileageLabels(i===0)});
 }
 const rateTabs=[el('rideMileageTab'),el('rideHourlyTab')];
 const ratePanels=rateTabs.map(tab=>el(tab.getAttribute('aria-controls')));
 function selectRateTab(index){
  el('rideRateScroll').scrollTop=0;
  rateTabs.forEach((tab,i)=>{
   tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;
   ratePanels[i].hidden=i!==index;
  });
 }
 rateTabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>selectRateTab(i));
  tab.addEventListener('keydown',e=>{
   const next=e.key==='Home'?0:e.key==='End'?1:['ArrowLeft','ArrowRight'].includes(e.key)?1-i:null;
   if(next!==null){e.preventDefault();selectRateTab(next);rateTabs[next].focus()}
  });
 });
 // Keep every setting in the same form. Reveal the first invalid field's tab
 // before native validation attempts to focus it, including on a hidden tab.
 let revealingInvalid=false;
 rates.addEventListener('invalid',e=>{
  if(revealingInvalid)return;
  revealingInvalid=true;queueMicrotask(()=>{revealingInvalid=false});
  const index=ratePanels.findIndex(p=>p.contains(e.target));
  if(index!==-1)selectRateTab(index);
 },true);
 el('rideOpenRates').onclick=()=>{
  if(rateDialog.open)return;
  populateRates(getRates());
  selectRateTab(el('rideFareType').value==='hourly'?1:0);
  rateDialog.showModal();
  el('rideRateScroll').scrollTop=0;
 };
 el('rideCloseRates').onclick=el('rideCancelRates').onclick=()=>rateDialog.close();
 rates.addEventListener('change',e=>{if(e.target.name==='identityMode')syncIdentity()});
 rates.addEventListener('submit',e=>{
  e.preventDefault();if(!canWrite())return;
  const limitsValid=updateMileageLabels();if(!rates.reportValidity()||!limitsValid)return;
  const r={...Object.fromEntries(rateKeys.filter(k=>k!=='minute').map(k=>[k,Number(rates.elements[k].value)])),minute:0};
  if(rates.elements.hourlyRate.value!=='')r.hourlyRate=Number(rates.elements.hourlyRate.value);
  r.travelTime={enabled:rates.elements.travelEnabled.checked,includedMinutesPerMile:Number(rates.elements.includedMinutesPerMile.value),ratePerMinute:Number(rates.elements.travelRatePerMinute.value)};
  if(!validTravelTime(r.travelTime))return;
  r.defaultAdjustment=Number(rates.elements.defaultAdjustment.value||0);
  if(!validAdjustment(r.defaultAdjustment)){notifyDebt('Surge/Discount must be a valid percentage of -100% or higher.','error');return}
  if(!rateKeys.every(k=>valid(r[k])))return;
  const a=parseMileageLimit(rates.elements.firstLimit.value,40),b=a===null?null:parseMileageLimit(rates.elements.secondLimit.value,100);
  const readRate=(field,fallback)=>field.value.trim()!==''&&valid(Number(field.value))?Number(field.value):fallback;
  const y=readRate(rates.elements.secondRate,r.mile),z=readRate(rates.elements.thirdRate,y);
  r.mileageBrackets={progressive:true,firstLimit:a,secondLimit:b,secondRate:y,thirdRate:z};
  if(mileageRate(r,1)===null){selectRateTab(0);notifyDebt('Enter increasing mileage limits and rates that stay the same or decrease in each bracket.','error');return}
  r.business=rates.elements.business.value.trim();
  r.identityMode=rates.elements.identityMode.value;r.driver=rates.elements.driver.value.trim();
  if(!r.driver||r.identityMode==='company'&&!r.business){notifyDebt('Enter the driver name and company name if applicable.','error');return}
  r.paymentMethods=readMethods();if(!r.paymentMethods)return;
  if(savePatch({rideRates:r})){clearBooking();rateDialog.close()}
 });
 quoteForm.addEventListener('input',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('change',()=>{clearBooking();updateQuote()});
 quoteForm.addEventListener('submit',e=>{
  e.preventDefault();const q=currentQuote();if(!q||!canWrite())return;
  accepted=q;form.reset();fillReturningCustomers();form.elements.date.value=billISO(new Date());el('rideStartNow').hidden=false;booking.hidden=false;
  el('rideAcceptedAmount').innerHTML='<span>'+(q.quote.fareType==='hourly'?'Estimated fare':'Agreed fare')+' · '+esc(methodName(q.quote))+'</span><strong>'+money(q.quote.total)+'</strong>';
  booking.scrollIntoView({block:'nearest',behavior:'smooth'});form.elements.pickup.focus({preventScroll:true});
 });
 el('rideCancel').onclick=clearBooking;
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!accepted||!canWrite()||!form.reportValidity())return;
  const values=Object.fromEntries(['pickup','date','customer','email','phone'].map(k=>[k,form.elements[k].value.trim()]));
  if(!values.pickup||!billDateValid(values.date)){notifyDebt('Enter valid ride details.','error');return}
  const id='R-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
  const bookingRecord={...accepted,...values,id,dropoff:'',dropoffAtEnd:true,requiresTripCompletion:true};
  const startNow=e.submitter===el('rideStartNow');
  const r=startNow?updateTripTiming(bookingRecord,nowTripTime()):bookingRecord;
  if(!r)return;
  if(savePatch({privateRides:[...(data.privateRides||[]),r]})){clearBooking();quoteForm.reset();updateQuote();if(timingAvailable(r))list.firstElementChild?.scrollIntoView({block:'nearest',behavior:'smooth'})}
 });
 const groupDialog=el('multiDialog'),customerPicker=el('rideCustomerPicker'),groupCustomer=el('multiCustomer'),groupMethod=el('multiMethod'),tripList=el('multiTrips');
 const customerLabel=r=>[r.customer,r.email,r.phone].filter(Boolean).join(' · ');
 function customerChoices(records){
  return [...new Map(records.filter(customerKey).map(r=>[customerKey(r),r])).values()].sort((a,b)=>a.customer.localeCompare(b.customer));
 }
 function fillReturningCustomers(){
  const choices=customerChoices(data.privateRides||[]);
  el('returnRideCustomer').hidden=!choices.length;
  customerPicker.replaceChildren(new Option('New customer',''),...choices.map(r=>new Option(customerLabel(r),customerKey(r))));
 }
 customerPicker.onchange=()=>{
  const r=customerPicker.value&&(data.privateRides||[]).find(t=>customerKey(t)===customerPicker.value);
  for(const k of ['customer','email','phone'])form.elements[k].value=r?.[k]||'';
 };
 function selectedTrips(){
  const ids=new Set([...tripList.querySelectorAll('input:checked')].map(i=>i.value));
  return (data.privateRides||[]).filter(r=>ids.has(r.id)&&customerKey(r)===groupCustomer.value&&groupEligible(r)).sort(tripOrder);
 }
 function groupSummary(){
  const trips=selectedTrips(),fare=combinedFare(trips),cash=el('multiCash');
  const due=!!fare?.base;
  groupMethod.parentElement.hidden=groupMethod.disabled=!due;
  if(!due){groupMethod.value='';cash.value=''}
  syncSplit(groupMethod.value,cash,fare);
  const quote=due?chargeMethod(fare,groupMethod.value,'','fixed',0,cash.valueAsNumber):fare;
  const n=trips.length;
  const rows=fare?paymentSummary(fare,quote):[];
  if(fare)rows[0][0]=n+' trips · Fare + extras';
  if(!quote)rows.push([fare?groupMethod.value.startsWith('split:')?'Enter cash above zero and below '+money(fare.base):'Choose a payment method':'Select at least two trips','']);
  el('multiSummary').innerHTML=rows.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('');
  el('multiPdf').disabled=!quote;
  el('multiAll').textContent=n&&n===tripList.childElementCount?'Clear all':'Select all';
  if(!quote)return null;
  const {business,identityMode,driver,customer}=trips[0];
  return {business,identityMode,driver,customer,trips,quote,format:el('multiFormat').value,includeAddresses:el('multiAddresses').checked,id:'Multi-'+Date.now().toString(36).toUpperCase()};
 }
 function showGroupTrips(){
  el('multiCash').value=groupMethod.value='';
  const from=el('multiFrom').value,to=el('multiThrough').value;
  const trips=(data.privateRides||[]).filter(t=>groupEligible(t)&&customerKey(t)===groupCustomer.value&&(!from||t.date>=from)&&(!to||t.date<=to)).sort(tripOrder);
  tripList.innerHTML=trips.map(t=>'<label><input type="checkbox" value="'+esc(t.id)+'"><span>'+esc(t.date)+'<small>'+esc(t.pickup)+' → '+esc(t.dropoff)+'</small><small>'+esc(t.id)+' · '+esc(settled(t)?'Paid · '+receiptMethod(t):'Unpaid')+'</small></span><strong>'+money(lineCents(t)/100)+'</strong></label>').join('');
  if(!trips.length)tripList.textContent=!groupCustomer.value?'Complete trips with the same customer name and contact details. You can add a name using Edit ride.':from&&to&&from>to?'Choose an end date on or after the start date.':'No completed trips in this date range.';
  el('multiAll').disabled=!trips.length;groupSummary();
 }
 el('multiFormat').onchange=()=>{
  el('multiAddressOption').hidden=el('multiFormat').value!=='compact';
  el('multiAddresses').checked=false;
 };
 el('multiOpen').onclick=()=>{
  el('multiFormat').onchange();
  const choices=customerChoices((data.privateRides||[]).filter(groupEligible));
  groupCustomer.replaceChildren(...choices.map(t=>new Option(customerLabel(t),customerKey(t))));
  groupMethod.replaceChildren(new Option('Select payment method',''),...methodsFor(getRates()).map(m=>new Option(m.name+(m.kind==='cash'?' · Nearest dollar':m.fee?' · '+(m.kind==='percent'?m.fee+'%':money(m.fee)):''),m.id)),...splitOptions().map(([id,label])=>new Option(label,id)));
  el('multiCash').value='';
  el('multiFrom').value=el('multiThrough').value='';
  showGroupTrips();groupDialog.showModal();groupDialog.querySelector('.multiBody').scrollTop=0;
 };
 el('multiClose').onclick=()=>groupDialog.close();
 el('multiAll').onclick=()=>{
  const checked=!!tripList.querySelector('input:not(:checked)');
  tripList.querySelectorAll('input').forEach(i=>i.checked=checked);groupSummary();
 };
 groupCustomer.onchange=el('multiFrom').onchange=el('multiThrough').onchange=showGroupTrips;
 tripList.onchange=groupMethod.onchange=el('multiCash').oninput=groupSummary;
 el('multiPdf').onclick=()=>{
  const receipt=groupSummary();if(!receipt)return;
  if(typeof presentReceipt==='function'){
   const pages=receiptLayout(receipt);presentReceipt('pdf',receipt,pages,pdf(receipt));
  }else download(receipt);
 };
 function onMethodChange(e){
  const rideForm=e.target.closest('[data-edit-ride-id]');
  if(rideForm){const r=(data.privateRides||[]).find(x=>x.id===rideForm.dataset.editRideId);if(editableRide(r))updateRideEditor(rideForm,r);return}
  const editor=e.target.closest('[data-method-id]');if(!editor)return;
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(editableRide(r))updateMethodEditor(editor,r);
 }
 list.addEventListener('input',onMethodChange);
 list.addEventListener('change',onMethodChange);
 function saveTripTimes(r,start,end){
  const next=updateTripTiming(r,start,end);
  if(!next){notifyDebt('Enter valid trip times. Choose an end time after the start.','error');return false}
  return savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)});
 }
 list.addEventListener('submit',e=>{
  const destination=e.target.closest('[data-dropoff-id]');
  if(destination){
   e.preventDefault();
   const r=(data.privateRides||[]).find(x=>x.id===destination.dataset.dropoffId);
   if(!r||!canWrite())return;
   const field=destination.elements.dropoff,next=setDropoff(r,field.value);
   if(!next){field.focus();notifyDebt('Enter a drop-off address.','error');return}
   savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)});return;
  }
  const tripForm=e.target.closest('[data-trip-id]');
  if(tripForm){
   e.preventDefault();const r=(data.privateRides||[]).find(x=>x.id===tripForm.dataset.tripId);
   if(!timingAvailable(r)||!canWrite()||!tripForm.reportValidity())return;
   const start=fromLocalDateTime(tripForm.elements.tripStart.value),rawEnd=tripForm.elements.tripEnd.value,end=rawEnd?fromLocalDateTime(rawEnd):null;
   if(!start||rawEnd&&!end){notifyDebt('Enter valid trip times.','error');return}
   saveTripTimes(r,start,end);return;
  }
  const rideForm=e.target.closest('[data-edit-ride-id]');
  if(rideForm){
   e.preventDefault();const r=(data.privateRides||[]).find(x=>x.id===rideForm.dataset.editRideId);
   if(!editableRide(r)||!canWrite()||!rideForm.reportValidity())return;
   const next=editCandidate(rideForm,r);if(!next){notifyDebt('Enter valid ride details and rates.','error');return}
   if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?next:x)}))rideForm.hidden=true;
   return;
  }
  const editor=e.target.closest('[data-method-id]');if(!editor)return;e.preventDefault();
  const r=(data.privateRides||[]).find(r=>r.id===editor.dataset.methodId);
  if(!editableRide(r)||!canWrite()||!editor.reportValidity())return;
  const quote=editedQuote(editor,r);if(!validPayable(quote))return;
  if(savePatch({privateRides:data.privateRides.map(x=>x.id===r.id?{...x,quote}:x)}))editor.hidden=true;
 });
 list.addEventListener('click',async e=>{
  if(e.target.closest('[data-trip-cancel]')){const f=e.target.closest('[data-trip-id]');f.reset();f.hidden=true;return}
  if(e.target.closest('[data-edit-cancel]')){const f=e.target.closest('[data-edit-ride-id]');f.reset();f.hidden=true;return}
  if(e.target.closest('[data-method-cancel]')){const f=e.target.closest('[data-method-id]');f.reset();f.hidden=true;return}
  const b=e.target.closest('[data-ride]');if(!b)return;
  const r=(data.privateRides||[]).find(r=>r.id===b.parentElement.dataset.id);if(!r)return;
  const action=b.dataset.ride;
  if(action==='charges'&&r.tripTiming?.startedAt&&editableRide(r)&&canWrite()){
   renderCharges(r);chargeDialog.showModal();return;
  }
  if(['start-trip','complete-trip','edit-times'].includes(action)){
   if(!canWrite()||!timingAvailable(r))return;
   if(action==='start-trip'&&!r.tripTiming)saveTripTimes(r,nowTripTime(),null);
   if(action==='complete-trip'&&tripInProgress(r)&&saveTripTimes(r,r.tripTiming.startedAt,nowTripTime())){
    Array.from(list.querySelectorAll('[data-dropoff-id]')).find(f=>f.dataset.dropoffId===r.id)?.elements.dropoff.focus();
   }
   if(action==='edit-times'){const f=b.closest('.ride-record').querySelector('[data-trip-id]');f.hidden=false;f.elements.tripStart.focus()}
   return;
  }
  if(!receiptReady(r)&&['pdf','share','email','sms'].includes(action))return;
  if(action==='edit'&&editableRide(r)&&canWrite()){
   const f=b.closest('.ride-record').querySelector('[data-edit-ride-id]');f.hidden=false;updateRideEditor(f,r);(f.elements.dropoff||f.elements.pickup).focus();return;
  }
  if(action==='method'&&editableRide(r)&&canWrite()){
   const editor=b.closest('.ride-record').querySelector('[data-method-id]');editor.hidden=false;updateMethodEditor(editor,r);editor.elements.method.focus();return;
  }
  if(action==='delete'&&canWrite()&&await ask('Delete this ride?')){
   savePatch({privateRides:data.privateRides.filter(x=>x.id!==r.id)});
   }else if(['pdf','share','email','sms'].includes(action)){
   try{
    const pages=receiptLayout(r);
    presentReceipt(action,r,pages,buildPdf(pages));
   }catch{notifyDebt('Could not generate this receipt. Please check the ride details.')}
  }
 });
 window.renderPrivateRides=refresh;refresh();
})();

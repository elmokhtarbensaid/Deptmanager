/* Restored Phone Bill Manager personal statement. Read-only projection of PFM records. */
(()=>{
'use strict';
const api=window.phoneLines, cents=n=>Math.round(Number(n)*100), dollars=n=>n/100;
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const deviceLabel=l=>l.deviceName||'';
const active=()=>document.documentElement.dataset.appAccess==='open';
function personLines(s,id){
 const historical=new Set(api.monthRows(s).flatMap(({m})=>m.charges.filter(r=>r.personId===id).map(r=>r.lineId)));
 return api.config(s).lines.filter(l=>historical.has(l.id)||api.ownerAt(l,billISO(new Date()))===id).map(l=>({id:l.id,number:l.label,userName:l.userName,deviceName:api.lineDeviceName(l)}));
}
function buildModel(s,id,selected=null,options={},asOf=billISO(new Date())){
 const owner=api.people(s).find(p=>p.id===id);
 if(!owner)throw Error('Select a person.');
 const allLines=personLines(s,id),lines=allLines.filter(l=>!selected||selected.includes(l.id));
 if(!lines.length)throw Error('Select at least one phone line.');
 const owners=[owner],p={name:owner.name},full=lines.length===allLines.length,partial=!full||!!options.ms;
 const alloc=[];
 for(const {m} of api.monthRows(s)){
  if(m.month+'-01'>asOf)continue;
  for(const l of allLines){
   const charges=m.charges.filter(r=>r.personId===id&&r.lineId===l.id);
   if(!charges.length)continue;
   const items=[];
   if(m.detail){
    const base=m.detail.baseRows,indices=new Set(base.map((r,i)=>r.personId===id&&r.lineId===l.id?i:-1).filter(i=>i>=0));
    items.push({title:'Monthly line charge (as recorded)',amount:dollars(api.total(base.filter((r,i)=>indices.has(i))))});
    for(const adjustment of m.detail.shared){
     const amount=api.allocateShared(adjustment,base).filter(a=>indices.has(Number(a.id.slice(1)))).reduce((n,a)=>n+a.amount,0);
     if(amount)items.push({title:adjustment.title,amount:dollars(amount)});
    }
   }else items.push({title:'Monthly line charge (as recorded)',amount:dollars(api.total(charges))});
   alloc.push({lineId:l.id,month:m.month,billed:dollars(api.total(charges)),paid:0,balance:0,items,applied:[]});
  }
 }
 const receipts=api.payments(s).filter(x=>x.r.phonePersonId===id&&x.r.date<=asOf).map(({r})=>({date:r.date,amount:r.amount,description:r.phoneNote||''})).sort((a,b)=>a.date.localeCompare(b.date));
 // Old app allocation order: signed billing credits first; then payments by date;
 // oldest charges first, with line order as saved. This is display-only.
 const sources=[...alloc.filter(a=>a.billed<0).map(a=>({date:a.month,credit:true,left:-cents(a.billed)})),...receipts.map(r=>({...r,credit:false,left:cents(r.amount)}))];
 let cursor=0;
 for(const a of alloc){
  let remaining=Math.max(0,cents(a.billed));
  while(remaining&&cursor<sources.length){
   const t=sources[cursor],use=Math.min(remaining,t.left);
   if(use)a.applied.push({date:t.date,credit:t.credit,amount:dollars(use),description:t.description||''});
   remaining-=use;t.left-=use;if(!t.left)cursor++;
  }
  a.balance=dollars(remaining);a.paid=dollars(Math.max(0,cents(a.billed))-remaining);
 }
 const chosen=alloc.filter(a=>lines.some(l=>l.id===a.lineId)&&(!options.ms||options.ms.includes(a.month)));
 const sum=k=>dollars(chosen.reduce((n,a)=>n+cents(a[k]),0));
 const charges=dollars(chosen.reduce((n,a)=>n+Math.max(0,cents(a.billed)),0)),credits=dollars(chosen.reduce((n,a)=>n+Math.max(0,-cents(a.billed)),0));
 const payments=partial?dollars(chosen.flatMap(a=>a.applied).filter(t=>!t.credit).reduce((n,t)=>n+cents(t.amount),0)):dollars(receipts.reduce((n,t)=>n+cents(t.amount),0));
 const netBalance=partial?sum('balance'):dollars(cents(charges)-cents(credits)-cents(payments));
 return {owners,p,lines,full,partial,alloc:chosen,history:chosen,sum,charges,credits,receipts,payments,netBalance};
}
function protect(d){
 const observer=new MutationObserver(()=>{if(!active()&&d.open)d.close()});
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 d.addEventListener('close',()=>observer.disconnect(),{once:true});
}
function chooseStatement(){
 if(!active())return;
 const d=document.createElement('dialog');d.className='phone-statement-config';
 const check=(n,v,label)=>'<label class="statement-check"><input type="checkbox" name="'+n+'" value="'+esc(v)+'"><span>'+esc(label)+'</span></label>';
 const people=api.people(data).filter(p=>personLines(data,p.id).length);
 const months=api.recordedMonths(data).filter(m=>m+"-01"<=billISO(new Date()));
 if(!people.length){alert('Add a phone line before creating a statement.');return}
 d.innerHTML='<form><h3>Configure Statement</h3><div class="phone-statement-person-head"><strong>People &amp; phone lines</strong><button type="button" class="secondary" data-all>Select all</button></div><div class="phone-statement-people">'+people.map(p=>'<fieldset>'+check('person',p.id,p.name)+personLines(data,p.id).map(l=>check('line',l.id,[l.number,l.userName,deviceLabel(l)].filter(Boolean).join(' · '))).join('')+'</fieldset>').join('')+'</div><label>Billing period<select name="period"><option value="all">All available months</option><option value="latest">Latest billing month</option><option value="custom">Select specific months</option></select></label><div data-months hidden>'+months.map(m=>check('month',m,billMonthLabel(m))).join('')+'</div><strong>Include in statement</strong>'+check('section','payments','Payment dates and amounts')+check('section','status','Payment status and outstanding amounts')+check('section','summary','Statement summary')+'<label>Statement type<select name="detail"><option value="summary">Summary Statement</option><option value="detailed">Detailed Statement</option></select></label><label>Statement format<select name="mode"><option value="combined">One combined statement</option><option value="line">Separate statement for each phone line</option></select></label><div class="phone-actions"><button type="button" class="secondary" data-cancel>Cancel</button><button class="primary" type="submit">Preview Statement</button></div></form>';
 document.body.append(d);const f=d.querySelector('form'),q=n=>[...f.querySelectorAll('[name="'+n+'"]')],lines=q('line'),persons=q('person');q('section').forEach(x=>x.checked=true);q('month').forEach(x=>x.checked=true);
 const all=f.querySelector('[data-all]'),group=()=>lines.find(x=>x.checked)?.closest('fieldset')||null;
 const refresh=()=>{const g=group();persons.forEach(x=>{const field=x.closest('fieldset'),ls=[...field.querySelectorAll('[name="line"]')];field.disabled=!!g&&field!==g;x.checked=ls.length>0&&ls.every(l=>l.checked);x.indeterminate=ls.some(l=>l.checked)&&!x.checked});const eligible=g?lines.filter(x=>x.closest('fieldset')===g):[];all.disabled=!g;all.textContent=eligible.length&&eligible.every(x=>x.checked)?'Clear all':'Select all'};
 persons.forEach(x=>x.onchange=()=>{x.closest('fieldset').querySelectorAll('[name="line"]').forEach(l=>l.checked=x.checked);refresh()});lines.forEach(x=>x.onchange=refresh);all.onclick=()=>{const g=group();if(!g)return;const eligible=lines.filter(x=>x.closest('fieldset')===g),v=!eligible.every(x=>x.checked);eligible.forEach(x=>x.checked=v);refresh()};refresh();
 f.elements.period.onchange=()=>f.querySelector('[data-months]').hidden=f.elements.period.value!=='custom';f.querySelector('[data-cancel]').onclick=()=>d.close();d.onclose=()=>d.remove();
 f.onsubmit=e=>{e.preventDefault();if(!active())return;const g=group(),ids=lines.filter(x=>x.checked).map(x=>x.value),id=g?.querySelector('[name="person"]').value,period=f.elements.period.value,ms=period==='all'?null:period==='latest'?api.monthRows(data).map(x=>x.m.month).filter(m=>m+'-01'<=billISO(new Date())).slice(-1):q('month').filter(x=>x.checked).map(x=>x.value),sections=q('section').filter(x=>x.checked).map(x=>x.value);
 if(!id||!ids.length||ms&&!ms.length){alert('Select at least one phone line and billing month.');return}
 const options={ms,sections,detailed:f.elements.detail.value==='detailed'},jobs=f.elements.mode.value==='line'?ids.map(l=>[l]):[ids];
 d.close();const run=()=>{if(!active())return;const selected=jobs.shift();if(selected)exportStatement(id,selected,jobs.length?run:null,options).catch(err=>alert(err.message))};run()};
 d.showModal();protect(d);
}
async function exportStatement(id,selected,next,options={}){
 const {owners,p,lines,full,partial,alloc,history,sum,charges,credits,receipts,payments,netBalance}=buildModel(data,id,selected,options);
 const sections=options.sections||['payments','status','summary'],showPayments=sections.includes('payments'),showStatus=sections.includes('status'),showSummary=sections.includes('summary');
 const month=m=>new Date(m+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
 const billed=n=>n<0?"+"+money(-n):money(n);
 const dialog=document.createElement("dialog");dialog.classList.add("statement-print-dialog","phone-legacy-statement");dialog.style.cssText="position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100%;max-height:none;box-sizing:border-box;background:white;color:#222;border:0;padding:0;overflow:auto";
 const bar=document.createElement("div");bar.classList.add("statement-print-toolbar");bar.style.cssText="position:sticky;top:0;background:white;padding:calc(12px + env(safe-area-inset-top)) 16px 12px;display:flex;gap:10px;z-index:1;border-bottom:1px solid #ddd";
 const back=document.createElement("button"),share=document.createElement("button"),save=document.createElement("button");back.textContent="Back";share.textContent="Share PDF";save.textContent="Save PDF";bar.style.flexWrap="wrap";bar.append(back,save,share);if(next){const b=document.createElement("button");b.textContent="Next statement";b.onclick=()=>{dialog.close();next();};bar.append(b);}
 const body=document.createElement("div");body.style.cssText="padding:20px 16px calc(24px + env(safe-area-inset-bottom));font:14px system-ui,sans-serif";
 const fmt=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
 const columns=lines.map(l=>({id:l.id,number:l.number,note:[l.userName,deviceLabel(l)].filter(Boolean).join(' · ')}));for(const o of owners)if(alloc.some(a=>a.lineId==="account:"+o.id&&cents(a.billed)))columns.push({id:"account:"+o.id,number:"Account",note:o.name});
 const statementMonths=[...new Set([...history.filter(h=>cents(h.billed)||cents(h.paid)||cents(h.balance)).map(h=>h.month),...(options.ms||[]),...alloc.filter(a=>cents(a.billed)).map(a=>a.month),...(!partial?receipts.map(t=>String(t.date||"").slice(0,7)):[])])].sort();const rows=statementMonths.map(m=>({month:m,receipts:!showPayments?[]:partial?alloc.filter(a=>a.month===m).flatMap(a=>a.applied||[]):receipts.filter(t=>String(t.date||"").slice(0,7)===m),cells:columns.map(l=>{const a=alloc.find(x=>x.month===m&&x.lineId===l.id);return {billed:a?.billed||0,paid:a?.paid||0,balance:a?.balance||0};})}));
 const summary=[["Total billed",fmt((cents(charges)-cents(credits))/100)],[partial?"Net settled":"Total paid",fmt(partial?sum("billed")-sum("balance"):payments)],[netBalance<0?"Available credit":netBalance===0?"Paid in full":"Remaining balance",fmt(Math.abs(netBalance))]];
 body.classList.add("statement-print-pages");body.style.cssText="padding:8px 0 calc(16px + env(safe-area-inset-bottom));background:#eee";
 const printStyle=document.createElement("style");printStyle.textContent=`@media print { @page { size: letter portrait; margin: 0; } html,body { margin:0!important; padding:0!important; width:auto!important; height:auto!important; overflow:visible!important; background:white!important; } body > :not(.statement-print-dialog) { display:none!important; } .statement-print-dialog { position:static!important; inset:auto!important; display:block!important; margin:0!important; padding:0!important; width:100%!important; height:auto!important; max-height:none!important; max-width:none!important; overflow:visible!important; border:0!important; box-shadow:none!important; } .statement-print-dialog::backdrop { display:none!important; } .statement-print-toolbar { display:none!important; } .statement-print-pages { padding:0!important; margin:0!important; background:white!important; } .statement-print-pages > svg { display:block!important; width:8.5in!important; height:11in!important; max-width:none!important; margin:0!important; break-inside:avoid; break-after:page; print-color-adjust:exact; -webkit-print-color-adjust:exact; } .statement-print-pages > svg:last-child { break-after:auto; } }`;dialog.append(printStyle,bar,body);document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove());back.onclick=()=>dialog.close();dialog.showModal();protect(dialog);
 const logo=new Image();logo.src='finance-icon-180-v120.png?v=129';let logoHex='';try{await logo.decode();const cv=document.createElement('canvas');cv.width=cv.height=96;const ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,96,96);ctx.drawImage(logo,0,0,96,96);const rgba=ctx.getImageData(0,0,96,96).data;for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)logoHex+=rgba[i+j].toString(16).padStart(2,'0');}catch(e){console.warn('Statement logo unavailable',e);}
 // Build a self-contained, paginated PDF using standard PDF fonts.
 function makePDF(){
 const clean=s=>String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7e]/g,"-").replace(/[\\()]/g,"\\$&");
 const pages=[],visualPages=[];let cmds=[],visual=[],y=0;const pageLimit=12,rowHeight=24,red="0.73 0.11 0.11",gray="0.42 0.42 0.42",ink="0.12 0.12 0.12",balanceColor=netBalance>0?red:"0.09 0.44 0.27";
 const width=(s,size,bold)=>{const widths={" ":278,"$":556,",":278,".":278,"-":333,":":278,"I":278,"i":222,"l":222,"m":833,"w":722,"M":833,"W":944};return [...String(s)].reduce((n,ch)=>n+(widths[ch]||(/[0-9]/.test(ch)?556:/[A-Z]/.test(ch)?667:556)),0)*size/1000;};
 const put=(s,x,yy,size=11,bold=false,color=ink,right=false)=>{const t=String(s);visual.push({type:"text",s:t,x,y:792-yy,size,bold,color,right});cmds.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+color+" rg 1 0 0 1 "+(right?x-width(t,size,bold):x)+" "+yy+" Tm ("+clean(t)+") Tj ET");};
 const line=(x1,y1,x2,y2,color="0.86 0.86 0.86",w=.6)=>{visual.push({type:"line",x1,x2,y1:792-y1,y2:792-y2,color,w});cmds.push(color+" RG "+w+" w "+x1+" "+y1+" m "+x2+" "+y2+" l S");};
 const rect=(x,yy,w,h,color)=>{visual.push({type:"rect",x,y:792-yy-h,w,h,color});cmds.push(color+" rg "+x+" "+yy+" "+w+" "+h+" re f");};
 const roundedRect=(x,yy,w,h,color,r=9,outline=false)=>{visual.push({type:"rect",x,y:792-yy-h,w,h,color,r,outline});const k=r*.55228475,X=x+w,Y=yy+h;cmds.push(color+(outline?" RG .7 w ":" rg ")+(x+r)+" "+yy+" m "+(X-r)+" "+yy+" l "+(X-r+k)+" "+yy+" "+X+" "+(yy+r-k)+" "+X+" "+(yy+r)+" c "+X+" "+(Y-r)+" l "+X+" "+(Y-r+k)+" "+(X-r+k)+" "+Y+" "+(X-r)+" "+Y+" c "+(x+r)+" "+Y+" l "+(x+r-k)+" "+Y+" "+x+" "+(Y-r+k)+" "+x+" "+(Y-r)+" c "+x+" "+(yy+r)+" l "+x+" "+(yy+r-k)+" "+(x+r-k)+" "+yy+" "+(x+r)+" "+yy+" c h "+(outline?"S":"f"));};
 const header=()=>{
 if(logoHex){visual.push({type:"image",x:48,y:25,w:28,h:28});cmds.push("q 28 0 0 28 48 739 cm BI /W 96 /H 96 /CS /RGB /BPC 8 /F /AHx ID "+logoHex+"> EI Q");}
 put("Phone Bill Manager",84,755,16,true,ink);put(options.detailed?"Detailed personal billing statement":"Personal billing statement",84,742,9,false,gray);put("ISSUED ON",564,757,8,false,gray,true);put(new Date().toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}),564,742,10,true,ink,true);line(48,729,564,729,ink,1);
 if(options.detailed&&pages.length){y=705;return;}
 put("BILLED TO",48,710,8,false,gray);put(p.name,48,690,19,true);roundedRect(384,650,180,67,netBalance>0?"0.99 0.94 0.94":"0.94 0.97 0.94",7);roundedRect(384,650,180,67,netBalance>0?"0.94 0.81 0.81":"0.81 0.90 0.81",7,true);const centered=(s,yy,size,bold,color)=>put(s,474-width(s,size,bold)/2,yy,size,bold,color);centered(netBalance<0?"AVAILABLE CREDIT":partial?"SELECTED OUTSTANDING":"OUTSTANDING BALANCE",697,8,true,balanceColor);centered(fmt(Math.abs(netBalance)),670,24,true,balanceColor);
 let yy=675;for(const l of lines){const s=[l.number,l.userName,deviceLabel(l)].filter(Boolean).join(" - ");let shown=s;while(width(shown,8,false)>322&&shown.length>1)shown=shown.slice(0,-1);put(shown===s?s:shown.slice(0,-3)+"...",48,yy,8,false,gray);yy-=12;}y=Math.min(630,yy-8);put(options.detailed?"Itemized billing history":"Billing history",48,y,11,true);y-=20;};
 const finish=()=>{pages.push(cmds);visualPages.push(visual);cmds=[];visual=[];};
 const green="0.09 0.44 0.27",pale="0.99 0.94 0.94",head="0.94 0.93 0.90";
 const groups=[];for(let i=0;i<columns.length;i+=3)groups.push(columns.slice(i,i+3));if(!groups.length)groups.push([]);
 const num=n=>Number(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 const rowSize=r=>Math.max(r.cells.some(a=>cents(a.balance)>0)?40:25,r.receipts.length*12+9);
 const chunks=[];let chunkRows=[],used=0;for(const r of rows){for(let i=0;i<Math.max(1,r.receipts.length);i+=24){const part={...r,receipts:r.receipts.slice(i,i+24),continuation:i>0,cells:i>0?r.cells.map(()=>({billed:0,paid:0,balance:0})):r.cells};const h=rowSize(part);if(chunkRows.length>=12||used+h>Math.max(160,Math.min(380,425-lines.length*12))){chunks.push(chunkRows);chunkRows=[];used=0;}chunkRows.push(part);used+=h;}}if(chunkRows.length||!chunks.length)chunks.push(chunkRows);
 if(options.detailed){
 let step=13,font=9,x=48,w=516;
 const ensure=h=>{if(y-h<45){finish();header();}};
 const entry=(label,amount,bold=false)=>{const words=String(label).split(/\s+/),parts=[];let s="";for(const word of words){if(s&&width(s+" "+word,font,bold)>w-76){parts.push(s);s="";}s+=(s?" ":"")+word;while(width(s,font,bold)>w-76){let n=s.length;while(n>1&&width(s.slice(0,n),font,bold)>w-76)n--;parts.push(s.slice(0,n));s=s.slice(n);}}if(s||!parts.length)parts.push(s);for(let i=0;i<parts.length;i++){ensure(step);put(parts[i],x+5,y,font,bold);if(i===0&&amount!==null)put(fmt(amount),x+w-5,y,font,bold,amount<0?green:ink,true);y-=step;}};
 const section=(s)=>{ensure(30);y-=3;rect(x,y-4,w,15,head);put(s,x+5,y,9,true);y-=18;};
 header();
 if(!pages.length){put("Combined line charges are shown as recorded; named adjustments are itemized.",48,y,8,false,gray);y-=16;}
 for(let ri=0;ri<rows.length;ri++){
 const row=rows[ri];
 if(ri>0){ensure(48);y-=8;line(48,y,564,y);y-=12;}
 section(month(row.month));
 for(const a of alloc.filter(a=>a.month===row.month)){
 const l=lines.find(l=>l.id===a.lineId);
 const items=a.items;
 if(!items.some(x=>cents(x.amount))&&!cents(a.billed)&&!cents(a.paid)&&!cents(a.balance))continue;
 ensure(30);entry(l?[l.number,l.userName,deviceLabel(l)].filter(Boolean).
join(" - "):"Account-level adjustments",null,true);
 for(const x of items)if(cents(x.amount))entry(x.title||"Recorded charge",x.amount);
 const diff=cents(a.billed)-items.reduce((s,x)=>s+cents(x.amount),0);if(diff)entry("Unitemized recorded difference",diff/100);
 entry("Net billed",a.billed,true);y-=3;
 }
 entry("Month net billed",row.cells.reduce((s,a)=>s+cents(a.billed),0)/100,true);
 if(showPayments&&row.receipts.length){entry(partial?"Payments and credits applied":"Payments received",null,true);for(const t of row.receipts)entry((t.credit?"Billing credit applied ":"Payment ")+String(t.date||"")+(t.description?" - "+t.description:""),-Math.abs(t.amount));}
 }
 if(showSummary||!rows.length){ensure(110);y-=10;line(48,y,564,y);y-=12;section("Statement summary");const finalSummary=[["Total billed",summary[0][1]],[partial?"Total covered (net)":"Total paid",summary[1][1]],[netBalance<0?"Available credit":"Remaining balance",fmt(Math.abs(netBalance))]];for(const [k,v] of finalSummary){put(k,54,y,11,true);put(v,558,y,11,true,k===finalSummary[2][0]?balanceColor:ink,true);y-=20;}}finish();
 }else for(const chunk of chunks){for(let g=0;g<groups.length;g++){const cols=groups[g],lastGroup=g===groups.length-1;header();const paymentLabel=t=>{const dt=new Date(String(t.date||"").slice(0,10)+"T00:00:00Z");return t.credit?"Credit "+t.date:Number.isNaN(dt.getTime())?String(t.date||""):dt.toLocaleDateString("en-US",{month:"short",day:"2-digit",timeZone:"UTC"});},pw=lastGroup&&showPayments?Math.max(88,width(partial?"Payments applied":"Payments received",8,true)+14,...chunk.flatMap(r=>r.receipts.map(t=>width(paymentLabel(t),8,false)+width(num(t.amount),8,true)+22))):0,mw=65,bw=57,w=(516-mw-bw-pw)/Math.max(1,cols.length),right=i=>48+mw+bw+w*(i+1)-6,br=48+mw+bw-6,tableTop=y+15;
 roundedRect(48,y-14,516,29,head,6);rect(48,y-14,516,15,head);put("Month",54,y-3,8,true);cols.forEach((l,i)=>{put(l.number,right(i),y+3,8,true,ink,true);put(String(l.note).slice(0,Math.max(18,Math.floor((w-10)/3.8))),right(i),y-8,7.5,false,gray,true);});put(lastGroup?"Billed":"Subtotal",br,y-3,8,true,ink,true);if(lastGroup&&showPayments)put(partial?"Payments applied":"Payments received",564-pw+7,y-3,8,true);y-=14;
 const totals=r=>{const cs=lastGroup?r.cells:cols.map(l=>r.cells[columns.indexOf(l)]);return {billed:cs.reduce((s,a)=>s+cents(a.billed),0)/100,balance:cs.reduce((s,a)=>s+cents(a.balance),0)/100};};
 for(const r of chunk){const cells=cols.map(l=>r.cells[columns.indexOf(l)]),total=totals(r),rh=rowSize(r),bottom=y-rh,center=y-rh/2;put(new Date(r.month+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"short",year:"numeric",timeZone:"UTC"})+(r.continuation?" *":""),54,center-3,8,false);
 cells.forEach((a,i)=>{const x=right(i),due=showStatus&&cents(a.balance)>0;if(r.continuation)return;if(due){rect(48+mw+bw+w*i,bottom,w,rh,pale);put(num(a.billed),x,center+9,9,true,ink,true);const s=num(a.balance)+" due",sw=width(s,7.5,true)+8;roundedRect(x-sw,center-7,sw,11,"0.97 0.86 0.86",5);put(s,x-4,center-4,7.5,true,red,true);if(cents(a.paid)>0)put(num(a.paid)+" settled",x,center-15,7.5,false,green,true);}else{put(num(a.billed),x,center-3,9,true,ink,true);if(showStatus&&cents(a.billed)!==0){const cx=48+mw+bw+w*i+5;line(cx,center,cx+2,center-2,green,1);line(cx+2,center-2,cx+6,center+3,green,1);}}});
 if(!r.continuation){put(num(total.billed),br,center-3,9,true,ink,true);}if(lastGroup&&showPayments){if(!r.receipts.length)put("-",564-pw+7,center-3,8,false,gray);r.receipts.forEach((t,j)=>{const dt=new Date(String(t.date||"").slice(0,10)+"T00:00:00Z"),label=Number.isNaN(dt.getTime())?String(t.date||""):dt.toLocaleDateString("en-US",{month:"short",day:"2-digit",timeZone:"UTC"}),yy=center+(r.receipts.length-1)*6-j*12-3;put(t.credit?"Credit "+t.date:label,564-pw+7,yy,8,false,gray);put(num(t.amount),558,yy,8,true,green,true);});}line(48,bottom,564,bottom);y=bottom;}
 y-=15;roundedRect(48,y-9,516,24,head,6);rect(48,y+3,516,12,head);put("Total",54,y,9,true);cols.forEach((l,i)=>put(num(chunk.reduce((s,r)=>s+cents(r.cells[columns.indexOf(l)].billed),0)/100),right(i),y,9,true,ink,true));put(num(chunk.reduce((s,r)=>s+cents(totals(r).billed),0)/100),br,y,9,true,ink,true);if(lastGroup&&showPayments)put(num(chunk.reduce((s,r)=>s+r.receipts.reduce((n,t)=>n+cents(t.amount),0),0)/100),558,y,8,true,green,true);roundedRect(48,y-9,516,tableTop-y+9,"0.85 0.85 0.83",6,true);y-=23;
 line(49,y+2,51,y,green,1);line(51,y,55,y+5,green,1);put("Settled in full     Negative amounts are credits     All amounts in USD",59,y,8,false,gray);y-=14;put(partial?"Credits allocated first, then dated payments, to oldest charges.":"Payments and billing credits applied to oldest charges first.",48,y,8,false,gray);y-=12;
 if(showSummary&&chunk===chunks[chunks.length-1]&&lastGroup){if(y<125){finish();header();}const sx=300,ex=564;y-=12;summary.slice(0,2).forEach(([k,v])=>{put(k,sx,y,11,false,ink);put(v,ex,y,11,false,ink,true);y-=19;});line(sx,y+8,ex,y+8,gray,0.7);y-=10;put(summary[2][0],sx,y,13,true,balanceColor);put(summary[2][1],ex,y,17,true,balanceColor,true);}finish();}}
 for(let i=0;i<pages.length;i++){cmds=pages[i];visual=visualPages[i];put("Page "+(i+1)+" of "+pages.length,564,24,9,false,gray,true);pages[i]=cmds.join("\n");}
 const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids ["+pages.map((_,i)=>(5+i*2)+" 0 R").join(" ")+"] /Count "+pages.length+" >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
 pages.forEach((s,i)=>{objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(6+i*2)+" 0 R >>","<< /Length "+s.length+" >>\nstream\n"+s+"\nendstream");});
 let pdf="%PDF-1.4\n",offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+o+"\nendobj\n";});const xref=pdf.length;pdf+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 for(const page of visualPages){const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 612 792");svg.setAttribute("role","img");svg.setAttribute("aria-label","Bill statement page");svg.style.cssText="display:block;width:100%;max-width:816px;height:auto;margin:0 auto 8px;background:white";for(const item of page){const el=document.createElementNS(ns,item.type);const color="rgb("+(item.color||"0 0 0").split(" ").map(n=>Math.round(Number(n)*255)).join(",")+")";const attrs=item.type==="image"?{x:item.x,y:item.y,width:item.w,height:item.h,href:logo.currentSrc||logo.src}:item.type==="rect"?{x:item.x,y:item.y,width:item.w,height:item.h,rx:item.r||0,fill:item.outline?"none":color,stroke:item.outline?color:"none","stroke-width":.7}:item.type==="line"?{x1:item.x1,x2:item.x2,y1:item.y1,y2:item.y2,stroke:color,"stroke-width":item.w}:{x:item.x,y:item.y,"font-family":"Helvetica, Arial, sans-serif","font-size":item.size,"font-weight":item.bold?"bold":"normal","text-anchor":item.right?"end":"start",fill:color};for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(item.type==="text")el.textContent=item.s;svg.append(el);}body.append(svg);}
 return new File([pdf],(options.detailed?"Detailed-Bill-":"Bill-")+p.name.replace(/[^a-zA-Z0-9_-]/g,"-")+(partial?"-"+lines.map(l=>l.number.replace(/\D/g,"")).join("-"):"")+".pdf",{type:"application/pdf"});
 }
 if(!dialog.open||!active())return;let file;try{file=makePDF();}catch(e){console.error("Statement rendering failed",e);body.textContent="Unable to render statement. Please return to the dashboard and try again.";share.disabled=true;save.disabled=true;return;}save.onclick=()=>{if(!active())return;const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};share.onclick=async()=>{if(!active())return;try{if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"Bill statement"});return;}const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){if(e.name!=="AbortError")alert("Unable to share PDF. Please try again.");}};
 return file;
}
window.phoneStatement={buildModel,personLines,chooseStatement,...(window.PFM_TEST_MODE?{exportStatement}:{})};
})();

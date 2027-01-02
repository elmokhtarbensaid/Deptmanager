// Three-page Daret group report, using the app's private, offline PDF encoder.
(function(root){
'use strict';
const reportLanguages={
 en:{locale:'en-US',report:'DARET  /  GROUP REPORT',generated:'Generated',order:'1. Payout order',contributions:'2. Monthly contributions',payouts:'3. Monthly payouts',number:'No.',participant:'Participant',scheduled:'Scheduled date',pool:'Monthly pool',paid:'Total paid',received:'Total received',total:'Total',pending:'Pending',footer:'Personal Finance Manager  ·  Daret records',page:i=>'Page '+i+' of 3',description:(n,a,p,c)=>n+' participants  ·  '+a+' per month  ·  Monthly pool '+p+' '+c,orderNote:'The agreed order is shown above. Every participant remains responsible for monthly contributions after receiving a payout.',contributionNote:'Amounts are allocated to the scheduled month; dates are actual recorded contribution dates. Advance payments may share a date across months. Amber = partial, dash = no recorded payment.',payoutNote:'Green = actual payout recorded with date. Amber = scheduled but not recorded; dash = not the recipient that month. Totals include recorded payouts only.',choose:'PDF language',generate:'Generate PDF',cancel:'Cancel',error:'Could not generate the PDF. Please try again.'},
 fr:{locale:'fr-FR',report:'DARET  /  RAPPORT DU GROUPE',generated:'Généré le',order:'1. Ordre des versements',contributions:'2. Cotisations mensuelles',payouts:'3. Versements mensuels',number:'N°',participant:'Participant',scheduled:'Date prévue',pool:'Cagnotte mensuelle',paid:'Total cotisé',received:'Total reçu',total:'Total',pending:'En attente',footer:'Gestion des finances personnelles  ·  Registre Daret',page:i=>'Page '+i+' sur 3',description:(n,a,p,c)=>n+' participants  ·  '+a+' par mois  ·  Cagnotte mensuelle '+p+' '+c,orderNote:'L’ordre convenu est indiqué ci-dessus. Chaque participant reste tenu de verser ses cotisations mensuelles après avoir reçu la cagnotte.',contributionNote:'Les montants sont affectés au mois prévu ; les dates sont celles des cotisations réellement enregistrées. Les paiements anticipés peuvent avoir la même date sur plusieurs mois. Orange = partiel, tiret = aucun paiement enregistré.',payoutNote:'Vert = versement enregistré avec sa date. Orange = prévu mais non enregistré ; tiret = non bénéficiaire ce mois-ci. Les totaux incluent uniquement les versements enregistrés.',choose:'Langue du PDF',generate:'Générer le PDF',cancel:'Annuler',error:'Impossible de générer le PDF. Réessayez.'},
 ar:{locale:'ar-MA',report:'دارت  /  تقرير المجموعة',generated:'تاريخ الإصدار',order:'1. ترتيب الاستلام',contributions:'2. المساهمات الشهرية',payouts:'3. المبالغ المستلمة شهرياً',number:'الرقم',participant:'المشارك',scheduled:'التاريخ المقرر',pool:'المجموع الشهري',paid:'إجمالي المدفوع',received:'إجمالي المستلم',total:'المجموع',pending:'في الانتظار',footer:'إدارة المالية الشخصية  ·  سجلات دارت',page:i=>'الصفحة '+i+' من 3',description:(n,a,p,c)=>n+' مشارك  ·  '+a+' شهرياً  ·  المجموع الشهري '+p+' '+c,orderNote:'الترتيب المتفق عليه موضح أعلاه. يظل كل مشارك ملزماً بدفع المساهمات الشهرية بعد استلام المبلغ.',contributionNote:'تُحتسب المبالغ ضمن الشهر المقرر، والتواريخ هي تواريخ دفع المساهمات المسجلة فعلياً. قد تحمل الدفعات المسبقة التاريخ نفسه لعدة أشهر. البرتقالي = دفعة جزئية، الشرطة = لا توجد دفعة مسجلة.',payoutNote:'الأخضر = مبلغ مستلم فعلياً مع تاريخ الاستلام. البرتقالي = مقرر ولم يُسجل بعد، الشرطة = ليس المستفيد لهذا الشهر. تشمل المجاميع المبالغ المستلمة المسجلة فقط.',choose:'لغة ملف PDF',generate:'إنشاء ملف PDF',cancel:'إلغاء',error:'تعذر إنشاء ملف PDF. يرجى المحاولة مرة أخرى.'}
};
const languageKey=language=>Object.hasOwn(reportLanguages,language)?language:'en';
function layout(group,D,renderer,generated,language='en'){
 D.validate([group]);
 const t=reportLanguages[languageKey(language)],rtl=t.locale==='ar-MA',g=group,{textWidth,wrap}=renderer,margin=24,ink='#20383b',muted='#51676a',teal='#165257',lineColor='#ccd9d9',light='#edf4f1',paidFill='#e5f3eb',partialFill='#fff3d9',stripe='#f7faf9';
 const members=g.order.map(id=>g.members.find(m=>m.id===id)),rounds=g.rounds.map((_,i)=>D.round(g,i)),count=members.length;
 const money=n=>new Intl.NumberFormat(t.locale,{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100).replace(/\u202f/g,'\u00a0');
 const month=d=>new Intl.DateTimeFormat(t.locale,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const actualDate=d=>t.locale==='en-US'?d:new Intl.DateTimeFormat(t.locale,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const subtitle=g.name+'  |  '+g.currency+'  |  '+month(rounds[0].due)+' – '+month(rounds[count-1].due);
 const description=t.description(count,money(g.amount),money(rounds[0].pot),g.currency);
 const pages=[],pageSizes=[];
 let page, W,H;
 const text=(s,x,top,size=9,bold=false,color=ink,align='left')=>page.push({type:'text',s:String(s),x:rtl?W-x:x,top,size,bold,color,align:rtl?(align==='right'?'left':'right'):align,direction:rtl?'rtl':'ltr'});
 const rect=(x,top,w,h,fill)=>page.push({type:'rect',x:rtl?W-x-w:x,top,w,h,fill});
 const line=(x,top,x2,color=lineColor)=>page.push({type:'line',x:rtl?W-x2:x,top,x2:rtl?W-x:x2,color});
 const vline=(x,y,y2)=>page.push({type:'path',points:[[rtl?W-x:x,y],[rtl?W-x:x,y2]],color:lineColor});
 function start(title,width,height){
  page=[];W=width;H=height;pages.push(page);pageSizes.push([W,H]);
  text(t.report,margin,23,10,true,teal);
  text(t.generated+' '+actualDate(generated),W-margin,23,8,false,muted,'right');
  text(title,margin,40,20,true,ink);
  let y=70;for(const l of wrap(subtitle,W-2*margin,10,true)){text(l,margin,y,10,true);y+=13}
  for(const l of wrap(description,W-2*margin,9)){text(l,margin,y,9,false,muted);y+=12}
  line(margin,y+4,W-margin,teal);return y+15;
 }
 function finish(i,note,y){
  for(const l of wrap(note,W-2*margin,8)){text(l,margin,y,8,false,muted);y+=11}
  line(margin,H-31,W-margin);
  text(t.footer,margin,H-23,8,false,muted);
  text(t.page(i),W-margin,H-23,8,false,muted,'right');
 }
 const minWidth=792,cellFont=8.5,dateFont=7.5,nameWidth=126,totalWidth=Math.max(68,textWidth(money(rounds[0].pot*count),cellFont,true)+14,textWidth(t.paid,8,true)+12,textWidth(t.received,8,true)+12);
 const columnMin=Math.max(60,textWidth(money(rounds[0].pot),cellFont,true)+10,textWidth(actualDate('2027-12-31'),dateFont)+10,...rounds.map(r=>textWidth(month(r.due),8.5,true)+12),textWidth(t.pending,8)+12);
 const matrixWidth=Math.max(minWidth,2*margin+nameWidth+totalWidth+count*columnMin);
 const monthWidth=(matrixWidth-2*margin-nameWidth-totalWidth)/count;
 const nameLines=members.map(m=>wrap(m.name,nameWidth-12,9,true));
 const heights=members.map((m,i)=>Math.max(31,nameLines[i].length*12+9));
 // Allocate real page space for all records even if the group is larger than letter paper.
 const headerLines=wrap(subtitle,matrixWidth-2*margin,10,true).length*13+wrap(description,matrixWidth-2*margin,9).length*12;
 const matrixHeight=Math.max(612,Math.ceil(70+headerLines+15+25+heights.reduce((a,n)=>a+n,0)+25+60+40));
 const orderNameWidth=minWidth-2*margin-42-132-116;
 const orderHeights=members.map(m=>Math.max(22,wrap(m.name,orderNameWidth-12,10,true).length*13+8));
 const orderHeaderLines=wrap(subtitle,minWidth-2*margin,10,true).length*13+wrap(description,minWidth-2*margin,9).length*12;
 const orderHeight=Math.max(612,Math.ceil(70+orderHeaderLines+15+25+orderHeights.reduce((a,n)=>a+n,0)+60+40));
 // Page 1 – agreed order, never alphabetically sorted.
 let y=start(t.order,minWidth,orderHeight);
 const orderWidths=[42,orderNameWidth,132,116];
 rect(margin,y,W-2*margin,24,teal);
 const hdr=[t.number,t.participant,t.scheduled,t.pool];
 let xx=margin;hdr.forEach((h,i)=>{text(h,xx+6,y+7,9,true,'#ffffff');xx+=orderWidths[i]});y+=24;
 members.forEach((m,i)=>{
  const h=orderHeights[i];if(i%2===0)rect(margin,y,W-2*margin,h,stripe);
  text(String(i+1),margin+6,y+6,10,true,teal);
  wrap(m.name,orderNameWidth-12,10,true).forEach((v,j)=>text(v,margin+42+6,y+5+j*13,10,true));
  text(actualDate(rounds[i].due),margin+42+orderNameWidth+6,y+6,10);
  text(money(rounds[i].pot),W-margin-6,y+6,10,true,ink,'right');
  line(margin,y+h,W-margin);y+=h;
 });
 finish(1,t.orderNote,y+15);
 // Pages 2 and 3 – same participants, month columns, actual dates and amounts.
 function matrix(kind){
  const contributions=kind==='contributions';
  let y=start(contributions?t.contributions:t.payouts,matrixWidth,matrixHeight);
  const tableStart=y;
  rect(margin,y,W-2*margin,24,teal);
  text(t.participant,margin+6,y+7,9,true,'#ffffff');
  rounds.forEach((r,i)=>text(month(r.due),margin+nameWidth+i*monthWidth+monthWidth-5,y+7,8.5,true,'#ffffff','right'));
  text(contributions?t.paid:t.received,W-margin-5,y+7,8,true,'#ffffff','right');y+=24;
  const monthTotals=Array(count).fill(0);
  members.forEach((m,rowIndex)=>{
   const h=heights[rowIndex];if(rowIndex%2===0)rect(margin,y,W-2*margin,h,stripe);
   nameLines[rowIndex].forEach((v,j)=>text(v,margin+6,y+6+j*12,9,true));let sum=0;
   rounds.forEach((r,i)=>{
    const raw=g.rounds[i],x=margin+nameWidth+i*monthWidth;
    const p=contributions?raw.payments.find(p=>p.member===m.id):null;
    const actual=contributions?p?.amount||0:raw.payout&&r.recipient.id===m.id?r.pot:0;
    const date=contributions?p?.date:actual?raw.payout:null;
    const scheduled=!contributions&&r.recipient.id===m.id;
    if(actual){rect(x+1,y+1,monthWidth-2,h-2,contributions&&actual<g.amount?partialFill:paidFill);text(money(actual),x+monthWidth-5,y+5,cellFont,true,ink,'right');text(actualDate(date),x+monthWidth-5,y+17,dateFont,false,muted,'right')}
    else if(scheduled){rect(x+1,y+1,monthWidth-2,h-2,partialFill);text(t.pending,x+monthWidth-5,y+10,8,false,muted,'right')}
    else text('—',x+monthWidth-5,y+10,9,false,muted,'right');
    sum+=actual;monthTotals[i]+=actual;
   });
   text(money(sum),W-margin-5,y+9,cellFont,true,ink,'right');line(margin,y+h,W-margin);y+=h;
  });
  rect(margin,y,W-2*margin,23,light);text(t.total,margin+6,y+7,9,true,teal);
  monthTotals.forEach((n,i)=>text(money(n),margin+nameWidth+(i+1)*monthWidth-5,y+7,cellFont,true,ink,'right'));
  text(money(monthTotals.reduce((a,n)=>a+n,0)),W-margin-5,y+7,cellFont,true,ink,'right');
  y+=23;
  for(let i=0;i<=count;i++)vline(margin+nameWidth+i*monthWidth,tableStart+24,y);
  finish(contributions?2:3,contributions?t.contributionNote:t.payoutNote,y+15);
 }
 matrix('contributions');matrix('payouts');
 return {pages,pageSizes};
}
const api={layout,reportLanguages};
if(typeof module==='object'&&module.exports){module.exports=api;return}
// The shared PDF font supports Latin text. For other scripts, use the device's
// Unicode font shaping and embed three high-resolution page images instead.
function canvasRenderer(){
 const ctx=document.createElement('canvas').getContext('2d');
 const font=(s,b)=>(b?'bold ':'')+s+'px Arial, sans-serif';
 const textWidth=(str,size,b)=>{ctx.font=font(size,b);return ctx.measureText(String(str)).width};
 const wrap=(value,width,size,bold=false)=>{
  const lines=[];for(const para of String(value).split('\n')){let line='';for(const word of para.split(/\s+/).filter(Boolean)){if(line&&textWidth(line+' '+word,size,bold)>width){lines.push(line);line=''}if(textWidth(word,size,bold)>width){let chunk='';for(const ch of Array.from(word)){if(chunk&&textWidth(chunk+ch,size,bold)>width){lines.push(chunk);chunk=''}chunk+=ch}line=chunk}else line+=(line?' ':'')+word}lines.push(line)}return lines.length?lines:[''];
 };
 return {font,textWidth,wrap};
}
function rasterPage(page,size,renderer){
 const [w,h]=size,scale=Math.min(2.5,Math.sqrt(10000000/(w*h)),8192/Math.max(w,h));
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
 const ctx=canvas.getContext('2d');ctx.scale(canvas.width/w,canvas.height/h);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);
 for(const op of page){
  if(op.type==='rect'){ctx.fillStyle=op.fill;ctx.fillRect(op.x,op.top,op.w,op.h)}
  else if(op.type==='line'||op.type==='path'){ctx.strokeStyle=op.color;ctx.lineWidth=.5;ctx.beginPath();const pts=op.type==='line'?[[op.x,op.top],[op.x2,op.top]]:op.points;pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke()}
  else if(op.type==='text'){ctx.font=renderer.font(op.size,op.bold);ctx.fillStyle=op.color;ctx.textAlign=op.align==='right'?'right':'left';ctx.direction=op.direction||'ltr';ctx.textBaseline='top';ctx.fillText(op.s,op.x,op.top)}
 }
 const raw=atob(canvas.toDataURL('image/jpeg',.96).split(',')[1]),parts=[];for(let i=0;i<raw.length;i+=4096){let chunk='';for(let j=i;j<Math.min(i+4096,raw.length);j++)chunk+=raw.charCodeAt(j).toString(16).padStart(2,'0');parts.push(chunk)}
 const image={width:canvas.width,height:canvas.height,hex:parts.join('')};canvas.width=canvas.height=1;return image;
}
function downloadReport(group,generated,language){
 const unicode=language==='ar'||[group.name,...group.members.map(m=>m.name)].some(s=>/[^ -~\u00a0-\u00ff]/u.test(s));
 const renderer=unicode?canvasRenderer():root.financeStatements;
 const report=layout(group,root.daret,renderer,generated,language);
 const images=unicode?report.pages.map((p,i)=>rasterPage(p,report.pageSizes[i],renderer)):null;
 const bytes=root.financeStatements.buildPdf(report.pages,null,report.pageSizes,images);
 const blob=new Blob([bytes],{type:'application/pdf'}),link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.href=url;link.download='Daret-'+group.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,80)+'-'+group.start+'-'+language+'.pdf';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// A fresh language choice for every export; it never changes the app's language.
function chooseLanguage(group,generated,currentLanguage='en'){
 const current=languageKey(currentLanguage),t=reportLanguages[current];
 const allowed=()=>!document.documentElement.hasAttribute('data-app-access')||document.documentElement.dataset.appAccess==='open';
 if(!allowed())return;const existing=document.getElementById('daretPdfLanguage');if(existing?.open)return;if(existing)existing.remove();
 const dialog=document.createElement('dialog');dialog.id='daretPdfLanguage';dialog.dir=current==='ar'?'rtl':'ltr';dialog.lang=current;dialog.setAttribute('aria-labelledby','daretPdfLanguageTitle');
 dialog.style.cssText='width:min(360px,calc(100vw - 32px));max-width:100%;padding:20px;border-radius:16px;box-sizing:border-box';
 const form=document.createElement('form');form.style.cssText='display:grid;gap:16px;margin:0';
 const title=document.createElement('h3');title.id='daretPdfLanguageTitle';title.textContent=t.choose;title.style.margin='0';
 const select=document.createElement('select');select.setAttribute('aria-label',t.choose);select.style.cssText='width:100%;min-height:44px';select.autofocus=true;
 for(const [key,name] of [['en','English'],['fr','Français'],['ar','العربية']]){const option=document.createElement('option');option.value=key;option.textContent=name;option.lang=key;select.append(option)}
 select.value=current;
 const error=document.createElement('p');error.hidden=true;error.setAttribute('role','alert');error.style.margin='0';
 const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end';
 const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent=t.cancel;cancel.onclick=()=>dismiss();
 const generate=document.createElement('button');generate.type='submit';generate.className='primary';generate.textContent=t.generate;
 actions.append(cancel,generate);form.append(title,select,error,actions);dialog.append(form);document.body.append(dialog);
 const cleanup=()=>{lockObserver.disconnect();dialog.remove()};
 function dismiss(){if(dialog.open)dialog.close();cleanup()}
 const lockObserver=new MutationObserver(()=>{if(!allowed())dismiss()});lockObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-access']});
 dialog.addEventListener('close',cleanup,{once:true});
 form.addEventListener('submit',e=>{e.preventDefault();if(!allowed()){dismiss();return}generate.disabled=true;try{downloadReport(group,generated,languageKey(select.value));dismiss()}catch{error.textContent=t.error;error.hidden=false;generate.disabled=false}});
 dialog.showModal();
}
root.daretPdf={...api,download:chooseLanguage};
})(globalThis);

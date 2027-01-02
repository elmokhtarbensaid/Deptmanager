// Three-page Daret group report, using the app's private, offline PDF encoder.
(function(root){
'use strict';
function layout(group,D,renderer,generated){
 D.validate([group]);
 const g=group,{textWidth,wrap}=renderer,margin=24,ink='#20383b',muted='#51676a',teal='#165257',lineColor='#ccd9d9',light='#edf4f1',paidFill='#e5f3eb',partialFill='#fff3d9',stripe='#f7faf9';
 const members=g.order.map(id=>g.members.find(m=>m.id===id)),rounds=g.rounds.map((_,i)=>D.round(g,i)),count=members.length;
 const money=n=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
 const month=d=>new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const subtitle=g.name+'  |  '+g.currency+'  |  '+month(rounds[0].due)+' – '+month(rounds[count-1].due);
 const description=count+' participants  ·  '+money(g.amount)+' per month  ·  Monthly pool '+money(rounds[0].pot)+' '+g.currency;
 const pages=[],pageSizes=[];
 let page, W,H;
 const text=(s,x,top,size=9,bold=false,color=ink,align='left')=>page.push({type:'text',s:String(s),x,top,size,bold,color,align});
 const rect=(x,top,w,h,fill)=>page.push({type:'rect',x,top,w,h,fill});
 const line=(x,top,x2,color=lineColor)=>page.push({type:'line',x,top,x2,color});
 const vline=(x,y,y2)=>page.push({type:'path',points:[[x,y],[x,y2]],color:lineColor});
 function start(title,width,height){
  page=[];W=width;H=height;pages.push(page);pageSizes.push([W,H]);
  text('DARET  /  GROUP REPORT',margin,23,10,true,teal);
  text('Generated '+generated,W-margin,23,8,false,muted,'right');
  text(title,margin,40,20,true,ink);
  let y=70;for(const l of wrap(subtitle,W-2*margin,10,true)){text(l,margin,y,10,true);y+=13}
  for(const l of wrap(description,W-2*margin,9)){text(l,margin,y,9,false,muted);y+=12}
  line(margin,y+4,W-margin,teal);return y+15;
 }
 function finish(i,note,y){
  for(const l of wrap(note,W-2*margin,8)){text(l,margin,y,8,false,muted);y+=11}
  line(margin,H-31,W-margin);
  text('Personal Finance Manager  ·  Daret records',margin,H-23,8,false,muted);
  text('Page '+i+' of 3',W-margin,H-23,8,false,muted,'right');
 }
 const minWidth=792,cellFont=8.5,dateFont=7.5,nameWidth=126,totalWidth=Math.max(68,textWidth(money(rounds[0].pot*count),cellFont,true)+14);
 const columnMin=Math.max(60,textWidth(money(rounds[0].pot),cellFont,true)+10,textWidth('2027-12-31',dateFont)+10);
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
 let y=start('1. Payout order',minWidth,orderHeight);
 const orderWidths=[42,orderNameWidth,132,116];
 rect(margin,y,W-2*margin,24,teal);
 const hdr=['No.','Participant','Scheduled date','Monthly pool'];
 let xx=margin;hdr.forEach((h,i)=>{text(h,xx+6,y+7,9,true,'#ffffff');xx+=orderWidths[i]});y+=24;
 members.forEach((m,i)=>{
  const h=orderHeights[i];if(i%2===0)rect(margin,y,W-2*margin,h,stripe);
  text(String(i+1),margin+6,y+6,10,true,teal);
  wrap(m.name,orderNameWidth-12,10,true).forEach((v,j)=>text(v,margin+42+6,y+5+j*13,10,true));
  text(rounds[i].due,margin+42+orderNameWidth+6,y+6,10);
  text(money(rounds[i].pot),W-margin-6,y+6,10,true,ink,'right');
  line(margin,y+h,W-margin);y+=h;
 });
 finish(1,'The agreed order is shown above. Every participant remains responsible for monthly contributions after receiving a payout.',y+15);
 // Pages 2 and 3 – same participants, month columns, actual dates and amounts.
 function matrix(kind){
  const contributions=kind==='contributions';
  let y=start(contributions?'2. Monthly contributions':'3. Monthly payouts',matrixWidth,matrixHeight);
  const tableStart=y;
  rect(margin,y,W-2*margin,24,teal);
  text('Participant',margin+6,y+7,9,true,'#ffffff');
  rounds.forEach((r,i)=>text(month(r.due),margin+nameWidth+i*monthWidth+monthWidth-5,y+7,8.5,true,'#ffffff','right'));
  text('Total '+(contributions?'paid':'received'),W-margin-5,y+7,8,true,'#ffffff','right');y+=24;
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
    if(actual){rect(x+1,y+1,monthWidth-2,h-2,contributions&&actual<g.amount?partialFill:paidFill);text(money(actual),x+monthWidth-5,y+5,cellFont,true,ink,'right');text(date,x+monthWidth-5,y+17,dateFont,false,muted,'right')}
    else if(scheduled){rect(x+1,y+1,monthWidth-2,h-2,partialFill);text('Pending',x+monthWidth-5,y+10,8,false,muted,'right')}
    else text('—',x+monthWidth-5,y+10,9,false,muted,'right');
    sum+=actual;monthTotals[i]+=actual;
   });
   text(money(sum),W-margin-5,y+9,cellFont,true,ink,'right');line(margin,y+h,W-margin);y+=h;
  });
  rect(margin,y,W-2*margin,23,light);text('Total',margin+6,y+7,9,true,teal);
  monthTotals.forEach((n,i)=>text(money(n),margin+nameWidth+(i+1)*monthWidth-5,y+7,cellFont,true,ink,'right'));
  text(money(monthTotals.reduce((a,n)=>a+n,0)),W-margin-5,y+7,cellFont,true,ink,'right');
  y+=23;
  for(let i=0;i<=count;i++)vline(margin+nameWidth+i*monthWidth,tableStart+24,y);
  finish(contributions?2:3,contributions?'Amounts are allocated to the scheduled month; dates are actual recorded contribution dates. Advance payments may share a date across months. Amber = partial, dash = no recorded payment.':'Green = actual payout recorded with date. Amber = scheduled but not recorded; dash = not the recipient that month. Totals include recorded payouts only.',y+15);
 }
 matrix('contributions');matrix('payouts');
 return {pages,pageSizes};
}
const api={layout};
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
  else if(op.type==='text'){ctx.font=renderer.font(op.size,op.bold);ctx.fillStyle=op.color;ctx.textAlign=op.align==='right'?'right':'left';ctx.textBaseline='top';ctx.fillText(op.s,op.x,op.top)}
 }
 const raw=atob(canvas.toDataURL('image/jpeg',.96).split(',')[1]),parts=[];for(let i=0;i<raw.length;i+=4096){let chunk='';for(let j=i;j<Math.min(i+4096,raw.length);j++)chunk+=raw.charCodeAt(j).toString(16).padStart(2,'0');parts.push(chunk)}
 const image={width:canvas.width,height:canvas.height,hex:parts.join('')};canvas.width=canvas.height=1;return image;
}
root.daretPdf={...api,download(group,generated){
 const unicode=[group.name,...group.members.map(m=>m.name)].some(s=>/[^ -~\u00a0-\u00ff]/u.test(s));
 const renderer=unicode?canvasRenderer():root.financeStatements;
 const report=layout(group,root.daret,renderer,generated);
 const images=unicode?report.pages.map((p,i)=>rasterPage(p,report.pageSizes[i],renderer)):null;
 const bytes=root.financeStatements.buildPdf(report.pages,null,report.pageSizes,images);
 const blob=new Blob([bytes],{type:'application/pdf'}),link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.href=url;link.download='Daret-'+group.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,80)+'-'+group.start+'.pdf';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}};
})(globalThis);

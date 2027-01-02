// Isolated PDF renderer from the finance statement module. No financial state or app initialization.
(()=>{'use strict';const W=612,H=792;
const winAnsi={8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
function printable(s){return Array.from(String(s??'').replace(/\r/g,'').replace(/\t/g,' '),c=>{const n=c.codePointAt(0);if(n===10||(n>=32&&n<=126)||(n>=160&&n<=255)||winAnsi[n])return c;return c.normalize('NFKD').replace(/[^\x20-\x7e]/g,'')||'?'}).join('')}
const fontWidths=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,278,556,278,278,278,278,278,278,278,278,278,278,278,556,278,556,556,278,278,278,278,278,278,278,278,278,278,278,278,556,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,278,611,278,278,278,278,278,278,278,278,278,278,278,611,278,611,611,278,278,278,278,278,278,278,278,278,278,278,278,611,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
function textWidth(s,size,bold=false){let w=0;for(const c of printable(s)){const cp=c.codePointAt(0),code=winAnsi[cp]||cp;w+=fontWidths[bold?1:0][code-32]||556}return w*size/1000}
function wrap(value,width,size,bold=false){
 const lines=[];
 for(const para of printable(value).split('\n')){
  let line='';for(const word of para.split(/\s+/).filter(Boolean)){
   if(line&&textWidth(line+' '+word,size,bold)>width){lines.push(line);line=''}
   if(textWidth(word,size,bold)>width){let chunk='';for(const ch of word){if(chunk&&textWidth(chunk+ch,size,bold)>width){lines.push(chunk);chunk=''}chunk+=ch}line=chunk}
   else line+=(line?' ':'')+word;
  }lines.push(line);
 }return lines.length?lines:[''];
}
const color=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
const n=v=>Number(v.toFixed(2));
function pdfString(s){return '('+Array.from(printable(s),c=>{const x=c.codePointAt(0),v=winAnsi[x]||x;if(v===40||v===41||v===92)return '\\'+String.fromCharCode(v);if(v<32||v>126)return '\\'+v.toString(8).padStart(3,'0');return c}).join('')+')'}
function buildPdf(pages,logo=null,pageSizes=null,pageImages=null){
 const objects=[null,'','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 let logoId=0;if(logo?.hex){logoId=objects.length;const stream=logo.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+logo.width+' /Height '+logo.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 const kids=[];
 for(const [pageIndex,page] of pages.entries()){
  const [pageW,pageH]=pageSizes?.[pageIndex]||[W,H];
  if(!Number.isFinite(pageW)||!Number.isFinite(pageH)||pageW<=0||pageH<=0||pageW>14400||pageH>14400)throw Error("Invalid PDF page dimensions.");
  let stream='',imageId=0;
  const image=pageImages?.[pageIndex];
  if(image?.hex){imageId=objects.length;const raster=image.hex+'>';objects.push('<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+raster.length+' >>\nstream\n'+raster+'\nendstream');stream='q '+n(pageW)+' 0 0 '+n(pageH)+' 0 0 cm /PageImage Do Q\n'}
  for(const op of imageId?[]:page){
   if(op.type==='rect')stream+=color(op.fill)+' rg '+n(op.x)+' '+n(pageH-op.top-op.h)+' '+n(op.w)+' '+n(op.h)+' re f\n';
   else if(op.type==='line')stream+=color(op.color)+' RG 0.5 w '+n(op.x)+' '+n(pageH-op.top)+' m '+n(op.x2)+' '+n(pageH-op.top)+' l S\n';
   else if(op.type==='path'&&op.points.length>1)stream+=color(op.color)+' RG 1.4 w 1 J 1 j '+op.points.map(([x,y],i)=>n(x)+' '+n(pageH-y)+(i?' l ':' m ')).join('')+'S\n';
   else if(op.type==='logo'&&logoId)stream+='q '+op.w+' 0 0 '+op.h+' '+op.x+' '+(pageH-op.top-op.h)+' cm /Logo Do Q\n';
   else if(op.type==='text'){const x=op.align==='right'?op.x-textWidth(op.s,op.size,op.bold):op.x;stream+='BT /'+(op.bold?'F2':'F1')+' '+op.size+' Tf '+color(op.color)+' rg 1 0 0 1 '+n(x)+' '+n(pageH-op.top-op.size*0.84)+' Tm '+pdfString(op.s)+' Tj ET\n'}
  }
  const content=objects.length;objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const id=objects.length;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+n(pageW)+' '+n(pageH)+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+((logoId||imageId)?' /XObject << '+(logoId?'/Logo '+logoId+' 0 R ':'')+(imageId?'/PageImage '+imageId+' 0 R ':'')+'>>':'')+' >> /Contents '+content+' 0 R >>');
 }
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}

window.financeStatements={textWidth,wrap,buildPdf};
})();

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const D=require('../daret.js');
const members=['Amina','Youssef','Me','Samir','Fatima'].map((name,i)=>({id:'m'+i,name}));
const g=D.create({id:'d1',name:'Family',currency:'USD',amount:50000,start:'2027-01-31',members,mine:'m2',order:['m2','m0','m4','m1','m3']});
assert.equal(D.dueDate(g.start,1),'2027-02-28');assert.equal(D.dueDate(g.start,2),'2027-03-31');assert.equal(D.dueDate('2028-01-31',1),'2028-02-29');assert.equal(D.round(g,0).pot,250000);
assert.equal(D.round(g,0).recipient.id,'m2');assert.equal(D.summary(g).expected,250000);
const advance=D.setAdvance(g,0,'m2',3,'2027-01-15');assert.equal(D.summary(advance).paid,150000);assert.equal(D.summary(g).paid,0);assert.equal(D.advanceCount(advance,0,'m2'),0);for(let i=0;i<3;i++){assert.equal(D.round(advance,i).collected,50000);assert.equal(advance.rounds[i].payments[0].date,'2027-01-15')}assert.throws(()=>D.setAdvance(advance,0,'m2',3,'2027-01-16'),/Existing payments/);assert.throws(()=>D.setAdvance(g,4,'m2',2,'2027-01-15'),/Existing payments/);
let x=D.setPayment(g,0,'m2',{amount:20000,date:'2027-01-15'});
assert.equal(D.round(x,0).collected,20000);assert.equal(D.round(x,0).paid,0);assert.equal(D.summary(x).paid,20000);assert.equal(D.summary(g).paid,0);
x=D.setPayment(x,0,'m2',{amount:50000,date:'2027-01-31'});assert.equal(D.round(x,0).paid,1);assert.equal(D.summary(x).paid,50000);
x=D.setPayout(x,0,'2027-01-31');assert.equal(D.summary(x).received,250000);assert.equal(D.summary(x).completed,0);
for(const m of members.filter(m=>m.id!=='m2'))x=D.setPayment(x,0,m.id,{amount:50000,date:'2027-01-31'});
assert.equal(D.summary(x).completed,1);assert.equal(D.round(x,0).collected,250000);assert(D.hasActivity(x));assert(!D.hasActivity(g));
assert.equal(D.summary(D.setPayout(x,0,null)).received,0);assert.equal(D.summary(D.setPayment(x,0,'m2',null)).paid,0);
assert.throws(()=>D.setPayment(g,0,'m2',{amount:50001,date:'2027-01-31'}),/Invalid Daret contribution/);assert.throws(()=>D.setPayout(g,0,'2027-02-30'),/Invalid Daret payout/);
assert.throws(()=>D.create({...g,order:['m2','m2','m4','m1','m3']}),/exactly one/);assert.throws(()=>D.create({...g,members:[...members.slice(0,4),{id:'m4',name:'amina'}]}),/duplicate/);
assert.throws(()=>D.validate([g,g]),/Invalid Daret groups/);assert.deepEqual(D.shuffle(g.order,()=>0).sort(),g.order.slice().sort());assert.deepEqual(D.validate(JSON.parse(JSON.stringify([x]))),[x]);
const h=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('service-worker.js','utf8'),hosting=fs.readFileSync('prepare-hosting.mjs','utf8');
for(const asset of ['daret.js','daret-pdf.js','daret.css']){const v=asset==='daret-pdf.js'?381:382;assert(h.includes(asset+'?v='+v)&&sw.includes(asset+'?v='+v)&&hosting.includes(asset))};assert(h.includes('data-tab="daret"'));assert(fs.readFileSync('app3.js','utf8').includes('window.daret?.validate(state.daretGroups)'));assert(fs.readFileSync('app1.js','utf8').includes('window.renderDaret?.()'));
console.log('PASS Daret exact cents, month-end and leap-year dates, unique payout order, partial and full contributions, personal totals, history, invalid records, cache and private database hooks.');
// Use the real shared PDF encoder and verify all three page bounds and contents.
const vm=require('node:vm'),PDF=require('../daret-pdf.js');
const source=fs.readFileSync('app6.js','utf8'),context={TextEncoder};vm.createContext(context);vm.runInContext(source.slice(source.indexOf('const W=612,H=792'),source.indexOf('window.financeStatements='))+';this.renderer={textWidth,wrap,buildPdf}',context);
const report=PDF.layout(x,D,context.renderer,'2027-01-01'),labels=page=>page.filter(o=>o.type==='text').map(o=>o.s);
assert.equal(report.pages.length,3);assert(labels(report.pages[0]).indexOf('Me')<labels(report.pages[0]).indexOf('Amina'));assert(labels(report.pages[1]).includes('2027-01-31'));assert(labels(report.pages[1]).includes('500.00'));assert(labels(report.pages[2]).includes('2,500.00'));assert(labels(report.pages[2]).includes('Pending'));
const advanceReport=PDF.layout(advance,D,context.renderer,'2027-01-01');assert.equal(labels(advanceReport.pages[1]).filter(s=>s==='2027-01-15').length,3);assert(labels(advanceReport.pages[1]).includes('1,500.00'));
const many=Array.from({length:60},(_,i)=>({id:'large'+i,name:'Participant '+i+' with a long family name for the wide table'}));
const large=D.create({id:'large',name:'60-person Daret',currency:'MAD',amount:1234567,start:'2027-01-31',members:many,mine:null,order:many.map(m=>m.id)});
for(const group of [x,advance,large]){
 const r=PDF.layout(group,D,context.renderer,'2027-01-01');assert.equal(r.pages.length,3);
 r.pages.forEach((page,i)=>{const [w,h]=r.pageSizes[i];for(const op of page){if(op.type==='text'){const tw=context.renderer.textWidth(op.s,op.size,op.bold),left=op.align==='right'?op.x-tw:op.x,right=op.align==='right'?op.x:op.x+tw;assert(left>=0&&right<=w+0.01&&op.top>=0&&op.top+op.size<=h,'PDF text outside page: '+op.s)}else if(op.type==='rect'){assert(op.x>=0&&op.top>=0&&op.x+op.w<=w+0.01&&op.top+op.h<=h)}}});
 const pdf=Buffer.from(context.renderer.buildPdf(r.pages,null,r.pageSizes));assert(pdf.toString().includes('/Count 3'));assert(pdf.toString().includes('/MediaBox [0 0 '+r.pageSizes[0][0]+' '+r.pageSizes[0][1]+']'));
}
if(process.env.DARET_TEST_PDF)fs.writeFileSync(process.env.DARET_TEST_PDF,context.renderer.buildPdf(report.pages,null,report.pageSizes));
console.log('PASS three-page Daret PDF: agreed order, actual recorded dates, advance amounts, pending payouts, 60-person layout and exact page count.');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP Daret browser workflow: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-daret-'));
try{
 fs.copyFileSync('daret.js',path.join(dir,'daret.js'));fs.copyFileSync('daret-pdf.js',path.join(dir,'daret-pdf.js'));fs.copyFileSync('daret.css',path.join(dir,'daret.css'));fs.writeFileSync(path.join(dir,'renderer.js'),source.slice(source.indexOf('const W=612,H=792'),source.indexOf('window.financeStatements='))+';window.financeStatements={textWidth,wrap,buildPdf};');
 const markup=h.slice(h.indexOf('<section id="daret"'),h.indexOf('<section id="settings"'));
 const fixture='<!doctype html><html data-app-access="open"><head><link rel="stylesheet" href="daret.css"></head><body><pre id="result">PENDING</pre>'+markup+'<script>'+String.raw`
 let data={cards:[]},databaseReady=true,databaseBlocked=false,seq=0,failSave=false;
 const uid=p=>p+'_'+(++seq),billISO=d=>d.toISOString().slice(0,10),esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
 const autoSaveDatabase=()=>!failSave;let exportId=null;
 window.confirm=()=>true;
 `+'</script><script src="daret.js"></script><script src="renderer.js"></script><script src="daret-pdf.js"></script><script>'+String.raw`
 try{
  const q=s=>document.querySelector(s),assert=(v,m)=>{if(!v)throw Error(m)},change=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))},submit=()=>q('#daretEditor form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  renderDaret();q('[data-act=new]').click();const bounds=[...q('.daret-fields-grid').querySelectorAll('input,select')].map(e=>e.getBoundingClientRect());assert(bounds.length===3&&bounds.every(r=>Math.abs(r.width-bounds[0].width)<1&&Math.abs(r.height-bounds[0].height)<1&&Math.abs(r.top-bounds[0].top)<1),'three aligned equal-sized fields');
  q('[name=name]').value='Family';q('[name=amount]').value='500';q('[name=start]').value='2025-01-31';q('[name=members]').value='Amina\nMe\nSamir';submit();
  assert(data.daretGroups?.length===1,'create group');const g=data.daretGroups[0];assert(g.order.length===3,'schedule');const actualDownload=window.daretPdf.download;window.daretPdf.download=g=>{exportId=g.id};q('[data-act=export]').click();assert(exportId===g.id,'export selected group');window.daretPdf.download=actualDownload;
  assert(!q('#daretPersonal').open&&!q('#daretHistory'),'merged tracker and collapsed personal section');assert(q('.daret-tracker')&&document.querySelectorAll('.daret-tracker-row[data-member]').length===g.members.length,'one row per participant');assert([...q('#daretRound').options].every((o,i)=>o.text.includes(g.members.find(m=>m.id===g.order[i]).name)),'schedule names in month selector');q('#daretPersonal summary').click();change(q('#daretMine'),g.members[1].id);assert(data.daretGroups[0].mine===g.members[1].id,'self selection');assert(q('#daretPersonal').open,'personal details remain open after edit');q('#daretPersonal summary').click();
  change(q('#daretRound'),'0');q('[data-act=pay][data-id="'+g.members[1].id+'"]').click();q('[name=amount]').value='250';q('[name=date]').value='2025-01-31';submit();
  assert(data.daretGroups[0].rounds[0].payments[0].amount===25000,'partial contribution');
  q('[data-act=pay][data-id="'+g.members[0].id+'"]').click();change(q('[name=months]'),'3');assert(q('.daret-advance-total').textContent.includes('$1,500.00'),'advance total');q('[name=date]').value='2025-01-15';submit();assert(data.daretGroups[0].rounds.every(r=>r.payments.some(p=>p.member===g.members[0].id&&p.amount===50000&&p.date==='2025-01-15')),'three month advance allocation');
  assert(q('#daretApp').textContent.includes('$250.00'),'display amount');q('[data-act=payout]').click();q('[name=date]').value='2025-01-31';submit();assert(data.daretGroups[0].rounds[0].payout==='2025-01-31','payout recorded');assert(q('[data-act=payout]').textContent.includes('$1,500.00'),'recorded payout in tracker');const firstPayout=q('[data-act=payout]').closest('[data-member]').dataset.member;assert(firstPayout===g.order[0],'recipient row');change(q('#daretRound'),'1');assert(q('[data-act=payout]').closest('[data-member]').dataset.member===g.order[1],'switch month changes recipient');assert(document.querySelectorAll('[data-act=payout]').length===1,'one recipient per month');assert(q('[data-act=pay][data-id="'+g.members[0].id+'"]').textContent.includes('$500.00'),'advance payment displayed in next month');change(q('#daretRound'),'0');assert(q('[data-act=payout]').textContent.includes('Jan 31, 2025'),'payout history accessible');
  q('[data-act=edit]').click();assert(!q('[name=members]'),'history lock');q('[name=name]').value='New name';failSave=true;submit();assert(data.daretGroups[0].name==='Family','rollback failed save');assert(q('.daret-error').textContent.includes('Could not save'),'error display');failSave=false;q('[data-cancel]').click();
  q('[data-act=pay]').click();document.documentElement.dataset.appAccess='locked';Promise.resolve().then(()=>{assert(!q('#daretEditor').open,'lock closes editor');const oldURL=URL.createObjectURL,oldClick=HTMLAnchorElement.prototype.click;let blob,contents;const oldBuild=window.financeStatements.buildPdf;window.financeStatements.buildPdf=(...args)=>{const bytes=oldBuild(...args);contents=new TextDecoder().decode(bytes);return bytes};URL.createObjectURL=b=>{blob=b;return 'blob:fake'};HTMLAnchorElement.prototype.click=function(){};try{const unicode=structuredClone(g);unicode.name='دارت العائلة';unicode.members[0].name='أمينة';actualDownload(unicode,'2027-01-01');assert(blob?.type==='application/pdf','Unicode PDF blob');assert(contents.includes('/Count 3')&&(contents.match(/\/PageImage Do/g)||[]).length===3,'three Unicode raster pages');}finally{window.financeStatements.buildPdf=oldBuild;URL.createObjectURL=oldURL;HTMLAnchorElement.prototype.click=oldClick}q('#result').textContent='PASS'}).catch(e=>q('#result').textContent=e.message);
 }catch(e){document.querySelector('#result').textContent=e.stack}
 `+'</script></body></html>';
 fs.writeFileSync(path.join(dir,'test.html'),fixture);
 const r=spawnSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files','--window-size=390,900','--virtual-time-budget=5000','--dump-dom','--user-data-dir='+path.join(dir,'profile'),'file://'+path.join(dir,'test.html')],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
 assert.equal(r.status,0,r.stderr?.slice(-1000));assert.match(r.stdout,/<pre id="result">PASS<\/pre>/,r.stdout.match(/<pre id="result">[^<]+/)?.[0]||'browser did not finish');
 console.log('PASS Daret browser workflow: create, personal selection, partial contribution, payout, protected history, rollback, and privacy lock.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}

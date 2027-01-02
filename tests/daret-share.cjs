const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../daret.js'),S=require('../daret-share.js');
const members=['Amina','Me','Samir'].map((name,i)=>({id:'m'+i,name}));
const g=D.create({id:'plan1',name:'Family',currency:'MAD',amount:50000,start:'2027-01-05',members,mine:'m1',order:['m2','m0','m1'],reservations:[{member:'m2',position:1}]});
const pack=g=>({...S.encode(g),enabled:true,revision:1});
assert.deepEqual(S.decode(pack(g)),g);
assert(!JSON.stringify(S.encode({...g,secret:'not shared',bills:[1]})).includes('secret'));
const advance=D.setAdvance(g,0,'m1',3,'2027-01-01'),m=S.mutation(g,advance);
assert.deepEqual(m.change,{kind:'contribution',member:'m1',keys:['0','1','2']});
assert.equal(m.payments.m1['2'].date,'2027-01-01');assert.deepEqual(S.decode(pack(advance)),advance);
const payout=D.setPayout(advance,0,'2027-01-05'),p=S.mutation(advance,payout);assert.deepEqual(p.change,{kind:'payout',member:'',keys:['0']});assert.equal(p.payouts['0'],'2027-01-05');
assert.deepEqual(S.mutation(payout,D.setPayout(payout,0,null)).payouts,{});
assert.deepEqual(S.mutation(advance,D.setPayment(advance,1,'m1',null)).change.keys,['1']);
assert.equal(S.mutation(g,{...g,name:'changed'}).change.kind,'settings');assert.throws(()=>S.mutation(advance,{...advance,order:advance.order.slice().reverse(),reservations:undefined}),/locked/);
assert.throws(()=>S.decode({...pack(g),payments:{m1:{'0':{amount:50001,date:'2027-01-01'}}}}),/Invalid/);
assert.throws(()=>S.decode({...pack(g),payouts:{'3':'2027-01-01'}}),/Invalid/);
assert(S.isId('a'.repeat(64)));assert(!S.isId('a'.repeat(63)));
const js=fs.readFileSync('daret/guest.js','utf8'),ctx={};vm.createContext(ctx);vm.runInContext(js.slice(js.indexOf('const translations='),js.indexOf('const $='))+';this.translations=translations',ctx);
const keys=Object.keys(ctx.translations.en).sort();for(const lang of ['ar','fr'])assert.deepEqual(Object.keys(ctx.translations[lang]).sort(),keys);
for(const key of ['actualContribution','actualPayout','months','invalidDate','confirmRemove','updates','planId'])assert(keys.includes(key));
assert(js.includes("lang==='ar'?'rtl':'ltr'"));assert(js.includes('daretPdf.download(group,today(),lang)'));assert(js.includes('fb.onSnapshot'));assert(js.includes('fb.runTransaction'));assert(js.includes("'daretShares'"));assert(!js.includes('finance/state'));
const h=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('service-worker.js','utf8'),hosting=fs.readFileSync('prepare-hosting.mjs','utf8');assert(h.includes('daret-share.js?v=389')&&sw.includes('daret-share.js?v=389')&&hosting.includes('cpSync("daret"'));
const manifest=JSON.parse(fs.readFileSync('daret/manifest.webmanifest','utf8'));assert.equal(manifest.scope,'/daret/');for(const icon of manifest.icons)assert(fs.existsSync('daret/'+icon.src));
assert(fs.readFileSync('daret/sw.js','utf8').includes("pfm-daret-v11"));assert(fs.readFileSync('daret/index.html','utf8').includes('id="lang"'));
console.log('PASS scoped Daret encoding, dates, advance mutations, payout undo, multilingual UI, Plan IDs and independent install assets.');
const path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP Daret guest browser test: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daret-guest-'));
try{
 for(const name of ['daret.js','daret-share.js','daret-pdf.js'])fs.copyFileSync(name,path.join(dir,name));
 fs.copyFileSync('daret/pdf-core.js',path.join(dir,'pdf-core.js'));
 const guestCSS=fs.readFileSync('daret/guest.css','utf8');assert(guestCSS.includes('url("../moroccan-ivory.webp")')&&guestCSS.includes('300px 300px repeat'));assert(fs.readFileSync('daret/sw.js','utf8').includes('../moroccan-ivory.webp'));
 fs.copyFileSync('moroccan-ivory.webp',path.join(dir,'moroccan-ivory.webp'));fs.writeFileSync(path.join(dir,'guest.css'),guestCSS.replace('../moroccan-ivory.webp','./moroccan-ivory.webp'));
 let html=fs.readFileSync('daret/index.html','utf8').replace('../daret.js?v=395','daret.js').replace('../daret-share.js?v=389','daret-share.js').replace('../daret-pdf.js?v=396','daret-pdf.js').replace('pdf-core.js?v=3','pdf-core.js').replace('<script type="module" src="guest.js?v=11"></script>','<pre id="result">PENDING</pre><script src="fixture.js"></script>');
 const test=String.raw`
 (async()=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};
 assert(getComputedStyle(document.body).backgroundImage.includes('moroccan-ivory.webp'),'Moroccan background on body');
 assert(getComputedStyle(document.querySelector('header')).backgroundImage==='none'&&getComputedStyle(document.querySelector('.panel')).backgroundImage==='none','solid readable header and panels');
 await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{assert(image.naturalWidth>0,'Moroccan image loads');resolve()};image.onerror=()=>reject(Error('Moroccan image failed to load'));image.src='./moroccan-ivory.webp'});
 const equalFields=()=>{const fields=[...form.querySelectorAll('input:not([type=hidden]),select')].filter(x=>x.getBoundingClientRect().height>0);assert(fields.length>0&&fields.every(x=>Math.abs(x.getBoundingClientRect().height-44)<1),'single-line fields match 44px');assert(fields.filter(x=>x.tagName==='SELECT').every(x=>getComputedStyle(x).appearance==='none'),'select honors native box geometry')};
 const g=D.create({id:'plan1',name:'Family',currency:'MAD',amount:50000,start:'2025-01-05',members:[{id:'a',name:'Amina'},{id:'b',name:'Houda'},{id:'c',name:'Samir'},{id:'d',name:'Zaina'}],mine:null,order:['a','b','c','d']});
 let state={...S.encode(g),enabled:true,revision:1},listener=null;
 const snap=()=>({exists:()=>true,data:()=>state,metadata:{fromCache:false,hasPendingWrites:false}});
 fb={doc:(_db,_collection,id)=>id,onSnapshot:(_ref,_opts,cb)=>{listener=cb;cb(snap());return()=>{listener=null}},serverTimestamp:()=>1,runTransaction:async(_db,fn)=>{await fn({get:async()=>snap(),update:(_r,patch)=>{state={...state,...patch}}});listener?.(snap())}};
 db={};window.confirm=()=>true;plans=[];selected='';remember();watch();
 $('connectForm').elements.id.value='a'.repeat(64);$('connectForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 assert(group?.name==='Family'&&online,'Plan ID connects');
 setLanguage('ar');assert(document.documentElement.dir==='rtl'&&$('tracker').textContent.includes('متابعة الدفعات'),'Arabic RTL');
 setLanguage('fr');assert(document.documentElement.dir==='ltr'&&$('tracker').textContent.includes('Suivi des paiements'),'French labels');
 // Export in a different language without changing the guest interface.
 const downloads=[];const originalAnchorClick=HTMLAnchorElement.prototype.click,originalCreateURL=URL.createObjectURL;
 HTMLAnchorElement.prototype.click=function(){downloads.push({filename:this.download,blob:lastPDF})};
 let lastPDF;URL.createObjectURL=blob=>{lastPDF=blob;return originalCreateURL.call(URL,blob)};
 for(const language of ['fr','ar','en']){
  setLanguage(language);document.querySelector('[data-action="pdf"]').click();
  const chooser=$('daretPdfLanguage');assert(chooser?.open,'PDF language chooser opens');
  const select=chooser.querySelector('select');assert(select.value===language&&select.options.length===3,'current language is default; all three offered');
  select.value=language==='en'?'ar':language==='ar'?'fr':'en';
  const selected=select.value;chooser.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  assert(downloads.at(-1)?.filename.endsWith('-'+selected+'.pdf'),'language-specific file');
  const pdf=await downloads.at(-1).blob.text();assert(pdf.startsWith('%PDF-1.4')&&pdf.includes('/Count 3'),'three-page PDF downloaded');
  if(selected==='ar')assert((pdf.match(/\/Subtype \/Image/g)||[]).length===3,'Arabic font shaping rendered to PDF pages');
  else assert(pdf.includes(selected==='fr'?'Ordre des versements':'Payout order'),'selected labels exported');
  assert(lang===language,'export never changes app language');
  await new Promise(resolve=>setTimeout(resolve,25));
 }
 HTMLAnchorElement.prototype.click=originalAnchorClick;URL.createObjectURL=originalCreateURL;
 setLanguage('en');roundIndex=0;render();
 document.querySelector('[data-action="settings"]').click();
 assert(!document.querySelector('#daretSavings')&&!document.querySelector('[data-act=savings-people]'),'private savings absent from standalone');assert(dialog.open&&form.elements.members.value.includes('Houda'),'group settings participants');dialog.style.width='296px';
 for(const language of ['en','fr','ar']){setLanguage(language);const settings=document.querySelector('.settings-fields').getBoundingClientRect(),people=document.querySelector('.settings-people').getBoundingClientRect(),textarea=form.elements.members.getBoundingClientRect(),bounds=[...document.querySelectorAll('.settings-fields input,.settings-fields select')].map(x=>x.getBoundingClientRect());assert(Math.abs(settings.width-people.width)<1&&Math.abs(settings.top-people.top)<1&&Math.abs(settings.bottom-people.bottom)<1&&Math.abs(textarea.bottom-settings.bottom)<1&&textarea.height>120,'balanced two-column settings');assert(bounds.every(r=>Math.abs(r.height-44)<1&&Math.abs(r.width-bounds[0].width)<1)&&bounds[0].bottom<=bounds[1].top&&bounds[1].bottom<=bounds[2].top,'three equal vertically stacked controls');}setLanguage('en');
 form.elements.name.value='Family edited';form.elements.order.value='priority';form.elements.order.dispatchEvent(new Event('change'));
 const pos=$('reservationList').children[0].children[1];assert(pos.options[1].textContent==='#1 - January 2025'&&pos.options[3].textContent==='#3 - March 2025','position dates');form.elements.start.value='2025-11-30';form.elements.start.dispatchEvent(new Event('input'));assert(pos.options[3].textContent==='#3 - January 2026'&&pos.value==='1','date change preserves position across year');setLanguage('fr');form.elements.start.dispatchEvent(new Event('change'));assert(pos.options[3].textContent==='#3 - janvier 2026','French position dates');setLanguage('ar');form.elements.start.dispatchEvent(new Event('change'));assert(pos.options[3].textContent.includes('يناير'),'Arabic position dates');setLanguage('en');form.elements.start.value='2025-01-05';form.elements.start.dispatchEvent(new Event('change'));
 let row=$('reservationList').children[0];row.children[0].value='Amina';row.children[0].dispatchEvent(new Event('change'));$('addRequest').click();
 row=$('reservationList').children[1];row.children[0].value='Samir';row.children[0].dispatchEvent(new Event('change'));row.children[1].value='3';row.children[1].dispatchEvent(new Event('change'));
 const title=$('requests').querySelector('.requests-label'),list=$('reservationList'),add=$('addRequest');
 assert(title.getBoundingClientRect().bottom<=list.getBoundingClientRect().top&&list.getBoundingClientRect().bottom<=add.getBoundingClientRect().top,'requested positions title above all items and add below');
 for(const language of ['fr','ar','en']){setLanguage(language);equalFields();assert(Math.abs(row.children[2].getBoundingClientRect().height-44)<1,'remove button aligned')}
 await save();
 assert(state.meta.name==='Family edited'&&group.name==='Family edited','guest settings sync');
 assert(group.reservations.length===2&&state.meta.reservations.length===2,'reserved positions saved and synced');
 assert(document.querySelector('.reserved-summary').textContent.includes('#1 Amina')&&document.querySelector('.reserved-summary').textContent.includes('#3 Samir'),'reserved names displayed');
 const previousOrder=group.order.join();let question='';window.confirm=q=>{question=q;return false};
 await $('tracker').onclick({target:document.querySelector('[data-action=spin]')});assert(group.order.join()===previousOrder,'cancel spin preserves order');
 assert(question.includes('#1 Amina')&&question.includes('#3 Samir')&&question.includes('2 remaining'),'spin confirmation identifies fixed people and free count');
 window.confirm=()=>true;await $('tracker').onclick({target:document.querySelector('[data-action=spin]')});
 assert(group.order.join()!==previousOrder&&group.order[0]==='a'&&group.order[2]==='c'&&state.meta.order.join()===group.order.join(),'guest spin only free slots and sync');
 await $('tracker').onclick({target:document.querySelector('[data-action=spin]')});assert(group.order.join()===previousOrder,'second spin with two free positions');
 setLanguage('fr');assert(document.querySelector('.reserved-summary').textContent.includes('Réservé'));setLanguage('ar');assert(document.querySelector('.reserved-summary').textContent.includes('محجوز'));setLanguage('en');
 document.querySelector('[data-member="b"]').click();
 assert(dialog.open&&$('fields').textContent.includes('Actual contribution date'),'contribution date control');
 const checkDateLayout=()=>{
   const date=form.elements.date,box=date.getBoundingClientRect(),label=date.parentElement.getBoundingClientRect(),field=$('fields').getBoundingClientRect(),style=getComputedStyle(date);
   assert(Math.abs(box.left-label.left)<1&&Math.abs(box.right-label.right)<1,'date must match label width');
   assert(box.left>=field.left-1&&box.right<=field.right+1,'date must stay in editor');
   assert(style.boxSizing==='border-box'&&style.minWidth==='0px'&&style.maxWidth==='100%'&&style.appearance==='none','native date bounds');
   assert(Math.abs(box.height-44)<1,'consistent date height');
 };
 dialog.style.width='296px';
 for(const language of ['fr','ar','en']){setLanguage(language);checkDateLayout();equalFields()}
 
 form.elements.months.value='3';form.elements.months.dispatchEvent(new Event('change'));form.elements.date.value='2025-01-02';await save();
 assert(state.payments.b['2'].date==='2025-01-02'&&state.payments.b['2'].amount===50000,'advance dates saved');
 assert(document.querySelector('[data-action=spin]').disabled,'spin locked by payment');document.querySelector('[data-action=settings]').click();assert(!form.elements.members,'locked settings protect members');dialog.close();document.querySelector('[data-payout]').click();assert($('fields').textContent.includes('Actual payout date'),'payout date control');for(const language of ['fr','ar','en']){setLanguage(language);checkDateLayout();equalFields()}
 form.elements.date.value='2025-01-05';await save();assert(state.payouts['0']==='2025-01-05','payout saved with actual date');
 document.querySelector('[data-payout]').click();await save(true);assert(!state.payouts['0'],'payout undo');
 const updated=D.setPayment(S.decode(state),0,'c',{amount:25000,date:'2025-01-04'});state={...state,...S.encode(updated),revision:state.revision+1};listener(snap());
 assert($('tracker').textContent.includes('250.00')&&$('tracker').textContent.includes('Jan 4, 2025'),'main-app update immediately displayed');
 document.getElementById('result').textContent='PASS';
 })().catch(e=>document.getElementById('result').textContent=e.stack);
 `;
 fs.writeFileSync(path.join(dir,'fixture.js'),js.slice(0,js.indexOf('const FIREBASE_CONFIG='))+test);
 fs.writeFileSync(path.join(dir,'index.html'),html);
 const r=spawnSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files','--window-size=390,900','--virtual-time-budget=5000','--dump-dom','--user-data-dir='+path.join(dir,'profile'),'file://'+path.join(dir,'index.html')],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
 assert.equal(r.status,0,r.stderr?.slice(-1000));assert.match(r.stdout,/<pre id="result">PASS<\/pre>/,r.stdout.match(/<pre id="result">[^<]+/)?.[0]||'guest browser did not finish');console.log('PASS Daret guest browser: Plan ID, RTL and French, actual dates, advances, payouts, undo and live update.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}

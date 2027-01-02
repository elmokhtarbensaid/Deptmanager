const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('moroccan.css','utf8'),src=fs.readFileSync('themes.js','utf8'),sw=fs.readFileSync('service-worker.js','utf8'),hosting=fs.readFileSync('prepare-hosting.mjs','utf8');
const prefs=(finance,saved)=>{
 let changed,stored=saved;
 const ctx={document:{documentElement:{dataset:finance?{appAccess:'open'}:{}},querySelector:()=>({})},localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},window:{addEventListener:(type,fn)=>changed=fn}};
 vm.runInNewContext(src+';this.themes=appThemes',ctx);
 return {api:ctx.themes,emit:v=>changed({key:'appearance.theme.v1',newValue:v})};
};
for(const retired of ['slate','graphite','obsidian','atlas']){
 const main=prefs(true,retired),ride=prefs(false,retired);
 assert(!main.api.valid(retired)&&!ride.api.valid(retired));
 assert.equal(main.api.load('debt-theme','zellige'),'zellige');assert.equal(ride.api.load('public-rides.theme.v1','navy'),'ivory');
}
for(const name of ['zellige','zellige-dark']){
 const main=prefs(true,name),ride=prefs(false,name);
 assert(main.api.valid(name)&&!ride.api.valid(name));
 assert.equal(main.api.load('debt-theme','zellige'),name);assert.equal(ride.api.load('public-rides.theme.v1','navy'),'ivory');
 let actual;ride.api.listen(v=>actual=v);ride.emit(name);assert.equal(actual,'ivory');
}
for(const name of ['navy','ivory','azure'])assert(prefs(true,name).api.valid(name)&&prefs(false,name).api.valid(name));
for(const asset of ['moroccan.css','moroccan-ivory.webp','moroccan-soft-teal.webp','moroccan-teal-stone.webp','moroccan-menu-lattice.webp'])assert(sw.includes(asset)&&hosting.includes(asset)&&fs.existsSync(asset),asset);
assert(html.includes('href="moroccan.css?v=376"')&&sw.includes('moroccan.css?v=376')&&html.includes('themes.js?v=366')&&sw.includes('themes.js?v=366'));
assert(!html.includes('name="apple-mobile-web-app-status-bar-style"')&&html.includes('viewport-fit=cover'),'use the native iOS status bar tint rather than deprecated translucency');
assert(css.includes('linear-gradient(#f8f3eaa0,#f8f3eaa0)')&&css.includes('linear-gradient(#0b1e2140,#0b1e2140)'),'workspace overlays must retain the softened pattern contrast');
assert(css.includes('mix-blend-mode:screen')&&css.includes('filter:grayscale(1) contrast(1.7) brightness(.7)'),'menu geometry must blend over the continuous stone texture');
assert(!/\b(?:display|visibility|pointer-events|position|z-index|overflow)\s*:/.test(css),'skin must not change layout, visibility or hit targets');
const lum=h=>h.match(/\w\w/g).map(s=>parseInt(s,16)/255).reduce((n,c,i)=>n+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0);
const contrast=(a,b)=>(Math.max(lum(a.slice(1)),lum(b.slice(1)))+.05)/(Math.min(lum(a.slice(1)),lum(b.slice(1)))+.05);
for(const name of ['zellige','zellige-dark']){
 const decl=css.match(new RegExp('html\\[data-debt-theme='+(name==='zellige'?'ivory':'navy')+'\\]\\[data-theme='+name+'\\]\\{([^}]+)'))[1],v=Object.fromEntries([...decl.matchAll(/--([\w-]+):(#[\da-f]{6})/gi)].map(m=>[m[1],m[2]]));
 for(const fg of ['dm-text','dm-muted','dm-accent','pearl-danger','pearl-success'])for(const bg of ['dm-panel','dm-panel2','dm-bg'])assert(contrast(v[fg],v[bg])>=4.5,name+' '+fg+' / '+bg);
 for(const [a,b] of [['pearl-on-action','pearl-action'],['morocco-nav-ink','morocco-nav'],['morocco-nav-icon','morocco-nav'],['morocco-active-ink','morocco-active'],['morocco-nav-ink','morocco-nav-hover']])assert(contrast(v[a],v[b])>=4.5,name+' '+a+' / '+b);
}
console.log('PASS new skin selection, retired theme migration, public rides fallback, asset caching and text contrast');
const chrome=['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version'],{encoding:'utf8',timeout:5000}).status===0);
if(!chrome){console.log('SKIP Moroccan browser geometry: no working Chrome executable');return}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pfm-morocco-'));
try{
 // Render the actual app markup without network/login/business scripts. Compare
 // visible controls across all panels against the existing light-theme baseline.
 const style='@layer accountMenu;@layer dateControls,legibility;\n'+fs.readFileSync('style1.css','utf8')+'\n'+fs.readFileSync('style2.css','utf8')+'\n'+fs.readFileSync('themes.css','utf8')+'\n'+fs.readFileSync('grocery.css','utf8')+'\n'+css+'\n'+[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
 fs.writeFileSync(path.join(dir,'app.css'),style);
 for(const f of ['moroccan-ivory.webp','moroccan-soft-teal.webp','moroccan-teal-stone.webp','moroccan-menu-lattice.webp'])fs.copyFileSync(f,path.join(dir,f));
 const body=html.split('<body>')[1].split('</body>')[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
 fs.writeFileSync(path.join(dir,'app.html'),'<!doctype html><html data-debt-theme="ivory" data-theme="ivory" data-app-access="open"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"></head><body>'+body+'</body></html>');
 for(const width of [390,1440]){
 const test='<!doctype html><html><body style="margin:0"><pre id="result">PENDING</pre><iframe id="frame" width="'+width+'" height="950" src="app.html"></iframe><script>'+String.raw`
 const frame=document.querySelector('#frame');frame.onload=()=>{
 const d=frame.contentDocument,w=frame.contentWindow,html=d.documentElement,nav=d.getElementById('mainNav'),errors=[];
 const controls=[...d.querySelectorAll('button,input,select,textarea')],sections=[...d.querySelectorAll('main>.tab-panel')];
 const visible=e=>{const r=e.getBoundingClientRect(),s=w.getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'};
 const capture=()=>controls.map(visible);
 function check(label,action){
   action();html.dataset.debtTheme='ivory';html.dataset.theme='ivory';const base=capture();
   for(const theme of ['zellige','zellige-dark']){
    html.dataset.debtTheme=theme==='zellige'?'ivory':'navy';html.dataset.theme=theme;
    const header=d.querySelector('.topbar'),bg=w.getComputedStyle(header).backgroundImage;
    const bodyBg=w.getComputedStyle(d.body).backgroundImage;
    if(!bodyBg.includes(theme==='zellige'?'moroccan-ivory.webp':'moroccan-soft-teal.webp'))errors.push(theme+' '+label+' wrong workspace texture');
    if(!w.getComputedStyle(d.body).backgroundSize.includes('300px 300px'))errors.push(theme+' '+label+' workspace pattern scale incorrect');
    if(bg!=='none'||w.getComputedStyle(header).backgroundColor!=='rgb(6, 62, 67)')errors.push(theme+' '+label+' header must match solid teal status bar: '+bg);
    const hs=w.getComputedStyle(header);
    if(w.getComputedStyle(d.getElementById('headerAccountToggle')).backgroundColor!==(theme==='zellige'?'rgb(255, 250, 241)':'rgb(20, 44, 48)'))errors.push(theme+' '+label+' account surface must remain opaque');
    if(w.getComputedStyle(html).colorScheme!==(theme==='zellige'?'light':'dark'))errors.push(theme+' '+label+' form color scheme');
    if(w.getComputedStyle(html).getPropertyValue('--dm-panel').trim()!==(theme==='zellige'?'#fffaf1':'#142c30'))errors.push(theme+' '+label+' panel token incorrect');
    if(theme==='zellige-dark'&&label==='settings'){
      const card=w.getComputedStyle(d.querySelector('#settings .settings-card'));
      if(card.backgroundColor!=='rgb(20, 44, 48)')errors.push(theme+' settings card is not dark');
      if(card.color!=='rgb(247, 241, 230)')errors.push(theme+' settings card text contrast');
    }
    if(hs.borderBottomWidth!=='2px'||hs.borderBottomColor!=='rgb(206, 171, 93)')errors.push(theme+' '+label+' gold line missing');
    const menuStyle=w.getComputedStyle(nav);
    if(!menuStyle.backgroundImage.includes('moroccan-teal-stone.webp')||!menuStyle.backgroundSize.includes('320px 320px'))errors.push(theme+' '+label+' menu stone texture missing');
    const ornament=w.getComputedStyle(nav,'::after');
    if(menuStyle.isolation!=='isolate'||ornament.mixBlendMode!=='screen'||!ornament.filter.includes('grayscale(1)'))errors.push(theme+' '+label+' lattice must blend with stone rather than cover it');
    if(!ornament.maskImage.includes('linear-gradient')||!ornament.maskImage.includes('32px'))errors.push(theme+' '+label+' menu frieze must fade below the last button');
    if(!['360px','360px auto'].includes(ornament.backgroundSize))errors.push(theme+' '+label+' menu lattice must maintain the calibrated fixed motif size: '+ornament.backgroundSize);
    if(!ornament.backgroundImage.includes('moroccan-menu-lattice.webp')||ornament.backgroundPosition!=='50% 100%')errors.push(theme+' '+label+' sidebar ornament missing');
    if(label==='navigation'){
      const navRect=nav.getBoundingClientRect(),last=nav.querySelector('.tab:last-of-type').getBoundingClientRect();
      if(last.bottom>navRect.bottom+1)errors.push(theme+' navigation last action not in viewport');
      if(parseFloat(ornament.height)<=0)errors.push(theme+' navigation ornament has no free space');
      const normalHeight=parseFloat(ornament.height);
      // Simulate an iPhone's 34px home-indicator safe area. Decoration should
      // cancel the entire bottom padding without changing the button positions.
      nav.style.setProperty('--zellige-nav-bottom-inset','34px');
      const insetNav=w.getComputedStyle(nav),insetArt=w.getComputedStyle(nav,'::after');
      if(insetNav.paddingBottom!=='42px'||insetArt.marginBottom!=='-42px')errors.push(theme+' safe-area ornament does not reach bottom');
      if(Math.abs(parseFloat(insetArt.height)-normalHeight)>1)errors.push(theme+' safe-area ornament changed height');
      if(Math.abs(nav.querySelector('.tab:last-of-type').getBoundingClientRect().bottom-last.bottom)>1)errors.push(theme+' safe-area altered the menu buttons');
      nav.style.removeProperty('--zellige-nav-bottom-inset');
    }
    const next=capture();if(base.some((v,i)=>v!==next[i]))errors.push(theme+' '+label+' changed control visibility');
    for(const id of ['railToggle','headerAccountToggle']){const e=d.getElementById(id),r=e.getBoundingClientRect();if(!visible(e)||r.left<0||r.right>w.innerWidth+1)errors.push(theme+' '+label+' '+id+' unavailable')}
   }
   html.dataset.debtTheme='ivory';html.dataset.theme='ivory';
 }
 for(const section of sections){check(section.id,()=>sections.forEach(p=>p.classList.toggle('active',p===section)))}
 // Simulate a 59px iPhone status-bar safe area with every retained theme.
 // The fixed header paints from y=0; its controls remain below the status bar.
 for(const theme of ['navy','ivory','azure','zellige','zellige-dark']){
   html.dataset.debtTheme=theme==='zellige'?'ivory':theme==='zellige-dark'?'navy':theme;html.dataset.theme=theme;
   const header=d.querySelector('.topbar'),main=d.querySelector('main');
   const oldH=header.getBoundingClientRect().height,oldMain=parseFloat(w.getComputedStyle(main).paddingTop);
   const oldMenu=nav.getBoundingClientRect().top;
   html.style.setProperty('--app-safe-top','59px');
   const hs=w.getComputedStyle(header),r=header.getBoundingClientRect();
   if(Math.abs(r.top)>1||Math.abs(r.height-oldH-59)>1||hs.paddingTop!=='69px')errors.push(theme+' status-bar header coverage incorrect '+r.top+' '+r.height+' '+hs.paddingTop);
   for(const id of ['railToggle','headerAccountToggle'])if(d.getElementById(id).getBoundingClientRect().top<59)errors.push(theme+' '+id+' overlaps status bar');
   if(Math.abs(parseFloat(w.getComputedStyle(main).paddingTop)-oldMain-59)>1||Math.abs(nav.getBoundingClientRect().top-oldMenu-59)>1)errors.push(theme+' content or navigation offset not adjusted');
   if(theme.startsWith('zellige')&&(hs.backgroundImage!=='none'||hs.backgroundColor!=='rgb(6, 62, 67)'||!hs.backgroundOrigin.split(',').every(x=>x.trim()==='border-box')||!hs.backgroundClip.split(',').every(x=>x.trim()==='border-box')))errors.push(theme+' solid teal must cover the safe area');
   html.style.removeProperty('--app-safe-top');
 }
 check('navigation',()=>nav.classList.add('menu-open'));nav.classList.remove('menu-open');
 check('account menu',()=>d.getElementById('headerAccountMenu').hidden=false);d.getElementById('headerAccountMenu').hidden=true;
 for(const id of ['billDialog','billExtraDialog','billDeleteDialog','billPastDialog','billAmountDialog','accountProfileDialog']){
   const dialog=d.getElementById(id);if(!dialog)continue;check(id,()=>dialog.showModal());dialog.close();
 }
 document.getElementById('result').textContent=errors.length?JSON.stringify(errors):'PASS';
 };`+'</script></body></html>';
 fs.writeFileSync(path.join(dir,'test.html'),test);
 const r=spawnSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files','--window-size='+width+',1100','--virtual-time-budget=5000','--dump-dom','--user-data-dir='+path.join(dir,'profile'+width),'file://'+path.join(dir,'test.html')],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
 assert.equal(r.status,0,r.stderr?.slice(-1000));assert.match(r.stdout,/<pre id="result">PASS<\/pre>/,r.stdout.match(/<pre id="result">[^<]+/)?.[0]||'browser did not finish');
 console.log('PASS Moroccan '+width+'px all tab controls, menu, account and bill dialog visibility');
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}

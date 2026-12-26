(()=>{
 const frame=document.querySelector('iframe');
 // Only dedicated keys belong to this calculator. Never accept keys from a frame.
 const key='public-rides.local.v1',legacy='public-rides.session.v1';
 let theme=appThemes.load('public-rides.theme.v1','navy');
 function paint(name){
  theme=name;
  appThemes.paint(name);
  document.body.style.background=document.querySelector('meta[name="theme-color"]').content;
 }
 paint(theme);
 frame.addEventListener('load',()=>{
  const {port1,port2}=new MessageChannel();
  const send=(type,extra={})=>port1.postMessage({type,...extra});
  const installed=/* RELEASE */;
  async function prepareOffline(){
   try{
    if(!('serviceWorker' in navigator))throw Error();
    const reg=await navigator.serviceWorker.register('/rides/offline.js',{scope:'/rides/',updateViaCache:'none'});
    const worker=reg.installing||reg.waiting||reg.active;
    if(!worker)throw Error();
    const report=()=>{
     if(worker.state==='activated')send('offlineReady');
     if(worker.state==='redundant')send('offlineFailed');
    };
    worker.addEventListener('statechange',report);report();
   }catch{send('offlineFailed')}
  }
  let available=null,pending=null;
  async function check(manual=false){
   try{
    if(!pending)pending=(async()=>{
     const controller=new AbortController();
     const timeout=setTimeout(()=>controller.abort(),10000);
     try{
      const response=await fetch('/rides/version.json?check='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!response.ok)throw Error();
      const latest=await response.json();
      if(!/^[a-f0-9]{20}$/.test(latest.release)||!/^\d+(?:\.\d+)*$/.test(latest.build))throw Error();
      return latest;
     }finally{clearTimeout(timeout)}
    })();
    const latest=await pending;
    available=latest.release!==installed?latest:null;
    send('version',{build:available?.build,manual});
   }catch{if(manual)send('checkFailed')}
   finally{pending=null}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  window.addEventListener('pageshow',e=>{if(e.persisted)check()});
  window.addEventListener('online',()=>{prepareOffline();check()});
  let baseline=null,state=null,unsaved=false,stale=false,previous=null;
  try{previous=JSON.parse(sessionStorage.getItem(legacy))}catch{}
  try{
   baseline=localStorage.getItem(key);
   state=JSON.parse(baseline);
   if(previous&&!state){
    state=previous;
    const raw=JSON.stringify(state);
    localStorage.setItem(key,raw);
    baseline=raw;
   }
   if(previous&&JSON.stringify(previous)===baseline){
    sessionStorage.removeItem(legacy);previous=null;
   }
  }catch{unsaved=true;state=state||previous}
  const conflict=()=>{stale=true;send('conflict')};
  appThemes.listen(value=>{paint(value);send('theme',{value})});
  window.addEventListener('storage',event=>{
   if(event.key===key||event.key===null)conflict();
  });
  port1.onmessage=({data})=>{
   if(data.type==='check'){check(true);return}
   if(data.type==='update'&&available){
    location.replace('/rides/?release='+available.release+'&refresh='+Date.now());
    return;
   }
   if(data.type==='theme'&&appThemes.valid(data.value)){
    paint(data.value);
    if(!appThemes.save(data.value))send('themeError')
    return;
   }
   if(data.type==='backup'){showBackup(data);return}
   if(data.type==='receipt'){
    showReceipt(data);return;
   }
   if(!['save','restore','clear'].includes(data.type))return;
   try{
    if(stale||localStorage.getItem(key)!==baseline)return conflict();
    if(data.type==='clear'){
     localStorage.removeItem(key);
     localStorage.removeItem('public-rides.theme.v1');
     sessionStorage.removeItem(legacy);
     location.reload();return;
    }
    const raw=JSON.stringify({privateRides:data.state.privateRides,rideRates:data.state.rideRates});
    localStorage.setItem(key,raw);
    baseline=raw;
    if(data.type==='restore'){
     sessionStorage.removeItem(legacy);
     location.reload();return;
    }
    send('saved');
   }catch{send('failed',{action:data.type})}
  };
  frame.contentWindow.postMessage('init','*',[port2]);
  send('load',{state,previous,unsaved,theme});
  prepareOffline();
  check();
 },{once:true});
 frame.srcdoc=/* DOCUMENT */;
})();

// Render from the same pages used to generate the PDF. No external PDF service.
function showReceipt({bytes,pages,id,action,recipient}){
 const viewer=document.getElementById('receiptViewer');
 if(viewer.open)return;
 const body=viewer.querySelector('main'),note=viewer.querySelector('p');
 const share=viewer.querySelector('#shareReceipt'),download=viewer.querySelector('a');
 viewer.querySelector('#closeReceipt').onclick=()=>viewer.close();
 viewer.showModal();
 let url;
 viewer.onclose=()=>{
  if(url)URL.revokeObjectURL(url);
  body.replaceChildren();note.textContent='';download.removeAttribute('href');
  share.onclick=null;download.onclick=null;viewer.onclose=null;
 };
 share.hidden=download.hidden=true;
 try{
  if(!(bytes instanceof Uint8Array)||String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-'||!Array.isArray(pages)||!pages.length)throw Error();
  const name='Receipt-'+String(id).replace(/[^A-Za-z0-9-]/g,'').slice(0,60)+'.pdf';
  const file=new File([bytes],name,{type:'application/pdf'});
  url=URL.createObjectURL(file);
  download.href=url;download.download=name;download.hidden=false;
  const app=action==='email'?'Mail':action==='sms'?'Messages':'';
  const to=recipient?' Recipient: '+String(recipient).slice(0,150):'';
  const manual='Save the PDF, then attach it in '+(app||'your messaging app')+'.'+to;
  let supported=false;
  try{supported=!!navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))}catch{}
  const prompt=app?'Choose '+app+' in the share sheet, then select the recipient.'+to:'Share the PDF or save a copy on this device.';
  note.textContent=supported?prompt:manual;
  share.hidden=!supported;share.disabled=false;
  share.onclick=async()=>{
   share.disabled=true;
   try{
    await navigator.share({files:[file]});
   }catch(error){
    if(viewer.open&&download.href===url)note.textContent=error.name==='AbortError'?prompt:'Tap Share PDF to retry. '+manual;
   }finally{if(download.href===url)share.disabled=false}
  };
  download.onclick=()=>{note.textContent=supported?'Check your downloads or use Share PDF to save to Files.':'Check your downloads. '+manual};
  for(const page of pages){
   const canvas=document.createElement('canvas');
   canvas.width=1224;canvas.height=1584;
   const ctx=canvas.getContext('2d');ctx.scale(2,2);
   for(const op of page){
    if(op.type==='text'){
     ctx.font=(op.bold?'bold ':'')+op.size+'px Arial, sans-serif';
     ctx.fillStyle=op.color;ctx.textBaseline='top';ctx.textAlign=op.align;
     ctx.fillText(op.s,op.x,op.top);
    }else if(op.type==='rect'){
     ctx.fillStyle=op.fill;ctx.fillRect(op.x,op.top,op.w,op.h);
    }else if(op.type==='line'){
     ctx.strokeStyle=op.color;ctx.lineWidth=.5;ctx.beginPath();
     ctx.moveTo(op.x,op.top);ctx.lineTo(op.x2,op.top);ctx.stroke();
    }
   }
   body.append(canvas);
  }
  body.scrollTop=0;
  if(action!=='pdf'&&supported&&navigator.userActivation?.isActive!==false)share.click();
 }catch{
  note.textContent=download.hidden?'Unable to prepare the receipt. Please close and try again.':'Preview unavailable. Use Save PDF to open the receipt.';
 }
}

// Use a direct tap in the top-level window for file sharing in installed apps.
function showBackup({snapshot}){
 const dialog=document.getElementById('backupViewer');
 if(dialog.open)return;
 const share=dialog.querySelector('#shareBackup'),download=dialog.querySelector('a');
 const note=dialog.querySelector('[role=status]'),info=dialog.querySelector('small');
 let url;
 dialog.querySelector('#closeBackup').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  if(url)setTimeout(()=>URL.revokeObjectURL(url),60000);
  share.onclick=download.onclick=dialog.onclose=null;
  download.removeAttribute('href');info.textContent=note.textContent='';
 };
 share.hidden=download.hidden=true;
 dialog.showModal();
 try{
  const stamp=new Date().toISOString();
  const name='Private-Luxury-Ride-'+stamp.replace(/[:.]/g,'-');
  const rides=snapshot.privateRides||[];
  const body=JSON.stringify({format:'private-luxury-ride',version:1,savedAt:stamp,privateRides:rides,rideRates:snapshot.rideRates??null});
  const json=new File([body],name+'.json',{type:'application/json'});
  if(json.size>12*1024*1024){note.textContent='This backup exceeds the 12 MB import limit. Keep the app data on this device.';return}
  url=URL.createObjectURL(json);
  download.download=json.name;download.href=url;download.hidden=false;
  const supported=file=>{
   try{return !!navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))}catch{return false}
  };
  let file=json;
  const plain=()=>new File([body],name+'.txt',{type:'text/plain'});
  if(!supported(file)&&navigator.share)file=plain();
  info.textContent=rides.length+' saved '+(rides.length===1?'ride':'rides')+' and settings · '+Math.ceil(json.size/1024)+' KB';
  share.hidden=!supported(file);share.disabled=false;
  note.textContent=share.hidden?'Tap Download JSON, then verify the file in your downloads.':'Tap Share backup, then choose Save to Files on iPhone and tap Save.';
  if(!share.hidden&&file!==json)note.textContent+=' This device uses a .txt backup. Import Data accepts it directly.';
  share.onclick=async()=>{
   share.disabled=true;
   try{
    await navigator.share({files:[file]});
    if(dialog.open&&download.href===url)note.textContent='Check that the backup appears in your chosen folder before switching apps or clearing data.';
   }catch(e){
    if(!dialog.open||download.href!==url)return;
    if(e.name==='AbortError')note.textContent='Sharing canceled. Tap Share backup to try again.';
    else if(file===json&&supported(plain())){
     file=plain();note.textContent='Could not share JSON. Tap Share backup again for a .txt copy that Import Data can read.';
    }else note.textContent='Sharing did not start. Try Download JSON instead.';
   }finally{if(download.href===url)share.disabled=false}
  };
  download.onclick=()=>{note.textContent='Download requested. Verify the .json file in Downloads.'+(share.hidden?'':' If it is missing, use Share backup.')};
  if(share.hidden&&!matchMedia('(pointer: coarse)').matches&&!navigator.standalone)download.click();
 }catch{note.textContent='Unable to prepare a backup. Keep your data on this device and try again.'}
}

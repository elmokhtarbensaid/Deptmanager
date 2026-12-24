(()=>{
 const frame=document.querySelector('iframe');
 // Only dedicated keys belong to this calculator. Never accept keys from a frame.
 const key='public-rides.local.v1',legacy='public-rides.session.v1';
 const themeKey='public-rides.theme.v1';
 const colors={navy:'#0c111b',obsidian:'#0f1317',ivory:'#e6e3dc'};
 function paint(name){
  document.querySelector('meta[name="theme-color"]').content=colors[name];
  document.body.style.background=colors[name];
 }
 let theme='navy';
 try{const saved=localStorage.getItem(themeKey);if(Object.hasOwn(colors,saved))theme=saved}catch{}
 paint(theme);
 frame.addEventListener('load',()=>{
  const {port1,port2}=new MessageChannel();
  const send=(type,extra={})=>port1.postMessage({type,...extra});
  const installed=/* RELEASE */;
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
  window.addEventListener('online',()=>check());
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
  window.addEventListener('storage',event=>{
   if(event.key===key||event.key===null)conflict();
  });
  port1.onmessage=({data})=>{
   if(data.type==='check'){check(true);return}
   if(data.type==='update'&&available){
    location.replace('/rides/?release='+available.release+'&refresh='+Date.now());
    return;
   }
   if(data.type==='theme'&&Object.hasOwn(colors,data.value)){
    paint(data.value);
    try{localStorage.setItem(themeKey,data.value)}catch{send('themeError')}
    return;
   }
   if(data.type==='link'&&typeof data.url==='string'&&/^(mailto|sms):/.test(data.url)){
    location.href=data.url;return;
   }
   if(!['save','restore','clear'].includes(data.type))return;
   try{
    if(stale||localStorage.getItem(key)!==baseline)return conflict();
    if(data.type==='clear'){
     localStorage.removeItem(key);
     localStorage.removeItem(themeKey);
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
  check();
 },{once:true});
 frame.srcdoc=/* DOCUMENT */;
})();

(()=>{
 const frame=document.querySelector('iframe');
 // Only these two keys belong to this calculator. Never accept keys from a frame.
 const key='public-rides.local.v1',legacy='public-rides.session.v1';
 frame.addEventListener('load',()=>{
  const {port1,port2}=new MessageChannel();
  const send=(type,extra={})=>port1.postMessage({type,...extra});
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
   if(data.type==='link'&&typeof data.url==='string'&&/^(mailto|sms):/.test(data.url)){
    location.href=data.url;return;
   }
   if(!['save','restore','clear'].includes(data.type))return;
   try{
    if(stale||localStorage.getItem(key)!==baseline)return conflict();
    if(data.type==='clear'){
     localStorage.removeItem(key);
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
  send('load',{state,previous,unsaved});
 },{once:true});
 frame.srcdoc=/* DOCUMENT */;
})();

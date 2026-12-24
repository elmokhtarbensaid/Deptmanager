(()=>{
 const frame=document.querySelector('iframe');
 const key='public-rides.session.v1';
 frame.addEventListener('load',()=>{
  const {port1,port2}=new MessageChannel();
  let state=null;
  try{state=JSON.parse(sessionStorage.getItem(key))}catch{port1.postMessage({type:'volatile'})}
  port1.onmessage=({data})=>{
   if(data.type==='link'&&typeof data.url==='string'&&/^(mailto|sms):/.test(data.url)){
    location.href=data.url;return;
   }
   try{
    if(data.type==='save')sessionStorage.setItem(key,JSON.stringify(data.state));
    if(data.type==='clear'){sessionStorage.removeItem(key);location.reload()}
   }catch{port1.postMessage({type:'volatile'})}
  };
  frame.contentWindow.postMessage('init','*',[port2]);
  port1.postMessage({type:'load',state});
 },{once:true});
 frame.srcdoc=/* DOCUMENT */;
})();

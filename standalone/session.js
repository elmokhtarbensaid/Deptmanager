// The calculator runs in a unique sandbox origin. It can only send this tab's
// ride state over a dedicated port, never request an arbitrary storage key.
window.addEventListener('message',function boot(event){
 if(event.source!==parent||event.data!=='init'||!event.ports[0])return;
 window.removeEventListener('message',boot);
 const port=event.ports[0];
 port.onmessage=({data:msg})=>{
  if(msg.type==='volatile')document.getElementById('scope').textContent='Storage unavailable. Download receipts before refreshing or leaving.';
  if(msg.type==='load')run(msg.state,port);
 };
});
function run(state,port){
 const data={privateRides:state?.privateRides||[],rideRates:state?.rideRates||null};
 const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const billISO=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const billDateValid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
 const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent);
 const sendLink=url=>port.postMessage({type:'link',url});
 let timer;
 function notifyDebt(text){
  const status=document.getElementById('status');
  status.textContent=text;status.hidden=false;
  (document.querySelector('dialog[open]')||document.body).append(status);
  clearTimeout(timer);timer=setTimeout(()=>status.hidden=true,4500);
 }
 function ask(question){
  const modal=document.getElementById('confirmDelete');
  document.getElementById('question').textContent=question;
  modal.returnValue='no';modal.showModal();
  return new Promise(resolve=>modal.addEventListener('close',()=>resolve(modal.returnValue==='yes'),{once:true}));
 }
 document.getElementById('clear').onclick=async()=>{
  if(await ask('Clear all rides and settings in this tab?'))port.postMessage({type:'clear'});
 };
 function persist(){
  port.postMessage({type:'save',state:{privateRides:data.privateRides,rideRates:data.rideRates}});
  window.renderPrivateRides();return true;
 }
 /* CALCULATOR */
}

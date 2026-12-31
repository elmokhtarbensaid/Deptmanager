/* Independent release information for the installed Grocery List.
   Checking and applying an update never changes its share URL or stored records. */
(()=>{
'use strict';
const card=document.getElementById('groceryUpdateCard');
if(!card)return;
const installed=Number(card.dataset.installedBuild);
const check=document.getElementById('groceryCheckUpdates'),apply=document.getElementById('groceryApplyUpdate'),status=document.getElementById('groceryUpdateStatus');
const svc=navigator.serviceWorker;
let registrationPromise,latest=installed,busy=false;
function register(){
 if(!svc)return Promise.resolve(null);
 if(!registrationPromise)registrationPromise=svc.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{registrationPromise=null;return null});
 return registrationPromise;
}
function report(value){status.textContent=value}
function working(value){busy=value;check.disabled=value;apply.disabled=value}
async function checkUpdate(){
 if(busy)return;
 if(navigator.onLine===false){report('You’re offline. Reconnect and try again.');return}
 working(true);report('Checking for updates…');
 try{
  const url=new URL('./version.json',location.href);url.searchParams.set('check',String(Date.now()));
  const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)throw Error('Release check failed');
  const version=await response.json();if(!Number.isInteger(version.build)||version.build<1)throw Error('Invalid release information');
  latest=version.build;apply.hidden=latest<=installed;
  report(latest>installed?'Build '+latest+' is available.':'Up to date.');
  // Request a service worker update without activating or reloading the current app.
  if(latest>installed){const reg=await register();if(reg)reg.update().catch(()=>{})}
 }catch{report('Unable to check for updates. Please try again.')}
 finally{working(false)}
}
function waitForInstall(reg){
 if(!reg?.installing||reg.waiting)return Promise.resolve();
 const worker=reg.installing;
 return new Promise(resolve=>{
  let timer;
  const finished=()=>{clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve()};
  const changed=()=>{if(['installed','activated','redundant'].includes(worker.state))finished()};
  timer=setTimeout(finished,10000);worker.addEventListener('statechange',changed);changed();
 });
}
function activateWaiting(reg){
 if(!reg?.waiting||!svc)return Promise.resolve();
 const worker=reg.waiting;
 return new Promise(resolve=>{
  let timer;
  const finished=()=>{clearTimeout(timer);svc.removeEventListener('controllerchange',finished);resolve()};
  svc.addEventListener('controllerchange',finished);timer=setTimeout(finished,4000);
  try{worker.postMessage({type:'SKIP_WAITING'})}catch{finished()}
 });
}
async function applyUpdate(){
 if(busy||latest<=installed)return;
 if(navigator.onLine===false){report('Reconnect to install the update.');return}
 const state=window.groceryList?.updateState?.();
 if(state?.writing){report('Please wait for your grocery changes to finish saving.');return}
 if(state?.draft&&!confirm('Updating will reload this page. Discard the unsaved item or edit?'))return;
 working(true);report('Installing Build '+latest+'…');
 try{
  const reg=await register();if(reg){await reg.update().catch(()=>{});await waitForInstall(reg);await activateWaiting(reg)}
  const now=window.groceryList?.updateState?.();
  if(now?.writing){report('Your grocery changes are saving. Tap Update now again when they finish.');working(false);return}
  if(now?.draft&&!state?.draft&&!confirm('Discard the unsaved item or edit and reload?')){report('Update ready. Save your item before updating.');working(false);return}
  // Network-first navigation loads the current released page; hash/private link is unchanged.
  location.reload();
 }catch{report('Unable to install the update. Please try again.');working(false)}
}
check.addEventListener('click',checkUpdate);apply.addEventListener('click',applyUpdate);
register();
})();

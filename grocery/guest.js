const FIREBASE_CONFIG={
  "apiKey": "AIzaSyDpA3Mt0wPwSZiAcbAv4s-q4nXz0r89cBE",
  "authDomain": "personal-finance-manager-6fdaf.firebaseapp.com",
  "projectId": "personal-finance-manager-6fdaf",
  "storageBucket": "personal-finance-manager-6fdaf.firebasestorage.app",
  "messagingSenderId": "990437896599",
  "appId": "1:990437896599:web:fb13725b6fb9a95ce054d2"
};
const TOKEN=/^[a-f0-9]{64}$/;
const KEY='pfm-grocery-link-v1';
let saved='';
try{saved=localStorage.getItem(KEY)||''}catch{}
let token=location.hash.slice(1);
if(!TOKEN.test(token)&&TOKEN.test(saved)){token=saved;history.replaceState(null,'','#'+token)}
if(TOKEN.test(token)){try{localStorage.setItem(KEY,token)}catch{}}
const restore=document.getElementById('groceryRestore'),change=document.getElementById('groceryChangeList'),cancel=document.getElementById('groceryCancelList');
const connected=TOKEN.test(token);
restore.hidden=connected;change.hidden=!connected;cancel.hidden=!connected;
function parseListId(raw,origin){
 const value=String(raw||'').trim();
 if(/^[a-fA-F0-9]{64}$/.test(value))return value.toLowerCase();
 try{const url=new URL(value);if(url.origin===origin&&['/grocery','/grocery/'].includes(url.pathname)&&TOKEN.test(url.hash.slice(1)))return url.hash.slice(1)}catch{}
 return '';
}
change.addEventListener('click',()=>{restore.hidden=false;change.hidden=true;restore.elements.link.focus()});
cancel.addEventListener('click',()=>{restore.hidden=true;change.hidden=false;restore.reset();document.getElementById('groceryRestoreError').textContent=''});
restore.addEventListener('submit',e=>{e.preventDefault();
 const id=parseListId(restore.elements.link.value,location.origin),error=document.getElementById('groceryRestoreError');
 if(!id){error.textContent='Paste the complete List ID copied from the main app.';return}
 const state=window.groceryList?.updateState?.();
 if(state?.writing){error.textContent='Please wait for your changes to finish saving.';return}
 if(state?.draft&&!confirm('Switch grocery lists and discard the unsaved item?'))return;
 try{localStorage.setItem(KEY,id)}catch{}
 history.replaceState(null,'','#'+id);location.reload();
});
const install=document.getElementById('groceryInstall'),hint=document.getElementById('groceryInstallHint');
let promptEvent;
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)install.hidden=true;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e});
window.addEventListener('appinstalled',()=>{install.hidden=true;hint.hidden=true});
install.addEventListener('click',async()=>{
 if(promptEvent){try{await promptEvent.prompt();await promptEvent.userChoice}finally{promptEvent=null}}
 else{hint.hidden=false;hint.textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'In Safari, tap Share, then Add to Home Screen.':'Open your browser menu and choose Install app or Add to Home Screen.'}
});
const sdk="https://www.gstatic.com/firebasejs/13.5.1/";
try {
 const [app,firestore]=await Promise.all([import(sdk+"firebase-app.js"),import(sdk+"firebase-firestore.js")]);
 const instance=app.initializeApp(FIREBASE_CONFIG,"grocery-guest");
 window.groceryList.connectGuest(firestore,firestore.getFirestore(instance));
} catch(error) {
 const el=document.querySelector("[data-grocery-status]");if(el)el.textContent="Unable to connect. Reopen the link when online.";
}

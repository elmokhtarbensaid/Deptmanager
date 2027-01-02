const D=window.daret,S=window.daretShareCore;
const translations={
 en:{plan:'Daret plan',addPlan:'+ Add plan',planId:'Plan ID',cancel:'Cancel',connect:'Connect',forget:'Forget plan',retry:'Reconnect',install:'Install app',updates:'Check for updates',build:'Daret · Build 2',save:'Save',remove:'Undo record',none:'Enter the Plan ID provided by your family.',selectPlan:'Select plan',connecting:'Connecting…',online:'Live sync · connected',offline:'Offline · editing paused',unavailable:'Plan unavailable or sharing paused.',invalidId:'Enter the complete 64-character Plan ID.',unknown:'Shared plan',tracker:'Payment tracker',participant:'Participant',contribution:'Contribution',payout:'Payout',record:'Record',pending:'Pending',overdue:'Overdue',partial:'Partial',collected:'Collected',outstanding:'Outstanding',due:'Due',paid:'paid',completed:'Completed months',pool:'Monthly pool',memberAmount:'Per person',actualContribution:'Actual contribution date',actualPayout:'Actual payout date',amount:'Amount for this month',months:'Months to cover',single:'This month only',through:'through',monthCount:'months',total:'Total payment',confirmPayout:'Some contributions are outstanding. Confirm the full payout was actually made?',confirmRemove:'Undo this record?',invalidAmount:'Enter a valid amount (maximum the monthly contribution).',invalidDate:'Enter the actual payment date, not a future date.',changed:'The plan changed on another device. Close and reopen the editor.',saveFailed:'Could not save. Check your connection and try again.',saving:'Saving…',saved:'Saved and synchronized.',forgetConfirm:'Remove this Plan ID from this phone? The shared records will not be deleted.',installHint:'Use your browser menu to install the app or add it to the Home Screen.',iosHint:'In Safari, tap Share, then Add to Home Screen.',upToDate:'You have the latest version.',updateReady:'Update available. Close any editor, then check again to install.',updateFailed:'Could not check for updates.',noRecipient:'Not the recipient this month',pendingPayout:'Record payout'},
 fr:{plan:'Plan Daret',addPlan:'+ Ajouter un plan',planId:'Identifiant du plan',cancel:'Annuler',connect:'Connecter',forget:'Oublier le plan',retry:'Reconnecter',install:"Installer l’application",updates:'Vérifier les mises à jour',build:'Daret · Version 2',save:'Enregistrer',remove:'Annuler le paiement',none:'Saisissez l’identifiant du plan fourni par votre famille.',selectPlan:'Choisir un plan',connecting:'Connexion…',online:'Synchronisation en direct · connecté',offline:'Hors ligne · modifications suspendues',unavailable:'Plan indisponible ou partage suspendu.',invalidId:'Saisissez l’identifiant complet de 64 caractères.',unknown:'Plan partagé',tracker:'Suivi des paiements',participant:'Participant',contribution:'Cotisation',payout:'Versement',record:'Saisir',pending:'En attente',overdue:'En retard',partial:'Partiel',collected:'Collecté',outstanding:'Restant',due:'Échéance',paid:'payés',completed:'Mois terminés',pool:'Cagnotte mensuelle',memberAmount:'Par personne',actualContribution:'Date réelle de cotisation',actualPayout:'Date réelle du versement',amount:'Montant pour ce mois',months:'Mois à couvrir',single:'Ce mois seulement',through:'jusqu’à',monthCount:'mois',total:'Paiement total',confirmPayout:'Des cotisations restent à payer. Confirmer que la cagnotte complète a bien été versée ?',confirmRemove:'Annuler ce paiement ?',invalidAmount:'Saisissez un montant valide (au maximum la cotisation mensuelle).',invalidDate:'Saisissez la date réelle du paiement, sans date future.',changed:'Le plan a changé sur un autre appareil. Fermez puis rouvrez la fenêtre.',saveFailed:'Échec de l’enregistrement. Vérifiez votre connexion et réessayez.',saving:'Enregistrement…',saved:'Enregistré et synchronisé.',forgetConfirm:'Oublier cet identifiant sur ce téléphone ? Les données partagées seront conservées.',installHint:'Ouvrez le menu du navigateur pour installer ou ajouter à l’écran d’accueil.',iosHint:'Dans Safari, touchez Partager, puis Sur l’écran d’accueil.',upToDate:'Vous avez la dernière version.',updateReady:'Mise à jour disponible. Fermez la fenêtre de saisie puis vérifiez à nouveau.',updateFailed:'Impossible de vérifier les mises à jour.',noRecipient:'Ne reçoit pas la cagnotte ce mois-ci',pendingPayout:'Saisir le versement'},
 ar:{plan:'دارت',addPlan:'+ إضافة خطة',planId:'رمز الخطة',cancel:'إلغاء',connect:'اتصال',forget:'إزالة الخطة',retry:'إعادة الاتصال',install:'تثبيت التطبيق',updates:'التحقق من التحديثات',build:'دارت · الإصدار 2',save:'حفظ',remove:'إلغاء تسجيل الدفعة',none:'أدخلي رمز الخطة الذي حصلتِ عليه من العائلة.',selectPlan:'اختيار الخطة',connecting:'جارٍ الاتصال…',online:'متصل · مزامنة مباشرة',offline:'غير متصل · التعديل متوقف',unavailable:'الخطة غير متاحة أو تم إيقاف المشاركة.',invalidId:'أدخلي رمز الخطة الكامل المكون من 64 حرفًا.',unknown:'خطة مشتركة',tracker:'متابعة الدفعات',participant:'المشارك',contribution:'المساهمة',payout:'المبلغ المستلم',record:'تسجيل',pending:'لم يُدفع',overdue:'متأخر',partial:'جزئي',collected:'المبلغ المحصل',outstanding:'المبلغ المتبقي',due:'تاريخ الاستحقاق',paid:'دفعوا',completed:'الأشهر المكتملة',pool:'المجموع الشهري',memberAmount:'لكل شخص',actualContribution:'تاريخ دفع المساهمة الفعلي',actualPayout:'تاريخ تسليم المبلغ الفعلي',amount:'مبلغ هذا الشهر',months:'عدد الأشهر المدفوعة',single:'هذا الشهر فقط',through:'إلى غاية',monthCount:'أشهر',total:'إجمالي الدفعة',confirmPayout:'هناك مساهمات لم تُدفع بعد. هل تم فعلاً تسليم المبلغ الكامل؟',confirmRemove:'هل تريدين إلغاء تسجيل هذه الدفعة؟',invalidAmount:'أدخلي مبلغًا صحيحًا لا يتجاوز المساهمة الشهرية.',invalidDate:'أدخلي تاريخ الدفع الفعلي، وليس تاريخًا في المستقبل.',changed:'تم تعديل الخطة على جهاز آخر. أغلقي النافذة وافتحيها من جديد.',saveFailed:'تعذر الحفظ. تحققي من الاتصال وحاولي مجددًا.',saving:'جارٍ الحفظ…',saved:'تم الحفظ والمزامنة.',forgetConfirm:'هل تريدين إزالة رمز الخطة من هذا الهاتف؟ لن تُحذف السجلات المشتركة.',installHint:'افتحي قائمة المتصفح لتثبيت التطبيق أو إضافته إلى الشاشة الرئيسية.',iosHint:'في سفاري اضغطي على مشاركة ثم إضافة إلى الشاشة الرئيسية.',upToDate:'لديكِ أحدث إصدار.',updateReady:'يتوفر تحديث. أغلقي نافذة التسجيل ثم تحققي مرة أخرى.',updateFailed:'تعذر التحقق من التحديثات.',noRecipient:'ليس المستفيد في هذا الشهر',pendingPayout:'تسجيل التسليم'}
};
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}},put=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const stored=get('daret-lang-v1',null),browser=(navigator.language||'en').slice(0,2);
let lang=translations[stored]?stored:translations[browser]?browser:'en';
let plans=get('daret-plans-v1',[]);plans=Array.isArray(plans)?plans.filter(p=>S.isId(p?.id)).slice(0,100):[];
let selected=get('daret-selected-v1','');if(!plans.some(p=>p.id===selected))selected=plans[0]?.id||'';
let fb,db,stop=null,generation=0,group=null,revision=0,roundIndex=0,online=false,busy=false,editor=null,statusKey='connecting',messageKey='',extraKey='';
const t=k=>translations[lang][k]||translations.en[k]||k,locale=()=>lang==='ar'?'ar-MA':lang==='fr'?'fr-FR':'en-US';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=(g,n)=>new Intl.NumberFormat(locale(),{style:'currency',currency:g.currency}).format(n/100);
const date=(d,month=false)=>new Intl.DateTimeFormat(locale(),month?{year:'numeric',month:'long',timeZone:'UTC'}:{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const dialog=$('guestEditor'),form=$('editorForm');
function remember(){put('daret-plans-v1',plans);put('daret-selected-v1',selected)}
function setStatus(k){statusKey=k;$('sync').textContent=t(k);$('retryPlan').hidden=!selected||!['offline','unavailable'].includes(k)}
function message(k=''){messageKey=k;$('message').textContent=t(k);$('message').hidden=!k}
function extra(k=''){extraKey=k;$('extraStatus').textContent=t(k)}
function setLanguage(next){if(!translations[next])return;lang=next;put('daret-lang-v1',lang);document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';$('lang').value=lang;for(const e of document.querySelectorAll('[data-t]'))e.textContent=t(e.dataset.t);$('lang').setAttribute('aria-label',lang==='ar'?'اللغة':lang==='fr'?'Langue':'Language');document.title=lang==='ar'?'دارت':'Daret';setStatus(statusKey);message(messageKey);extra(extraKey);render()}
function currentIndex(g){const now=today().slice(0,7);let i=g.rounds.findIndex((_,j)=>D.dueDate(g.start,j).slice(0,7)===now);if(i<0)i=g.rounds.findIndex((_,j)=>{const r=D.round(g,j);return !r.payout||r.collected<r.pot});return i<0?g.rounds.length-1:i}
function renderPlans(){
 $('plans').innerHTML=plans.length?plans.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selected?'selected':'')+'>'+esc(p.name?p.name+(p.start?' · '+date(p.start,true):''):t('unknown')+' · '+p.id.slice(0,6))+'</option>').join(''):'<option value="">'+esc(t('selectPlan'))+'</option>';
 $('plans').disabled=busy||!plans.length;$('forgetPlan').hidden=!selected;$('addPlan').disabled=busy;$('forgetPlan').disabled=busy;
}
function render(){
 renderPlans();
 if(!group){$('tracker').innerHTML=selected?'':'<section class="panel"><p>'+esc(t('none'))+'</p></section>';return}
 const g=group,r=D.round(g,roundIndex),s=D.summary(g),raw=g.rounds[roundIndex],disabled=online&&!busy?'':'disabled';
 const metric=(label,value,sub='')=>'<div class="metric"><small>'+esc(label)+'</small><b>'+esc(value)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>';
 const rows=g.order.map((id,i)=>{
  const m=g.members.find(x=>x.id===id),p=raw.payments.find(x=>x.member===id),full=p?.amount===g.amount,late=r.due<today()&&!full;
  const sub=p?date(p.date)+(!full?' · '+t('partial'):''):t(late?'overdue':'pending');
  const contribution='<button class="secondary payment" type="button" data-member="'+esc(id)+'" '+disabled+' aria-label="'+esc(t('contribution')+' · '+m.name)+'"><strong class="'+(full?'paid':'')+'">'+esc(p?(full?'✓ ':'')+fmt(g,p.amount):t('record'))+'</strong><small class="'+(late?'late':'')+'">'+esc(sub)+'</small></button>';
  const payout=id===r.recipient.id?'<button class="'+(r.payout?'secondary':'primary')+' payment" data-payout type="button" '+disabled+' aria-label="'+esc(t('payout')+' · '+m.name)+'"><strong class="'+(r.payout?'paid':'')+'">'+esc(r.payout?'✓ '+fmt(g,r.pot):t('record'))+'</strong><small>'+esc(r.payout?date(r.payout):fmt(g,r.pot))+'</small></button>':'<span class="dash" aria-label="'+esc(t('noRecipient'))+'">—</span>';
  return '<div class="tracker-row" role="row"><div class="person" role="rowheader">'+esc(m.name)+'<small>'+esc(date(D.dueDate(g.start,i),true))+'</small></div><div role="cell">'+contribution+'</div><div role="cell">'+payout+'</div></div>'
 }).join('');
 const options=g.rounds.map((_,i)=>{const x=D.round(g,i);return '<option value="'+i+'" '+(i===roundIndex?'selected':'')+'>'+esc(date(x.due,true)+' · '+x.recipient.name+(x.payout?' ✓':''))+'</option>'}).join('');
 $('tracker').innerHTML='<section class="panel head"><h2>'+esc(g.name)+'</h2><small>'+esc(date(g.start,true)+' – '+date(D.dueDate(g.start,g.members.length-1),true))+'</small><div class="metrics">'+metric(t('memberAmount'),fmt(g,g.amount))+metric(t('pool'),fmt(g,r.pot),s.completed+' / '+g.members.length+' '+t('completed'))+'</div></section><section class="panel"><div class="head"><h2>'+esc(t('tracker'))+'</h2><select id="round" aria-label="'+esc(t('tracker'))+'">'+options+'</select></div><div role="table"><div class="tracker-row columns" role="row"><span role="columnheader">'+esc(t('participant'))+'</span><span role="columnheader">'+esc(t('contribution'))+'</span><span role="columnheader">'+esc(t('payout'))+'</span></div>'+rows+'</div><div class="metrics">'+metric(t('collected'),fmt(g,r.collected),r.paid+' / '+g.members.length+' '+t('paid'))+metric(t('outstanding'),fmt(g,r.pot-r.collected),t('due')+' '+date(r.due))+'</div><div class="progress" role="progressbar" aria-label="'+esc(t('collected'))+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(r.collected/r.pot*100)+'"><span style="width:'+Math.min(100,r.collected/r.pot*100)+'%"></span></div></section>';
 $('round').onchange=e=>{roundIndex=Number(e.target.value);render()};
}
function watch(){
 generation++;const stamp=generation;stop?.();stop=null;group=null;revision=0;online=false;roundIndex=0;render();message();
 if(!selected){setStatus('none');$('connectForm').hidden=false;return}
 $('connectForm').hidden=true;setStatus('connecting');if(!fb||!db)return;
 stop=fb.onSnapshot(fb.doc(db,'daretShares',selected),{includeMetadataChanges:true},snap=>{
  if(stamp!==generation)return;
  if(snap.metadata.hasPendingWrites)return;
  if(snap.metadata.fromCache){online=false;setStatus('offline');render();return}
  try{if(!snap.exists()||snap.data().enabled!==true)throw Error('Unavailable');const d=snap.data(),next=S.decode(d);if(!group)roundIndex=currentIndex(next);else roundIndex=Math.min(roundIndex,next.rounds.length-1);group=next;revision=d.revision;online=true;const plan=plans.find(p=>p.id===selected);if(plan){plan.name=next.name;plan.start=next.start;remember()}setStatus('online');message();render()}
  catch{group=null;online=false;setStatus('unavailable');message('unavailable');if(dialog.open&&!busy)dialog.close();render()}
 },()=>{if(stamp!==generation)return;online=false;group=null;setStatus('unavailable');message('unavailable');if(dialog.open&&!busy)dialog.close();render()})
}
$('addPlan').onclick=()=>{$('connectForm').hidden=false;$('connectForm').elements.id.focus()};
$('cancelConnect').onclick=()=>{$('connectForm').hidden=!!selected;$('connectForm').reset();message()};
$('connectForm').onsubmit=e=>{e.preventDefault();if(busy)return;const id=e.target.elements.id.value.trim().toLowerCase();if(!S.isId(id)){message('invalidId');return}if(!plans.some(p=>p.id===id))plans.push({id,name:''});selected=id;remember();e.target.reset();watch()};
$('plans').onchange=e=>{if(busy)return;selected=e.target.value;remember();watch()};
$('retryPlan').onclick=()=>{if(!busy)watch()};
$('forgetPlan').onclick=()=>{if(busy||!confirm(t('forgetConfirm')))return;plans=plans.filter(p=>p.id!==selected);selected=plans[0]?.id||'';remember();watch()};
$('lang').onchange=e=>{if(dialog.open||busy){$('lang').value=lang;return}setLanguage(e.target.value)};
function openPayment(member){
 if(!group||!online||busy)return;
 const g=group,i=roundIndex,r=D.round(g,i),p=member?g.rounds[i].payments.find(x=>x.member===member):g.rounds[i].payout;
 editor={g,i,member,p,revision,selected,generation};$('editorTitle').textContent=t(member?'contribution':'payout')+' · '+(member?g.members.find(m=>m.id===member).name:r.recipient.name);
 const count=member?D.advanceCount(g,i,member):0;
 const advance=count>1?'<label>'+esc(t('months'))+'<select name="months"><option value="1">'+esc(t('single'))+'</option>'+Array.from({length:count-1},(_,j)=>'<option value="'+(j+2)+'">'+esc((j+2)+' '+t('monthCount')+' · '+t('through')+' '+date(D.dueDate(g.start,i+j+1),true))+'</option>').join('')+'</select></label><div id="advanceTotal" hidden></div>':'';
 $('fields').innerHTML=(member?advance+'<label>'+esc(t('amount')+' ('+g.currency+')')+'<input type="number" name="amount" min=".01" max="'+g.amount/100+'" step=".01" inputmode="decimal" required value="'+(p?p.amount/100:g.amount/100)+'"></label>':'<p>'+esc(t('pool'))+' <strong>'+esc(fmt(g,r.pot))+'</strong></p>')+'<label>'+esc(t(member?'actualContribution':'actualPayout'))+'<input type="date" name="date" max="'+today()+'" required value="'+esc(member?p?.date||today():p||today())+'"></label>';
 $('remove').hidden=!p;$('editorError').hidden=true;
 const months=form.elements.months;if(months)months.onchange=()=>{const n=Number(months.value),amount=form.elements.amount;amount.readOnly=n>1;if(n>1)amount.value=g.amount/100;$('advanceTotal').textContent=t('total')+': '+fmt(g,n*g.amount);$('advanceTotal').hidden=n===1};
 dialog.showModal()
}
$('tracker').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.hasAttribute('data-member'))openPayment(b.dataset.member);else if(b.hasAttribute('data-payout'))openPayment(null)};
function editorError(key){$('editorError').textContent=t(key);$('editorError').hidden=false}
function setBusy(value){busy=value;for(const b of form.querySelectorAll('button'))b.disabled=value;$('lang').disabled=value;render()}
async function save(undo=false){
 if(busy||!editor)return;
 const e=editor;if(!online||e.generation!==generation||e.selected!==selected||e.revision!==revision){editorError('changed');return}
 let next;try{
  if(undo){if(!confirm(t('confirmRemove')))return;next=e.member?D.setPayment(e.g,e.i,e.member,null):D.setPayout(e.g,e.i,null)}
  else{const when=form.elements.date.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(when)||when>today()){editorError('invalidDate');return}
   if(e.member){const n=Number(form.elements.months?.value||1),raw=form.elements.amount.value,cents=Math.round(Number(raw)*100);if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isSafeInteger(cents)||cents<1||cents>e.g.amount){editorError('invalidAmount');return}
    next=n>1?D.setAdvance(e.g,e.i,e.member,n,when):D.setPayment(e.g,e.i,e.member,{amount:cents,date:when})
   }else{const r=D.round(e.g,e.i);if(r.collected<r.pot&&!confirm(t('confirmPayout')))return;next=D.setPayout(e.g,e.i,when)}
  }
  const mutation=S.mutation(e.g,next);if(!mutation){dialog.close();return}
  setBusy(true);$('editorError').hidden=true;setStatus('saving');
  await fb.runTransaction(db,async tx=>{const target=fb.doc(db,'daretShares',e.selected),snap=await tx.get(target),d=snap.data();if(!snap.exists()||d.enabled!==true||d.revision!==e.revision)throw Error('changed');tx.update(target,{payments:mutation.payments,payouts:mutation.payouts,change:mutation.change,revision:e.revision+1,updatedAt:fb.serverTimestamp()})});
  if(e.generation===generation){if(revision===e.revision){group=next;revision=e.revision+1}dialog.close();setStatus('online');extra('saved')}
 }catch(err){editorError(err.message==='changed'?'changed':'saveFailed');if(online)setStatus('online')}
 finally{setBusy(false)}
}
form.onsubmit=e=>{e.preventDefault();save()};$('remove').onclick=()=>save(true);$('cancel').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
window.addEventListener('offline',()=>{online=false;setStatus('offline');render()});window.addEventListener('online',()=>{if(!busy)watch()});
let promptInstall,registration;
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)$('install').hidden=true;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstall=e});
window.addEventListener('appinstalled',()=>{$('install').hidden=true;extra()});
$('install').onclick=async()=>{if(promptInstall){try{await promptInstall.prompt();await promptInstall.userChoice}finally{promptInstall=null}}else extra(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'iosHint':'installHint')};
$('updates').onclick=async()=>{if(!registration){extra('updateFailed');return}try{await registration.update();const latest=await fetch('./version.json',{cache:'no-store'}).then(r=>r.json());if(registration.waiting){if(busy||dialog.open){extra('updateReady');return}navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});registration.waiting.postMessage({type:'SKIP_WAITING'});return}extra(latest.build>2?'updateReady':'upToDate')}catch{extra('updateFailed')}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(r=>registration=r).catch(()=>{});
setLanguage(lang);watch();
const FIREBASE_CONFIG={apiKey:"AIzaSyDpA3Mt0wPwSZiAcbAv4s-q4nXz0r89cBE",authDomain:"personal-finance-manager-6fdaf.firebaseapp.com",projectId:"personal-finance-manager-6fdaf",storageBucket:"personal-finance-manager-6fdaf.firebasestorage.app",messagingSenderId:"990437896599",appId:"1:990437896599:web:fb13725b6fb9a95ce054d2"};
try{const sdk="https://www.gstatic.com/firebasejs/13.5.1/";const [app,firestore]=await Promise.all([import(sdk+"firebase-app.js"),import(sdk+"firebase-firestore.js")]);fb=firestore;db=fb.getFirestore(app.initializeApp(FIREBASE_CONFIG,"daret-guest"));watch()}catch{setStatus('offline');message('unavailable')}

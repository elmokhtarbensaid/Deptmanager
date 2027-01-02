const D=window.daret,S=window.daretShareCore;
const translations={
 en:{plan:'Daret plan',addPlan:'+ Add plan',planId:'Plan ID',cancel:'Cancel',connect:'Connect',forget:'Forget plan',retry:'Reconnect',install:'Install app',updates:'Check for updates',build:'Daret · Build 6',save:'Save',remove:'Undo record',none:'Enter the Plan ID provided by your family.',selectPlan:'Select plan',connecting:'Connecting…',online:'Live sync · connected',offline:'Offline · editing paused',unavailable:'Plan unavailable or sharing paused.',invalidId:'Enter the complete 64-character Plan ID.',unknown:'Shared plan',tracker:'Payment tracker',participant:'Participant',contribution:'Contribution',payout:'Payout',record:'Record',pending:'Pending',overdue:'Overdue',partial:'Partial',collected:'Collected',outstanding:'Outstanding',due:'Due',paid:'paid',completed:'Completed months',pool:'Monthly pool',memberAmount:'Per person',actualContribution:'Actual contribution date',actualPayout:'Actual payout date',amount:'Amount for this month',months:'Months to cover',single:'This month only',through:'through',monthCount:'months',total:'Total payment',confirmPayout:'Some contributions are outstanding. Confirm the full payout was actually made?',confirmRemove:'Undo this record?',invalidAmount:'Enter a valid amount (maximum the monthly contribution).',invalidDate:'Enter the actual payment date, not a future date.',changed:'The plan changed on another device. Close and reopen the editor.',saveFailed:'Could not save. Check your connection and try again.',saving:'Saving…',saved:'Saved and synchronized.',forgetConfirm:'Remove this Plan ID from this phone? The shared records will not be deleted.',installHint:'Use your browser menu to install the app or add it to the Home Screen.',iosHint:'In Safari, tap Share, then Add to Home Screen.',upToDate:'You have the latest version.',updateReady:'Update available. Close any editor, then check again to install.',updateFailed:'Could not check for updates.',noRecipient:'Not the recipient this month',pendingPayout:'Record payout'},
 fr:{plan:'Plan Daret',addPlan:'+ Ajouter un plan',planId:'Identifiant du plan',cancel:'Annuler',connect:'Connecter',forget:'Oublier le plan',retry:'Reconnecter',install:"Installer l’application",updates:'Vérifier les mises à jour',build:'Daret · Version 6',save:'Enregistrer',remove:'Annuler le paiement',none:'Saisissez l’identifiant du plan fourni par votre famille.',selectPlan:'Choisir un plan',connecting:'Connexion…',online:'Synchronisation en direct · connecté',offline:'Hors ligne · modifications suspendues',unavailable:'Plan indisponible ou partage suspendu.',invalidId:'Saisissez l’identifiant complet de 64 caractères.',unknown:'Plan partagé',tracker:'Suivi des paiements',participant:'Participant',contribution:'Cotisation',payout:'Versement',record:'Saisir',pending:'En attente',overdue:'En retard',partial:'Partiel',collected:'Collecté',outstanding:'Restant',due:'Échéance',paid:'payés',completed:'Mois terminés',pool:'Cagnotte mensuelle',memberAmount:'Par personne',actualContribution:'Date réelle de cotisation',actualPayout:'Date réelle du versement',amount:'Montant pour ce mois',months:'Mois à couvrir',single:'Ce mois seulement',through:'jusqu’à',monthCount:'mois',total:'Paiement total',confirmPayout:'Des cotisations restent à payer. Confirmer que la cagnotte complète a bien été versée ?',confirmRemove:'Annuler ce paiement ?',invalidAmount:'Saisissez un montant valide (au maximum la cotisation mensuelle).',invalidDate:'Saisissez la date réelle du paiement, sans date future.',changed:'Le plan a changé sur un autre appareil. Fermez puis rouvrez la fenêtre.',saveFailed:'Échec de l’enregistrement. Vérifiez votre connexion et réessayez.',saving:'Enregistrement…',saved:'Enregistré et synchronisé.',forgetConfirm:'Oublier cet identifiant sur ce téléphone ? Les données partagées seront conservées.',installHint:'Ouvrez le menu du navigateur pour installer ou ajouter à l’écran d’accueil.',iosHint:'Dans Safari, touchez Partager, puis Sur l’écran d’accueil.',upToDate:'Vous avez la dernière version.',updateReady:'Mise à jour disponible. Fermez la fenêtre de saisie puis vérifiez à nouveau.',updateFailed:'Impossible de vérifier les mises à jour.',noRecipient:'Ne reçoit pas la cagnotte ce mois-ci',pendingPayout:'Saisir le versement'},
 ar:{plan:'دارت',addPlan:'+ إضافة خطة',planId:'رمز الخطة',cancel:'إلغاء',connect:'اتصال',forget:'إزالة الخطة',retry:'إعادة الاتصال',install:'تثبيت التطبيق',updates:'التحقق من التحديثات',build:'دارت · الإصدار 6',save:'حفظ',remove:'إلغاء تسجيل الدفعة',none:'أدخلي رمز الخطة الذي حصلتِ عليه من العائلة.',selectPlan:'اختيار الخطة',connecting:'جارٍ الاتصال…',online:'متصل · مزامنة مباشرة',offline:'غير متصل · التعديل متوقف',unavailable:'الخطة غير متاحة أو تم إيقاف المشاركة.',invalidId:'أدخلي رمز الخطة الكامل المكون من 64 حرفًا.',unknown:'خطة مشتركة',tracker:'متابعة الدفعات',participant:'المشارك',contribution:'المساهمة',payout:'المبلغ المستلم',record:'تسجيل',pending:'لم يُدفع',overdue:'متأخر',partial:'جزئي',collected:'المبلغ المحصل',outstanding:'المبلغ المتبقي',due:'تاريخ الاستحقاق',paid:'دفعوا',completed:'الأشهر المكتملة',pool:'المجموع الشهري',memberAmount:'لكل شخص',actualContribution:'تاريخ دفع المساهمة الفعلي',actualPayout:'تاريخ تسليم المبلغ الفعلي',amount:'مبلغ هذا الشهر',months:'عدد الأشهر المدفوعة',single:'هذا الشهر فقط',through:'إلى غاية',monthCount:'أشهر',total:'إجمالي الدفعة',confirmPayout:'هناك مساهمات لم تُدفع بعد. هل تم فعلاً تسليم المبلغ الكامل؟',confirmRemove:'هل تريدين إلغاء تسجيل هذه الدفعة؟',invalidAmount:'أدخلي مبلغًا صحيحًا لا يتجاوز المساهمة الشهرية.',invalidDate:'أدخلي تاريخ الدفع الفعلي، وليس تاريخًا في المستقبل.',changed:'تم تعديل الخطة على جهاز آخر. أغلقي النافذة وافتحيها من جديد.',saveFailed:'تعذر الحفظ. تحققي من الاتصال وحاولي مجددًا.',saving:'جارٍ الحفظ…',saved:'تم الحفظ والمزامنة.',forgetConfirm:'هل تريدين إزالة رمز الخطة من هذا الهاتف؟ لن تُحذف السجلات المشتركة.',installHint:'افتحي قائمة المتصفح لتثبيت التطبيق أو إضافته إلى الشاشة الرئيسية.',iosHint:'في سفاري اضغطي على مشاركة ثم إضافة إلى الشاشة الرئيسية.',upToDate:'لديكِ أحدث إصدار.',updateReady:'يتوفر تحديث. أغلقي نافذة التسجيل ثم تحققي مرة أخرى.',updateFailed:'تعذر التحقق من التحديثات.',noRecipient:'ليس المستفيد في هذا الشهر',pendingPayout:'تسجيل التسليم'}
};
// Shared group management uses the same rotating-savings core as the main tab.
const adminTranslations={
 en:{settings:'Group settings',groupName:'Group name',currency:'Currency',start:'First contribution date',people:'Participants',peopleHint:'One name per line',order:'Payout order',manual:'Use names in the order entered',lottery:'Random draw',priority:'Reserve positions, draw remaining',requests:'Requested positions',addRequest:'+ Add request',choosePerson:'Select participant',position:'Position',removeRequest:'Remove request',locked:'Order, participants, amount, currency and start date are locked while payments exist or a subsequent cycle exists.',spin:'Spin',spinConfirm:'Reserved positions stay fixed:',spinRemaining:'Redraw the {n} remaining positions?',spinAll:'No positions are reserved. Redraw all {n} participants?',spinFew:'At least two unreserved positions are needed.',spinLocked:'Payout order is locked.',invalidSettings:'Enter valid unique participants, amounts, dates and reserved positions.',newCycle:'+ New cycle',nextCycle:'Next cycle ›',cycleConfirm:'Start the new cycle and preserve the previous cycle’s records?',personal:'My Daret',myPerson:'Tracked participant',notParticipating:'Not participating',myPaid:'Paid',myPayout:'My payout',received:'Received',remaining:'Remaining',schedule:'Payout order',reserved:'Reserved',pdf:'PDF',pdfFailed:'Could not generate the PDF.',drawConfirm:'Save this payout order?',cycleStart:'Start next cycle'},
 fr:{settings:'Paramètres du groupe',groupName:'Nom du groupe',currency:'Devise',start:'Date de première cotisation',people:'Participants',peopleHint:'Un nom par ligne',order:'Ordre des versements',manual:'Utiliser les noms dans l’ordre saisi',lottery:'Tirage au sort',priority:'Réserver les positions, tirer le reste',requests:'Positions demandées',addRequest:'+ Ajouter une demande',choosePerson:'Choisir un participant',position:'Position',removeRequest:'Supprimer la demande',locked:'L’ordre, les participants, le montant, la devise et la date de début sont verrouillés si des paiements ou un cycle suivant existent.',spin:'Relancer',spinConfirm:'Les positions réservées restent fixes :',spinRemaining:'Relancer les {n} positions restantes ?',spinAll:'Aucune position réservée. Relancer le tirage des {n} participants ?',spinFew:'Au moins deux positions libres sont nécessaires.',spinLocked:'L’ordre des versements est verrouillé.',invalidSettings:'Saisissez des participants uniques, des montants, dates et positions valides.',newCycle:'+ Nouveau cycle',nextCycle:'Cycle suivant ›',cycleConfirm:'Démarrer un nouveau cycle en conservant les anciens paiements ?',personal:'Mon Daret',myPerson:'Participant suivi',notParticipating:'Non participant',myPaid:'Cotisé',myPayout:'Mon versement',received:'Reçu',remaining:'Restant',schedule:'Ordre des versements',reserved:'Réservé',pdf:'PDF',pdfFailed:'Impossible de générer le PDF.',drawConfirm:'Enregistrer cet ordre de versement ?',cycleStart:'Démarrer le cycle suivant'},
 ar:{settings:'إعدادات المجموعة',groupName:'اسم المجموعة',currency:'العملة',start:'تاريخ أول مساهمة',people:'المشاركون',peopleHint:'اسم واحد في كل سطر',order:'ترتيب الاستلام',manual:'حسب ترتيب الأسماء المدخلة',lottery:'قرعة عشوائية',priority:'حجز المراتب وقرعة للباقي',requests:'المراتب المطلوبة',addRequest:'+ إضافة طلب',choosePerson:'اختيار المشارك',position:'المرتبة',removeRequest:'حذف الطلب',locked:'يُقفل الترتيب والمشاركون والمبلغ والعملة وتاريخ البداية عند تسجيل دفعة أو وجود دورة تالية.',spin:'إعادة القرعة',spinConfirm:'ستظل المراتب المحجوزة ثابتة:',spinRemaining:'إعادة قرعة المراتب المتبقية وعددها {n}؟',spinAll:'لا توجد مراتب محجوزة. إعادة قرعة جميع المشاركين وعددهم {n}؟',spinFew:'يجب توفر مرتبتين غير محجوزتين على الأقل.',spinLocked:'ترتيب الاستلام مقفل.',invalidSettings:'أدخلي أسماء غير مكررة ومبالغ وتواريخ ومراتب صحيحة.',newCycle:'+ دورة جديدة',nextCycle:'الدورة التالية ›',cycleConfirm:'بدء دورة جديدة مع الاحتفاظ بسجلات الدورة السابقة؟',personal:'دارتي',myPerson:'المشارك المتابَع',notParticipating:'غير مشارك',myPaid:'المدفوع',myPayout:'المبلغ المستحق لي',received:'المستلم',remaining:'المتبقي',schedule:'ترتيب الاستلام',reserved:'محجوز',pdf:'PDF',pdfFailed:'تعذر إنشاء ملف PDF.',drawConfirm:'حفظ ترتيب الاستلام؟',cycleStart:'بدء الدورة التالية'}
};
for(const language of Object.keys(translations))Object.assign(translations[language],adminTranslations[language]);
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}},put=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const stored=get('daret-lang-v1',null),browser=(navigator.language||'en').slice(0,2);
let lang=translations[stored]?stored:translations[browser]?browser:'en';
let plans=get('daret-plans-v1',[]);plans=Array.isArray(plans)?plans.filter(p=>S.isId(p?.id)).slice(0,100):[];
let selected=get('daret-selected-v1','');if(!plans.some(p=>p.id===selected))selected=plans[0]?.id||'';
let fb,db,stop=null,generation=0,group=null,revision=0,roundIndex=0,online=false,busy=false,editor=null,statusKey='connecting',messageKey='',extraKey='',nextToken='';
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
 const personalOpen=$('personal')?.open,scheduleOpen=$('schedule')?.open;
 const draw=D.spinInfo(g),locked=draw.locked||!!nextToken,free=draw.free.length;
 const spinText=t('spin')+(draw.fixed.length?' ('+free+')':'');
 const spinReason=locked?t('spinLocked'):free<2?t('spinFew'):t(draw.fixed.length?'spinRemaining':'spinAll').replace('{n}',free);
 const reservedSummary=draw.fixed.length?'<small class="reserved-summary">'+esc(t('reserved')+': '+draw.fixed.map(x=>'#'+x.position+' '+x.name).join(' · '))+'</small>':'';
 const cycleAction=nextToken?'<button type="button" class="secondary" data-action="next" '+disabled+'>'+esc(t('nextCycle'))+'</button>':D.cycleComplete(g)?'<button type="button" class="primary" data-action="cycle" '+disabled+'>'+esc(t('newCycle'))+'</button>':'<button type="button" class="secondary" data-action="spin" title="'+esc(spinReason)+'" aria-label="'+esc(spinReason)+'" '+(locked||free<2?'disabled':disabled)+'>↻ '+esc(spinText)+'</button>';
 const orderList=g.order.map((id,i)=>'<div class="order-row"><b>'+esc((i+1)+'. '+g.members.find(m=>m.id===id).name)+'</b><small>'+esc(date(D.dueDate(g.start,i),true))+(g.reservations?.some(x=>x.member===id)?' · '+esc(t('reserved')):'')+'</small></div>').join('');

 const metric=(label,value,sub='')=>'<div class="metric"><small>'+esc(label)+'</small><b>'+esc(value)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>';
 const rows=g.order.map((id,i)=>{
  const m=g.members.find(x=>x.id===id),p=raw.payments.find(x=>x.member===id),full=p?.amount===g.amount,late=r.due<today()&&!full;
  const sub=p?date(p.date)+(!full?' · '+t('partial'):''):t(late?'overdue':'pending');
  const contribution='<button class="secondary payment" type="button" data-member="'+esc(id)+'" '+disabled+' aria-label="'+esc(t('contribution')+' · '+m.name)+'"><strong class="'+(full?'paid':'')+'">'+esc(p?(full?'✓ ':'')+fmt(g,p.amount):t('record'))+'</strong><small class="'+(late?'late':'')+'">'+esc(sub)+'</small></button>';
  const payout=id===r.recipient.id?'<button class="'+(r.payout?'secondary':'primary')+' payment" data-payout type="button" '+disabled+' aria-label="'+esc(t('payout')+' · '+m.name)+'"><strong class="'+(r.payout?'paid':'')+'">'+esc(r.payout?'✓ '+fmt(g,r.pot):t('record'))+'</strong><small>'+esc(r.payout?date(r.payout):fmt(g,r.pot))+'</small></button>':'<span class="dash" aria-label="'+esc(t('noRecipient'))+'">—</span>';
  return '<div class="tracker-row" role="row"><div class="person" role="rowheader">'+esc(m.name)+'<small>'+esc(date(D.dueDate(g.start,i),true))+(draw.fixed.some(x=>x.position===i+1)?' · '+esc(t('reserved'))+' #'+(i+1):'')+'</small></div><div role="cell">'+contribution+'</div><div role="cell">'+payout+'</div></div>'
 }).join('');
 const options=g.rounds.map((_,i)=>{const x=D.round(g,i);return '<option value="'+i+'" '+(i===roundIndex?'selected':'')+'>'+esc(date(x.due,true)+' · '+x.recipient.name+(x.payout?' ✓':''))+'</option>'}).join('');
 const personal='<details class="panel" id="personal" '+(personalOpen?'open':'')+'><summary><b>'+esc(t('personal'))+'</b></summary><label>'+esc(t('myPerson'))+'<select id="mine" '+disabled+'><option value="">'+esc(t('notParticipating'))+'</option>'+g.members.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===g.mine?'selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></label>'+(g.mine?'<div class="metrics">'+metric(t('myPaid'),fmt(g,s.paid),t('remaining')+' '+fmt(g,s.expected-s.paid))+metric(t('myPayout'),fmt(g,r.pot),date(D.dueDate(g.start,s.mineIndex),true))+metric(t('received'),fmt(g,s.received))+'</div>':'')+'</details>';
 const schedule='<details class="panel" id="schedule" '+(scheduleOpen?'open':'')+'><summary><b>'+esc(t('schedule'))+'</b></summary>'+orderList+'</details>';
 $('tracker').innerHTML='<section class="panel head"><div class="row group-actions"><h2 class="grow">'+esc(g.name)+'</h2><button type="button" class="secondary" data-action="settings" '+disabled+'>'+esc(t('settings'))+'</button><button type="button" class="secondary" data-action="pdf">'+esc(t('pdf'))+'</button></div><small>'+esc(date(g.start,true)+' – '+date(D.dueDate(g.start,g.members.length-1),true))+'</small><div class="metrics">'+metric(t('memberAmount'),fmt(g,g.amount))+metric(t('pool'),fmt(g,r.pot),s.completed+' / '+g.members.length+' '+t('completed'))+'</div></section>'+personal+schedule+'<section class="panel"><div class="head"><h2>'+esc(t('tracker'))+'</h2><div class="round-controls"><select id="round" aria-label="'+esc(t('tracker'))+'">'+options+'</select>'+cycleAction+'</div>'+reservedSummary+'</div><div role="table"><div class="tracker-row columns" role="row"><span role="columnheader">'+esc(t('participant'))+'</span><span role="columnheader">'+esc(t('contribution'))+'</span><span role="columnheader">'+esc(t('payout'))+'</span></div>'+rows+'</div><div class="metrics">'+metric(t('collected'),fmt(g,r.collected),r.paid+' / '+g.members.length+' '+t('paid'))+metric(t('outstanding'),fmt(g,r.pot-r.collected),t('due')+' '+date(r.due))+'</div><div class="progress" role="progressbar" aria-label="'+esc(t('collected'))+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(r.collected/r.pot*100)+'"><span style="width:'+Math.min(100,r.collected/r.pot*100)+'%"></span></div></section>';
 $('round').onchange=e=>{roundIndex=Number(e.target.value);render()};$('mine').onchange=e=>directSettings({...group,mine:e.target.value||null});
}
function watch(){
 generation++;const stamp=generation;stop?.();stop=null;group=null;revision=0;nextToken='';online=false;roundIndex=0;render();message();
 if(!selected){setStatus('none');$('connectForm').hidden=false;return}
 $('connectForm').hidden=true;setStatus('connecting');if(!fb||!db)return;
 stop=fb.onSnapshot(fb.doc(db,'daretShares',selected),{includeMetadataChanges:true},snap=>{
  if(stamp!==generation)return;
  if(snap.metadata.hasPendingWrites)return;
  if(snap.metadata.fromCache){online=false;setStatus('offline');render();return}
  try{if(!snap.exists()||snap.data().enabled!==true)throw Error('Unavailable');const d=snap.data(),next=S.decode(d);if(!group)roundIndex=currentIndex(next);else roundIndex=Math.min(roundIndex,next.rounds.length-1);group=next;revision=d.revision;nextToken=S.isId(d.nextToken)?d.nextToken:'';if(nextToken&&!plans.some(p=>p.id===nextToken))plans.push({id:nextToken,name:next.name});online=true;const plan=plans.find(p=>p.id===selected);if(plan){plan.name=next.name;plan.start=next.start;remember()}setStatus('online');message();render()}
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
 editor={kind:'payment',g,i,member,p,revision,selected,generation};$('editorTitle').textContent=t(member?'contribution':'payout')+' · '+(member?g.members.find(m=>m.id===member).name:r.recipient.name);
 const count=member?D.advanceCount(g,i,member):0;
 const advance=count>1?'<label>'+esc(t('months'))+'<select name="months"><option value="1">'+esc(t('single'))+'</option>'+Array.from({length:count-1},(_,j)=>'<option value="'+(j+2)+'">'+esc((j+2)+' '+t('monthCount')+' · '+t('through')+' '+date(D.dueDate(g.start,i+j+1),true))+'</option>').join('')+'</select></label><div id="advanceTotal" hidden></div>':'';
 $('fields').innerHTML=(member?advance+'<label>'+esc(t('amount')+' ('+g.currency+')')+'<input type="number" name="amount" min=".01" max="'+g.amount/100+'" step=".01" inputmode="decimal" required value="'+(p?p.amount/100:g.amount/100)+'"></label>':'<p>'+esc(t('pool'))+' <strong>'+esc(fmt(g,r.pot))+'</strong></p>')+'<label>'+esc(t(member?'actualContribution':'actualPayout'))+'<input type="date" name="date" max="'+today()+'" required value="'+esc(member?p?.date||today():p||today())+'"></label>';
 $('remove').hidden=!p;$('editorError').hidden=true;
 const months=form.elements.months;if(months)months.onchange=()=>{const n=Number(months.value),amount=form.elements.amount;amount.readOnly=n>1;if(n>1)amount.value=g.amount/100;$('advanceTotal').textContent=t('total')+': '+fmt(g,n*g.amount);$('advanceTotal').hidden=n===1};
 dialog.showModal()
}
$('tracker').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.hasAttribute('data-member'))openPayment(b.dataset.member);else if(b.hasAttribute('data-payout'))openPayment(null);else if(b.dataset.action==='settings')settingsEditor(false);else if(b.dataset.action==='cycle')settingsEditor(true);else if(b.dataset.action==='next'){selected=nextToken;remember();watch()}else if(b.dataset.action==='spin'){if(online&&!busy&&!nextToken&&group){const draw=D.spinInfo(group);if(!draw.canSpin)return;const question=draw.fixed.length?t('spinConfirm')+'\n'+draw.fixed.map(x=>'#'+x.position+' '+x.name).join('\n')+'\n\n'+t('spinRemaining').replace('{n}',draw.free.length):t('spinAll').replace('{n}',draw.free.length);if(confirm(question))return directSettings(D.spinOrder(group))}}else if(b.dataset.action==='pdf'){try{window.daretPdf.download(group,today())}catch{message('pdfFailed')}}};
function editorError(key){$('editorError').textContent=t(key);$('editorError').hidden=false}
function setBusy(value){busy=value;for(const b of form.querySelectorAll('button'))b.disabled=value;$('lang').disabled=value;render()}
function settingsEditor(rollover=false){
 if(!online||busy||!group||(rollover&&(!D.cycleComplete(group)||nextToken)))return;
 const g=group,locked=!rollover&&(D.orderLocked(g)||!!nextToken);
 editor={kind:rollover?'cycle':'settings',g,locked,revision,selected,generation};
 $('editorTitle').textContent=t(rollover?'cycleStart':'settings');$('remove').hidden=true;$('editorError').hidden=true;
 const names=g.order.map(id=>g.members.find(m=>m.id===id).name).join('\n');
 $('fields').innerHTML='<label>'+esc(t('groupName'))+'<input name="name" maxlength="80" required value="'+esc(g.name)+'"></label>'+
 (locked?'<p class="muted">'+esc(t('locked'))+'</p>':'<div class="settings-grid"><label>'+esc(t('memberAmount'))+'<input type="number" name="amount" min=".01" max="1000000" step=".01" inputmode="decimal" required value="'+g.amount/100+'"></label><label>'+esc(t('currency'))+'<select name="currency">'+D.currencies.map(c=>'<option '+(c===g.currency?'selected':'')+'>'+c+'</option>').join('')+'</select></label><label>'+esc(t('start'))+'<input type="date" name="start" required value="'+esc(rollover?D.dueDate(g.start,g.members.length):g.start)+'"></label></div><label>'+esc(t('people'))+'<textarea name="members" rows="5" required placeholder="'+esc(t('peopleHint'))+'">'+esc(names)+'</textarea></label><label>'+esc(t('order'))+'<select name="order"><option value="manual">'+esc(t('manual'))+'</option><option value="lottery" '+(rollover?'selected':'')+'>'+esc(t('lottery'))+'</option><option value="priority" '+(!rollover&&g.reservations?'selected':'')+'>'+esc(t('priority'))+'</option></select></label><div id="requests" hidden><b class="requests-label">'+esc(t('requests'))+'</b><div id="reservationList"></div><div class="request-actions"><button type="button" class="secondary" id="addRequest">'+esc(t('addRequest'))+'</button></div></div>');
 if(!locked){
  const mode=form.elements.order,people=form.elements.members,list=$('reservationList'),panel=$('requests');
  const names=()=>[...new Set(people.value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean))].slice(0,D.limit);
  const rows=()=>[...list.querySelectorAll('.reservation-row')];
  const refresh=()=>{const active=mode.value==='priority',ns=names(),chosen=rows().map(r=>[r.children[0].value,Number(r.children[1].value)]);panel.hidden=!active;$('addRequest').disabled=!active||rows().length>=ns.length;
   rows().forEach((r,i)=>{const [n,p]=chosen[i],a=r.children[0],b=r.children[1];a.innerHTML='<option value="">'+esc(t('choosePerson'))+'</option>'+ns.map(x=>'<option '+(chosen.some((c,j)=>j!==i&&c[0]===x)?'disabled':'')+' value="'+esc(x)+'">'+esc(x)+'</option>').join('');a.value=ns.includes(n)?n:'';b.innerHTML='<option value="">'+esc(t('position'))+'</option>'+ns.map((_,j)=>'<option '+(chosen.some((c,k)=>k!==i&&c[1]===j+1)?'disabled':'')+' value="'+(j+1)+'">#'+(j+1)+'</option>').join('');b.value=p>0&&p<=ns.length?String(p):'';a.disabled=b.disabled=!active;a.required=b.required=active;});};
  const add=(n='',p=0)=>{const row=document.createElement('div');row.className='reservation-row';row.innerHTML='<select aria-label="'+esc(t('choosePerson'))+'"><option value="'+esc(n)+'">'+esc(n)+'</option></select><select aria-label="'+esc(t('position'))+'"><option value="'+p+'">'+p+'</option></select><button type="button" class="secondary" aria-label="'+esc(t('removeRequest'))+'">×</button>';row.children[2].onclick=()=>{row.remove();refresh()};list.append(row);refresh()};
  const addEmpty=()=>add('',names().findIndex((_,i)=>!rows().some(r=>Number(r.children[1].value)===i+1))+1);
  $('addRequest').onclick=addEmpty;list.onchange=refresh;people.oninput=refresh;mode.onchange=()=>{if(mode.value==='priority'&&!rows().length)addEmpty();refresh()};
  if(!rollover)for(const r of g.reservations||[])add(g.members.find(m=>m.id===r.member).name,r.position);refresh();
 }
 dialog.showModal();
}
function settingsValue(e){
 const g=e.g,f=form.elements,name=f.name.value.trim();
 if(e.locked){const next={...g,name};D.validate([next]);return next}
 const names=f.members.value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean),mode=f.order.value;
 if(names.length<2||names.length>D.limit||new Set(names.map(n=>n.toLocaleLowerCase())).size!==names.length)throw Error('invalidSettings');
 const members=names.map(n=>({name:n,id:g.members.find(m=>m.name.toLocaleLowerCase()===n.toLocaleLowerCase())?.id||S.newToken().slice(0,32)})),ids=members.map(m=>m.id);
 const reservations=mode==='priority'?[...$('reservationList').children].map(row=>({member:members.find(m=>m.name===row.children[0].value)?.id,position:Number(row.children[1].value)})):undefined;
 const same=e.kind!=='cycle'&&reservations&&g.reservations&&ids.length===g.order.length&&ids.every(id=>g.order.includes(id))&&reservations.length===g.reservations.length&&reservations.every(r=>g.reservations.some(x=>x.member===r.member&&x.position===r.position));
 const order=mode==='priority'?(same?g.order.slice():D.priorityOrder(ids,reservations)):mode==='lottery'?D.shuffle(ids):ids;
 const amount=Math.round(Number(f.amount.value)*100);
 const settings={id:e.kind==='cycle'?S.newToken().slice(0,32):g.id,name,currency:f.currency.value,amount,start:f.start.value,members,mine:ids.includes(g.mine)?g.mine:null,order,reservations,previousCycleId:g.previousCycleId};
 const next=e.kind==='cycle'?D.nextCycle(g,settings):D.create(settings);
 if(mode!=='manual'&&!same&&!confirm(t('drawConfirm')))return null;
 return next;
}
async function commitEdit(e,next){
 const mutation=S.mutation(e.g,next);if(!mutation)return;
 await fb.runTransaction(db,async tx=>{const target=fb.doc(db,'daretShares',e.selected),snap=await tx.get(target),d=snap.data();if(!snap.exists()||d.enabled!==true||d.revision!==e.revision)throw Error('changed');tx.update(target,{...(mutation.change.kind==='settings'?{meta:mutation.meta}:{}),payments:mutation.payments,payouts:mutation.payouts,change:mutation.change,revision:e.revision+1,updatedAt:fb.serverTimestamp()})});
 if(e.generation===generation&&revision===e.revision){group=next;revision=e.revision+1;roundIndex=Math.min(roundIndex,next.rounds.length-1)}
}
async function directSettings(next){
 if(!online||busy||!group)return;const e={g:group,revision,selected,generation};setBusy(true);try{await commitEdit(e,next);extra('saved')}catch(err){message(err.message==='changed'?'changed':'saveFailed')}finally{setBusy(false)}
}
async function saveSettings(e){
 let next;try{next=settingsValue(e)}catch{editorError('invalidSettings');return}if(!next)return;
 if(e.kind==='cycle'&&!confirm(t('cycleConfirm')))return;
 setBusy(true);$('editorError').hidden=true;
 try{if(e.kind==='cycle'){const token=await S.createRelated(fb,db,e.selected,e.revision,next,true);if(e.generation===generation){if(!plans.some(p=>p.id===token))plans.push({id:token,name:next.name,start:next.start});selected=token;remember();dialog.close();watch()}}
 else{await commitEdit(e,next);if(e.generation===generation)dialog.close()}
 extra('saved')}catch(err){editorError(err.message==='changed'?'changed':'saveFailed')}finally{setBusy(false)}
}
async function save(undo=false){
 if(busy||!editor)return;
 const e=editor;if(!online||e.generation!==generation||e.selected!==selected||e.revision!==revision){editorError('changed');return}
 if(e.kind!=='payment'){if(!undo)await saveSettings(e);return}
 let next;try{
  if(undo){if(!confirm(t('confirmRemove')))return;next=e.member?D.setPayment(e.g,e.i,e.member,null):D.setPayout(e.g,e.i,null)}
  else{const when=form.elements.date.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(when)||when>today()){editorError('invalidDate');return}
   if(e.member){const n=Number(form.elements.months?.value||1),raw=form.elements.amount.value,cents=Math.round(Number(raw)*100);if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isSafeInteger(cents)||cents<1||cents>e.g.amount){editorError('invalidAmount');return}
    next=n>1?D.setAdvance(e.g,e.i,e.member,n,when):D.setPayment(e.g,e.i,e.member,{amount:cents,date:when})
   }else{const r=D.round(e.g,e.i);if(r.collected<r.pot&&!confirm(t('confirmPayout')))return;next=D.setPayout(e.g,e.i,when)}
  }
  setBusy(true);$('editorError').hidden=true;setStatus('saving');
  await commitEdit(e,next);
  if(e.generation===generation){dialog.close();setStatus('online');extra('saved')}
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
$('updates').onclick=async()=>{if(!registration){extra('updateFailed');return}try{await registration.update();const latest=await fetch('./version.json',{cache:'no-store'}).then(r=>r.json());if(registration.waiting){if(busy||dialog.open){extra('updateReady');return}navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});registration.waiting.postMessage({type:'SKIP_WAITING'});return}extra(latest.build>6?'updateReady':'upToDate')}catch{extra('updateFailed')}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(r=>registration=r).catch(()=>{});
setLanguage(lang);watch();
const FIREBASE_CONFIG={apiKey:"AIzaSyDpA3Mt0wPwSZiAcbAv4s-q4nXz0r89cBE",authDomain:"personal-finance-manager-6fdaf.firebaseapp.com",projectId:"personal-finance-manager-6fdaf",storageBucket:"personal-finance-manager-6fdaf.firebasestorage.app",messagingSenderId:"990437896599",appId:"1:990437896599:web:fb13725b6fb9a95ce054d2"};
try{const sdk="https://www.gstatic.com/firebasejs/13.5.1/";const [app,firestore]=await Promise.all([import(sdk+"firebase-app.js"),import(sdk+"firebase-firestore.js")]);fb=firestore;db=fb.getFirestore(app.initializeApp(FIREBASE_CONFIG,"daret-guest"));watch()}catch{setStatus('offline');message('unavailable')}

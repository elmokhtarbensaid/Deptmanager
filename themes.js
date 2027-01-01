// Only the appearance preference is shared. Ride and finance data remain separate.
const appThemes=(()=>{
 const choices={
  navy:['Midnight Gold','#0c111b','#273a56','#ebc77e'],
  ivory:['Graphite & Pearl','#243345','#e5edf4','#46637f'],
  azure:['Azure Pulse','#1555ab','#f1f6ff','#2875df']
 };
 // The finance app alone has the Moroccan skins. Public rides falls back to its
 // compatible light theme without rewriting the shared preference.
 const financePage=typeof document!=='undefined'&&document.documentElement?.dataset?.appAccess!==undefined;
 const financeChoices={
  zellige:['Moroccan Zellige','#063e43','#fcf7eb','#bd9344'],
  'zellige-dark':['Moroccan Zellige Dark','#063e43','#142c30','#e7bf72']
 };
 if(financePage)Object.assign(choices,financeChoices);
 const retired=new Set(['slate','graphite','obsidian','atlas']);
 const compatible=name=>retired.has(name)?(financePage?'zellige':'ivory'):!financePage&&Object.hasOwn(financeChoices,name)?'ivory':name;
 const key='appearance.theme.v1';
 const valid=name=>Object.hasOwn(choices,name);
 function load(legacy,fallback){
  try{
   for(const k of [key,legacy]){
    const name=compatible(localStorage.getItem(k));
    if(valid(name))return name;
   }
  }catch{}
  return valid(compatible(fallback))?compatible(fallback):financePage?'zellige':'navy';
 }
 function save(name){
  if(!valid(name))return false;
  try{localStorage.setItem(key,name);return true}catch{return false}
 }
 function listen(apply){
  window.addEventListener('storage',e=>{if(e.key===key&&valid(compatible(e.newValue)))apply(compatible(e.newValue))});
 }
 function paint(name){
  document.documentElement.dataset.theme=name;
  document.querySelector('meta[name=theme-color]').content=choices[name][1];
 }
 function picker(initial,onSelect){
  const dialog=document.getElementById('themePicker');
  const buttons=document.querySelectorAll('[aria-controls="themePicker"]');
  dialog.innerHTML='<div class="theme-heading"><h3 id="themeTitle">Theme</h3><button id="closeTheme" type="button" aria-label="Close">×</button></div>';
  dialog.querySelector('#closeTheme').onclick=()=>dialog.close();
  for(const [key,[name,bg,panel,accent]] of Object.entries(choices)){
   const option=document.createElement('button');
   option.type='button';option.dataset.choice=key;
   const sample=document.createElement('span');
   sample.style.background='linear-gradient(110deg,'+bg+' 34%,'+panel+' 35% 68%,'+accent+' 69%)';
   option.append(sample,name);
   option.onclick=()=>{apply(key);onSelect(key);dialog.close()};
   dialog.append(option);
  }
  for(const button of buttons){
   button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a10 10 0 0 0 0 20c3 0 3-3 2-4.5S14 15 16 15h2a4 4 0 0 0 4-4C22 6 17 2 12 2Z"/><circle cx="7" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/></svg><span>Theme</span>';
   button.onclick=()=>{dialog.showModal();dialog.querySelector('[aria-pressed=true]').focus()};
  }
  function apply(name){
   if(!valid(name))return;
   document.documentElement.dataset.theme=name;
   for(const opt of dialog.querySelectorAll('[data-choice]'))opt.setAttribute('aria-pressed',String(opt.dataset.choice===name));
   for(const button of buttons){
    button.title='Theme · '+choices[name][0];
    button.setAttribute('aria-label',button.title);
    if(button.id==='debtTheme')button.querySelector('span').textContent=button.title;
   }
  }
  apply(initial);
  return apply;
 }
 return {valid,load,save,listen,paint,picker};
})();

// Explicit, manual release only. Keep the host, storage adapter, branding,
// clearing controls and app icons independent of the signed-in app.
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const read=f=>readFileSync(f,'utf8').replaceAll('\r\n','\n');
function start(s,key){
 const i=s.indexOf(key);
 if(i<0||i!==s.lastIndexOf(key))throw Error('Missing or ambiguous release marker: '+key);
 return i;
}
function part(s,a,b){
 const i=start(s,a),j=start(s,b);
 if(j<=i)throw Error('Unexpected source order');
 return s.slice(i,j);
}
const page=read('index.html'),source=read('app6.js');
const old=read('standalone/rides.html'),style=read('standalone/rides.css');
const panel=part(page,'<section id="rides"','<section id="statements"');
const body=panel.slice(start(panel,'<div class="ride-layout">')).replaceAll(' autofocus','');
const {build}=JSON.parse(read('version.json'));
assert(Number.isSafeInteger(build)&&build>0);
const footer=`<footer id="rideVersion">Private Luxury Ride · Build ${build}</footer>\n`;
const html=old.slice(0,start(old,'<div class="ride-layout">'))+body+footer+old.slice(start(old,'<dialog id="confirmDelete"'));
const css=page.split('<style id="private-rides-v213">')[1]?.split('</style>')[0];
assert(css?.includes('#rideRateForm')&&!css.includes('<script'));
const styles=css+style.slice(start(style,':root{color-scheme:dark;'));
const pdf=part(source,'const W=612,H=792','function paginate(report,hasLogo=false)')+
 part(source,'const color=c=>[1,3,5].map','window.financeStatements={');
const end='window.renderPrivateRides=refresh;refresh();\n})();';
let ride=source.slice(start(source,'// Private ride estimates are separate'),start(source,end)+end.length);
for(const [a,b] of [
 ['window.financeStatements.buildPdf','buildPdf'],
 ['window.financeStatements.wrap','wrap'],
 ['window.financeStatements.textWidth','textWidth'],
 ["const canWrite=()=>typeof databaseReady!=='undefined'&&databaseReady&&!databaseBlocked;","const canWrite=()=>true;"],
 ["if(changed())return true;","if(persist())return true;"],
 ["list.addEventListener('click',e=>{","list.addEventListener('click',async e=>{"],
 ["&&confirm('Delete this saved ride and any historical records associated with it?')","&&await ask('Delete this ride?')"],

]){
 start(ride,a);ride=ride.replace(a,b);
}
// The public page uses its own top-level PDF viewer and file share sheet.
ride=ride.replace(part(ride,' function downloadBytes(',' function onMethodChange('),'');
const links=part(ride,"}else if(action==='pdf')download(r);","\n });\n window.renderPrivateRides=refresh;");
ride=ride.replace(links,` }else if(['pdf','share','email','sms'].includes(action)){
   try{
    const pages=receiptLayout(r);
    presentReceipt(action,r,pages,buildPdf(pages));
   }catch{notifyDebt('Could not generate this receipt. Please check the ride details.')}
  }`);
const js=pdf+'\n'+ride+'\n';
assert(!/<script|<iframe|<object|<embed|\son\w+=|javascript:|https?:\/\//i.test(html+styles));
assert(!/firebase|firestore|localStorage|sessionStorage|indexedDB|databaseReady|databaseBlocked|\bfetch\s*\(|XMLHttpRequest|\bimport\s*\(|<\/script|\bdata\.(?!privateRides\b|rideRates\b)/i.test(js));
const ctx={window:{},TextEncoder};
runInNewContext(js,ctx,{timeout:3000});
const api=ctx.window.rideQuotes;
assert.equal(api.estimateMinutes('01:30'),90);
assert.equal(api.calculateFare({hourlyRate:75},'hourly',0,90).duration,112.5);
for(const [ext,content] of Object.entries({html,css:styles,js})){
 const target='standalone/rides.'+ext;
 if(read(target)!==content)writeFileSync(target,content);
}

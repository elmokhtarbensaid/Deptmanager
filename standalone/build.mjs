import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const logo='data:image/png;base64,'+read('mark.b64').trim();
const themes=read('../themes.js')+'\n';
const child=themes+read('session.js').replace('/* CALCULATOR */',()=>read('rides.js'));
const doc='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><style>'+read('rides.css')+read('../themes.css')+'</style><body>'+read('rides.html').replace('LOGO_SRC',logo)+'<script>'+child+'</script></body></html>';
const build=read('rides.html').match(/id="rideVersion">[^<]*Build ([0-9.]+)</)?.[1];
if(!build)throw Error('Missing public build number');
const release=createHash('sha256').update(doc).update(read('offline.js')).update(read('host.js')).update(read('build.mjs')).digest('hex').slice(0,20);
const host=themes+read('host.js').replace('/* RELEASE */',JSON.stringify(release)).replace('/* DOCUMENT */',()=>JSON.stringify(doc).replaceAll('<','\\u003c'));
const hash=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const policy="default-src 'none'; script-src "+hash(host)+" "+hash(child)+"; style-src 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; manifest-src 'self'; frame-src 'self' about:; base-uri 'none'; form-action 'none'; connect-src 'self'; object-src 'none'";
mkdirSync('public/rides',{recursive:true});
writeFileSync('public/rides/offline.js',read('offline.js').replace('/* RELEASE */',JSON.stringify(release)));
writeFileSync('public/rides/version.json',JSON.stringify({release,build}));
writeFileSync('public/rides/icon.png',Buffer.from(read('logo.b64'),'base64'));
writeFileSync('public/rides/index.html',`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="rides-release" content="${release}">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0c111b">
<link rel="icon" type="image/png" href="./mark.png?v=3"><link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png?v=3"><link rel="manifest" href="./manifest.webmanifest?v=3"><meta name="apple-mobile-web-app-title" content="Private Luxury Ride">
<title>Private Luxury Ride</title><style>body{margin:0;background:#0c111b}iframe{width:100%;height:100%;position:fixed;inset:0;border:0}#receiptViewer{box-sizing:border-box;width:min(100%,740px);height:100vh;height:100dvh;max-height:100dvh;max-width:100%;margin:auto;background:#101925;color:#f1f3f8;padding:0;border:0;font:15px system-ui,sans-serif}
#receiptViewer[open]{display:flex;flex-direction:column}
#receiptViewer::backdrop{background:#030711db}
#receiptViewer header,#receiptViewer footer div{display:flex;align-items:center;justify-content:space-between;gap:10px}
#receiptViewer header{padding:calc(8px + env(safe-area-inset-top)) 14px 8px}
#receiptViewer main{min-height:0;overflow:auto;flex:1;background:#253140;overscroll-behavior:contain}
#receiptViewer canvas{display:block;width:100%;height:auto;background:white;margin-bottom:10px}
#receiptViewer footer{padding:10px 14px calc(12px + env(safe-area-inset-bottom))}
#receiptViewer p{margin:0 0 10px;font-size:14px;line-height:1.4;color:#cfdae7;overflow-wrap:anywhere}
#receiptViewer button,#receiptViewer a{font:600 15px system-ui,sans-serif;color:inherit;background:#233248;border:1px solid #405169;border-radius:10px;padding:11px 15px;text-align:center;cursor:pointer;text-decoration:none}
#receiptViewer footer div>*{flex:1}
#receiptViewer #shareReceipt{background:#ebc77e;color:#151c27}
#backupViewer{box-sizing:border-box;width:min(92vw,410px);padding:18px;border-radius:16px;border:1px solid #405169;background:#101925;color:#f1f3f8;font:15px/1.45 system-ui,sans-serif}
#backupViewer::backdrop{background:#030711c9}
#backupViewer header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
#backupViewer small{color:#cfdae7}
#backupViewer button,#backupViewer a{box-sizing:border-box;padding:11px;border:1px solid #405169;border-radius:10px;font:600 15px system-ui,sans-serif;background:#233248;color:inherit;text-align:center;text-decoration:none;cursor:pointer}
#backupViewer #shareBackup{width:100%;background:#ebc77e;color:#151c27}
#backupViewer a:not([hidden]){display:block;margin-top:10px}
/* Match the surrounding app in the native download and share dialogs. */
html[data-theme=graphite]{--viewer:#282e37;--control:#303842;--border:#566573;--copy:#f4f6f8;--sub:#d1d8e2;--action:#9ad4d8;--ink:#101a24}
html[data-theme=slate]{--viewer:#192633;--control:#243648;--border:#465f75;--copy:#f4f8fc;--sub:#c1d1df;--action:#94ccff;--ink:#102035}
html[data-theme=obsidian]{--viewer:#171d23;--control:#26313c;--border:#48535d;--copy:#e8edf1;--sub:#bdcad4;--action:#f6c86a;--ink:#171d23}
html[data-theme=ivory]{--viewer:#e5edf4;--control:#d2dfeb;--border:#a0b3c5;--copy:#172b3d;--sub:#3e5368;--action:#315b83;--ink:#f4f8fc}
html[data-theme=azure]{--viewer:#f1f6ff;--control:#dce9fa;--border:#94b2d8;--copy:#172c45;--sub:#425b77;--action:#155ac2;--ink:#ffffff}
:is(#receiptViewer,#backupViewer){background:var(--viewer,#101925);color:var(--copy,#f1f3f8);border-color:var(--border,#405169)}
:is(#receiptViewer,#backupViewer) :is(button,a){background:var(--control,#233248);border-color:var(--border,#405169)}
:is(#receiptViewer,#backupViewer) :is(small,p){color:var(--sub,#cfdae7)}
#receiptViewer #shareReceipt,#backupViewer #shareBackup{background:var(--action,#ebc77e);color:var(--ink,#151c27)}
</style></head>
<body><iframe title="Private Luxury Ride" sandbox="allow-scripts allow-forms allow-downloads" allow="web-share *"></iframe><dialog id="receiptViewer" aria-labelledby="receiptTitle">
 <header><strong id="receiptTitle">Receipt</strong><button type="button" id="closeReceipt">Close</button></header>
 <main aria-label="Receipt preview"></main>
 <footer><p role="status"></p><div><a id="saveReceipt" download>Save PDF</a><button id="shareReceipt" type="button">Share PDF</button></div></footer>
</dialog>
<dialog id="backupViewer" aria-labelledby="backupHeading">
 <header><strong id="backupHeading">Save ride backup</strong><button id="closeBackup" type="button">Close</button></header>
 <small></small>
 <p role="status"></p>
 <button id="shareBackup" type="button" hidden>Share backup</button>
 <a download hidden>Download JSON</a>
</dialog>
<script>${host}</script></body></html>`);
for(const [file,source] of [['mark.png','mark'],['apple-touch-icon.png','touch'],['icon-192.png','small']]){
 writeFileSync('public/rides/'+file,Buffer.from(read(source+'.b64'),'base64'));
}
writeFileSync('public/rides/manifest.webmanifest',JSON.stringify({
 id:'/rides/',scope:'/rides/',start_url:'/rides/',display:'standalone',
 name:'Private Luxury Ride',short_name:'Luxury Ride',background_color:'#0c111b',theme_color:'#0c111b',
 icons:[{src:'icon-192.png?v=3',sizes:'192x192',type:'image/png'},{src:'icon.png?v=3',sizes:'512x512',type:'image/png'}]
}));

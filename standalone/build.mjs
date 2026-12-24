import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const logo='data:image/png;base64,'+read('mark.b64').trim();
const child=read('session.js').replace('/* CALCULATOR */',()=>read('rides.js'));
const doc='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><style>'+read('rides.css')+'</style><body>'+read('rides.html').replace('LOGO_SRC',logo)+'<script>'+child+'</script></body></html>';
const build=read('rides.html').match(/id="rideVersion">[^<]*Build ([0-9.]+)</)?.[1];
if(!build)throw Error('Missing public build number');
const release=createHash('sha256').update(doc).update(read('host.js')).update(read('build.mjs')).digest('hex').slice(0,20);
const host=read('host.js').replace('/* RELEASE */',JSON.stringify(release)).replace('/* DOCUMENT */',()=>JSON.stringify(doc).replaceAll('<','\\u003c'));
const hash=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const policy="default-src 'none'; script-src "+hash(host)+" "+hash(child)+"; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; frame-src 'self' about:; base-uri 'none'; form-action 'none'; connect-src 'self'; object-src 'none'";
mkdirSync('public/rides',{recursive:true});
writeFileSync('public/rides/version.json',JSON.stringify({release,build}));
writeFileSync('public/rides/icon.png',Buffer.from(read('logo.b64'),'base64'));
writeFileSync('public/rides/index.html',`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0c111b">
<link rel="icon" type="image/png" href="./mark.png?v=3"><link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png?v=3"><link rel="manifest" href="./manifest.webmanifest?v=3"><meta name="apple-mobile-web-app-title" content="Private Luxury Ride">
<title>Private Luxury Ride</title><style>body{margin:0;background:#0c111b}iframe{width:100%;height:100%;position:fixed;inset:0;border:0}</style></head>
<body><iframe title="Private Luxury Ride" sandbox="allow-scripts allow-forms allow-downloads" allow="web-share *"></iframe><script>${host}</script></body></html>`);
for(const [file,source] of [['mark.png','mark'],['apple-touch-icon.png','touch'],['icon-192.png','small']]){
 writeFileSync('public/rides/'+file,Buffer.from(read(source+'.b64'),'base64'));
}
writeFileSync('public/rides/manifest.webmanifest',JSON.stringify({
 id:'/rides/',scope:'/rides/',start_url:'/rides/',display:'standalone',
 name:'Private Luxury Ride',short_name:'Luxury Ride',background_color:'#0c111b',theme_color:'#0c111b',
 icons:[{src:'icon-192.png?v=3',sizes:'192x192',type:'image/png'},{src:'icon.png?v=3',sizes:'512x512',type:'image/png'}]
}));

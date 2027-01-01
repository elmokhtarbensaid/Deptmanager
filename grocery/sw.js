const CACHE='pfm-grocery-v355';
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./guest.js?v=355','./updates.js?v=355','../grocery.js?v=355','../grocery.css?v=355'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"}))))));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pfm-grocery-v')&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 const base=new URL('./',self.registration.scope);
 if(u.pathname===new URL('version.json',base).pathname)return;
 const known=ASSETS.some(a=>new URL(a,base).href===u.href);
 if(!known&&!(e.request.mode==='navigate'&&u.pathname===base.pathname))return;
 const target=e.request.mode==='navigate'?new URL('./index.html',base).href:e.request;
 e.respondWith(fetch(e.request,e.request.mode==='navigate'?{cache:'no-cache'}:{}).catch(()=>caches.match(target).then(r=>r||Response.error())));
});

self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')self.skipWaiting()});

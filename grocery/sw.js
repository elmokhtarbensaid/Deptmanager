const CACHE='pfm-grocery-v347';
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./guest.js?v=347','../grocery.js?v=347','../grocery.css?v=347'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pfm-grocery-v')&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 const base=new URL('./',self.registration.scope),known=ASSETS.some(a=>new URL(a,base).href===u.href);
 if(!known&&!(e.request.mode==='navigate'&&u.pathname===base.pathname))return;
 const target=e.request.mode==='navigate'?new URL('./index.html',base).href:e.request;
 e.respondWith(fetch(e.request).catch(()=>caches.match(target).then(r=>r||Response.error())));
});

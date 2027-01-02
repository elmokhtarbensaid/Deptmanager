const CACHE="credit-card-manager-v389";const ASSETS=["./","./index.html","./grocery.js?v=355","./grocery.css?v=355","./themes.js?v=366","./moroccan.css?v=378","./moroccan-ivory.webp","./moroccan-soft-teal.webp","./moroccan-menu-lattice.webp","./themes.css?v=279","./style1.css?v=7","./style2.css?v=9","./app1.js?v=379","./app2.js?v=305","./phone.js?v=334","./phone-statement.js?v=333","./app3.js?v=388","./daret.js?v=389","./daret-share.js?v=389","./daret-pdf.js?v=381","./daret.css?v=388","./app5.js?v=325","./app6.js?v=381","./tax.js?v=343","./manifest.webmanifest?v=128","./finance-icon-180-v120.png?v=129","./finance-icon-192-v120.png?v=128","./finance-icon-512-v120.png?v=128"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener("activate",event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('credit-card-manager-v')&&key!==CACHE).map(key=>caches.delete(key)))),self.clients.claim()])));
const shell=new URL('./index.html',self.registration.scope).href;
const assets=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 // Never route the separate rides app, Firebase auth, or release checks to the finance page.
 if(req.mode==='navigate'&&url.pathname==='/rides'){
  event.respondWith(Response.redirect(new URL('/rides/'+url.search,url.origin).href,302));return;
 }
 const home=req.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/index.html');
 if(!home&&!assets.has(req.url))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const cached=await cache.match(home?shell:req);
  if(cached)return cached;
  try{return await fetch(req)}catch{
   if(!home)return Response.error();
   return new Response('Reconnect to finish installing Personal Finance Manager, then reload.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});
self.addEventListener("message",event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting()});

const CACHE="credit-card-manager-v279";const ASSETS=["./","./index.html","./themes.js?v=279","./themes.css?v=279","./style1.css?v=7","./style2.css?v=9","./app1.js?v=149","./app2.js?v=103","./app3.js?v=146","./app5.js?v=47","./app6.js?v=63","./manifest.webmanifest?v=128","./finance-icon-180-v120.png?v=129","./finance-icon-192-v120.png?v=128","./finance-icon-512-v120.png?v=128"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener("activate",event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('credit-card-manager-v')&&key!==CACHE).map(key=>caches.delete(key)))),self.clients.claim()])));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 if(new URL(event.request.url).pathname.endsWith("/version.json")){event.respondWith(fetch(event.request,{cache:"no-store"}));return;}
 event.respondWith(fetch(event.request,{cache:'no-cache',signal:AbortSignal.timeout(8000)}).then(response=>{
  if(response.ok&&new URL(event.request.url).origin===self.location.origin){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)));}
  return response;
 }).catch(async()=>await caches.match(event.request)|| (event.request.mode==='navigate'?await caches.match('./index.html'):null)||Response.error()));
});
self.addEventListener("message",event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting()});

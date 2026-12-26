// The public rides page is self-contained. Cache only its public shell and icons.
const RELEASE=/* RELEASE */;
const PREFIX='private-rides-shell-';
const CACHE=PREFIX+RELEASE;
const base=self.registration.scope;
const shell=new URL('index.html',base).href;
const assets=['manifest.webmanifest','mark.png','apple-touch-icon.png','icon-192.png','icon.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const page=await fetch(shell,{cache:'reload',credentials:'omit'});
 if(!page.ok||!(await page.clone().text()).includes('name="rides-release" content="'+RELEASE+'"'))throw Error('Incomplete rides release');
 const cache=await caches.open(CACHE);
 await cache.put(shell,page);
 await Promise.allSettled(assets.map(path=>cache.add(new URL(path,base).href)));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||!req.url.startsWith(base))return;
 const path=url.pathname.slice(new URL(base).pathname.length);
 if(req.mode==='navigate'&&(path===''||path==='index.html')){
  event.respondWith((async()=>{
   // A release link can request a newer document before the next worker is installed.
   const cached=await (await caches.open(CACHE)).match(shell);
   if(cached&&(self.navigator.onLine===false||!url.searchParams.has('release')||url.searchParams.get('release')===RELEASE))return cached;
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),4000);
   try{
    const response=await fetch(req,{signal:controller.signal});
    if(response.ok)return response;
   }catch{}finally{clearTimeout(timer)}
   return cached||new Response('Reconnect to finish installing Private Luxury Ride, then reload.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })());
 }else if(assets.includes(path)){
  event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(req,{ignoreSearch:true})||fetch(req)));
 }
});

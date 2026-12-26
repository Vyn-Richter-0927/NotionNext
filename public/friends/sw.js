// Cache only this app's static shell, never photos, account data, or authenticated APIs.
const VERSION='v3', PREFIX='friends-shell:'+self.registration.scope+':',CACHE=PREFIX+VERSION;
const scope=new URL(self.registration.scope);
const staticPaths=['app','app.html','friends.css','friends.js','account-preview.js','manifest.webmanifest','icon-192.png','icon-512.png'].map(x=>new URL(x,scope).pathname);
const CANONICAL=new URL('app',scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(['app','friends.css?v=3','friends.js?v=3','account-preview.js?v=3','icon-192.png','icon-512.png','manifest.webmanifest'].map(x=>new Request(new URL(x,scope),{credentials:'omit',cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==scope.origin||!staticPaths.includes(url.pathname)|| (url.search&&url.search!=='?v=3'))return;
 event.respondWith((async()=>{try{
  const res=await fetch(req);
  if(res.ok&&!res.redirected){try{const cache=await caches.open(CACHE);await cache.put(req,res.clone())}catch{}}
  return res;
 }catch{const cache=await caches.open(CACHE);return (await cache.match(req))||(req.mode==='navigate'?await cache.match(CANONICAL):undefined)||Response.error()}})());
});


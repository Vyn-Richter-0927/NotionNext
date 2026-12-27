// Public, versioned assets only. Never cache member data, photos, API responses or ledger frames.
const VERSION='v9', PREFIX='friends-shell:'+self.registration.scope+':', CACHE=PREFIX+VERSION;
const scope=new URL(self.registration.scope),shell=new URL('app',scope).href;
const local=[
 ['friends.css?v=9','text/css'],['friends.js?v=9','javascript'],['account.js?v=9','javascript'],
 ['manifest.webmanifest','json'],['icon-192.png','image/png'],['icon-512.png','image/png']
].map(([path,type])=>[new URL(path,scope).href,type]);
const shared=[
 ['/houttuynia/style.css?v=20261225-admin2','text/css'],
 ['/houttuynia/album-interactions.css?v=1','text/css'],
 ['/houttuynia/album.js?v=20261227-photo-interactions','javascript']
].map(([path,type])=>[new URL(path,scope).href,type]);
const assets=new Map([...local,...shared]);
function safeResponse(res,type){return res.ok&&new URL(res.url).origin===scope.origin&&(res.headers.get('content-type')||'').toLowerCase().includes(type)}
async function readPublic(url,type,signal){
 const res=await fetch(url,{credentials:'omit',cache:'no-store',redirect:'follow',signal});
 if(!safeResponse(res,type))throw Error('Static resource unavailable');
 return res;
}
async function sameVersion(res){return (await res.clone().text()).includes('data-app-build="9"')}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 const html=await readPublic(shell,'text/html');
 if(!await sameVersion(html))throw Error('App build pending');
 // All shell dependencies must be usable before installing this version.
 await Promise.all([...assets].map(async([url,type])=>cache.put(url,await readPublic(url,type))));
 await cache.put(shell,html);
 // Updates wait for a deliberate refresh, or for the old app to close.
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
async function networkShell(){
 const cache=await caches.open(CACHE),saved=await cache.match(shell),ac=new AbortController();
 const timer=saved?setTimeout(()=>ac.abort(),3500):null;
 try{
  const res=await readPublic(shell,'text/html',ac.signal);
  // A newly deployed HTML version can load over the network, but not replace this cache.
  if(await sameVersion(res))try{await cache.put(shell,res.clone())}catch{}
  return res;
 }catch{return saved||Response.error()}finally{if(timer)clearTimeout(timer)}
}
async function staticAsset(url,type){
 const cache=await caches.open(CACHE),saved=await cache.match(url);
 if(saved)return saved;
 try{const res=await readPublic(url,type);try{await cache.put(url,res.clone())}catch{}return res}catch{return Response.error()}
}
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);url.hash='';
 if(req.method!=='GET'||url.origin!==scope.origin)return;
 if(req.mode==='navigate'&&url.href===shell){event.respondWith(networkShell());return}
 if(assets.has(url.href))event.respondWith(staticAsset(url.href,assets.get(url.href)));
});

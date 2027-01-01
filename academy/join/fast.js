'use strict';
// Only public, version-pinned files belonging to this page. No API, search, fragment, user or form data.
const root=self.registration.scope;
const digests={"": "619ef69595e26fba29f0c536509bd6ff7c699f2ef538646dfce2feac540b9808", "welcome/ar-720.bin": "6300b26b15d76d000750d0bbcd1791f7b43763e2811e5c2aafcc831a4f61cc89", "welcome/en-720.bin": "75548b200afab0e5217f79395d817b04746546bcf86e012f78545a8b43f9c7cd", "welcome/photos.bin": "e0bbee69b6958efcdf122c865fc6facd630dd958657b53a8b236a02b1db03a2e"};
const prefix='amx-entry-v1-';
const label=prefix+digests[''].slice(0,16);
async function verified(response,expected){
 if(!response||response.status!==200||response.redirected||response.type!=='basic')return false;
 const bytes=await response.clone().arrayBuffer();
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===expected;
}
async function remember(cache,path,response){
 if(await verified(response,digests[path]))await cache.put(root+path,response);
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  try{
   const cache=await caches.open(label);
   const response=await fetch(root,{cache:'force-cache',redirect:'error',credentials:'omit'});
   await remember(cache,'',response);
  }catch{}
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==label)await caches.delete(key);
 }catch{}
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(root)||req.headers.has('range')||req.headers.has('Authorization'))return;
 const address=new URL(req.url);
 const path=address.pathname.slice(new URL(root).pathname.length);
 if(!Object.hasOwn(digests,path))return;
 if(path===''?(req.mode!=='navigate'||(address.search&&!/^\?lang=(en|ar)$/.test(address.search))):!!address.search)return;
 const network=()=>fetch(req);
 const work=(async()=>{
   let cache;
   try{
     cache=await caches.open(label);
     if(req.cache!=='reload'&&req.cache!=='no-store'){
       const hit=await cache.match(root+path);
       if(hit&&await verified(hit,digests[path])){
         const age=Date.now()-Date.parse(hit.headers.get('date'));
         // Recheck the page periodically for a release even if updates to this worker are delayed.
         if(path||age>=0&&age<3600000)return {response:hit};
       }
     }
   }catch{}
   const response=await network();
   return {response,write:cache?remember(cache,path,response.clone()).catch(()=>{}):null};
 })();
 event.respondWith(work.then(result=>result.response));
 event.waitUntil(work.then(result=>result.write).catch(()=>{}));
});

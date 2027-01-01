'use strict';
// Only public, version-pinned files belonging to this page. No API, search, fragment, user or form data.
const root=self.registration.scope;
const digests={"": "8574690d68b7ea4ceb6335b0114bae788d10957afeb65e59f7ba06eba41a07e0", "welcome/ar.bin": "9ee4f91cb160b4e6532ff25f97b5b587f341039aef7a5387a409477fec29d3ed", "welcome/en.bin": "069ba7d53dd55888568c2c72cfc2c585c180fb6685d80372b99e7db6ff161652", "welcome/photos.bin": "e0bbee69b6958efcdf122c865fc6facd630dd958657b53a8b236a02b1db03a2e"};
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

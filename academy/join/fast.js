'use strict';
// Only public, version-pinned files belonging to this page. No API, search, fragment, user or form data.
const root=self.registration.scope;
const digests={"": "13005daf4faa5c1debab598afb18916c769ab2b58ecd51e313ae76b91732566e", "welcome/ar-720.bin": "6300b26b15d76d000750d0bbcd1791f7b43763e2811e5c2aafcc831a4f61cc89", "welcome/en-720.bin": "75548b200afab0e5217f79395d817b04746546bcf86e012f78545a8b43f9c7cd", "welcome/photos.bin": "e0bbee69b6958efcdf122c865fc6facd630dd958657b53a8b236a02b1db03a2e", "welcome/full/ar-0.bin": "dce303da46a3e754fc37488f8d25537e2488396cd252ba09d34700af4f1d3be9", "welcome/full/ar-1.bin": "158b44d129281f297544e7b9fcecf98bf9d6488f53590795fd7e4dbc0279e856", "welcome/full/ar-2.bin": "5869f7c4a7d46641ca856708df94995bd40e0d0ceb5ebad0a6bea3e31b74d017", "welcome/full/ar-3.bin": "660404b43316b4cda554af8c038b2174eaf4b101b97eb26528c9f507d1aa182d", "welcome/full/ar-4.bin": "850f27c23adac42de0a6c4a7717145eddd02820e90e71075a10bb488dbe1e65d", "welcome/full/ar-5.bin": "bbe1743e6a73b3aecc37abbe6ee6a0074ed77289cd0edb7bcd6f5eb023b2f78a", "welcome/full/ar-6.bin": "ceacbab2dc1e5cf35739781f89c738e22845314da3066909ca3f033fec065fe7", "welcome/full/ar-still.bin": "ca2585ab7e99779a90845bab3d579cd414e428285dab877830ab73ef42e820ec", "welcome/full/en-0.bin": "5130c454e6febe53cf72b80dbbcb5f9deb932dbce23f6800a1e9031f4a0b946b", "welcome/full/en-1.bin": "0a0944aaed118821e33d4ba23a9ca30d34aa0787cc1a7f670f49b24be7709e58", "welcome/full/en-2.bin": "633843a91b5eb26ffe7ccaf4e6250d1a73516daa4303ac93197e74cb73e87a90", "welcome/full/en-3.bin": "69ef86b01768bbd02bd120300ac8065e28a30ff52e794bcb0bec435dcb6e828f", "welcome/full/en-4.bin": "3d17cb7041077a7da7c137cd4731e627e4e09f360e3a1823e597e72ed89f077a", "welcome/full/en-5.bin": "1c8a314ec8089111b2fac973c887d6b45b9177c0aec0861009261708100ada1b", "welcome/full/en-6.bin": "0c2bc7a124849e544d5ebb49a9c03cbae9a40aa35cc3abfb08a8cb008199628d", "welcome/full/en-still.bin": "15e6d14c3e006aafd0c037029ba5a110542681d9c621179ea220746815bbd06b", "welcome/full/photos.bin": "55310b8ac53b4d688f86ba5ae5082de148437bdf857dd4e3ea4d6ab6c47d8096"};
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

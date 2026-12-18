const CACHE='atfarm-v70-integrasi-stok-pembelian-keuangan';
const FILES=['./','./index.html','./operational.html','./admin.html','./cashier.html','./config.js','./api.js','./manifest.webmanifest','./logo-at-farm-asli.jpeg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);if(u.origin!==location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r}).catch(async()=> (await caches.match(e.request))||(await caches.match('./index.html'))));return;
 }
 e.respondWith(caches.match(e.request).then(hit=>{
  const network=fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r});
  return hit||network.catch(()=>caches.match(e.request));
 }));
});

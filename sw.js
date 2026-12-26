const prefix='iceland-drone-shell-',version=prefix+'3';
const files=['./','index.html','style.css','app.js','zones.js','parks.js','mark.svg','icon192.png','icon512.png','manifest.webmanifest','base.json','places.json','leaflet.css','leaflet.js','suncalc.js','licenses.txt'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(version);
 await c.addAll(files.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(self.registration.scope))return;
 event.respondWith((async()=>{
  const cache=await caches.open(version);
  const r=await cache.match(event.request,{ignoreSearch:true});
  return r||fetch(event.request);
 })());
});

// Cache only our application shell. Do not bulk-cache map tiles or Auth/API traffic.
const CACHE='findmytree-shell-227ff680da89';
const FILES=['./','./index.html','./style.css','./app.js','./config.js','./backend.js','./storage.js','./districts.js','./location.js','./manifest.webmanifest','./vendor/leaflet.js','./vendor/leaflet.css','./vendor/images/marker-icon.png','./vendor/images/marker-icon-2x.png','./vendor/images/marker-shadow.png','./vendor/images/layers.png','./vendor/images/layers-2x.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('findmytree-shell-')&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 const known=FILES.some(f=>new URL(f,self.registration.scope).pathname===url.pathname);
 if(!known)return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);const cached=await cache.match(url.pathname);if(cached)return cached;return fetch(event.request);})());
});

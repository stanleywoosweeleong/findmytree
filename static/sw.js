// FindMyTree service worker — self-updating, no version number to bump.
//
// The app shell opens instantly from one fixed-name cache. After every launch
// (and whenever the app returns to the foreground) the page posts "check":
// every shell file is re-fetched past the HTTP cache and compared byte-for-byte
// with the saved copy. If anything changed, the whole new shell is stored at
// once and every open window is sent "updated" so it can offer a refresh.
//
// Only the application shell is cached. Map tiles, Auth/API traffic and other
// origins are never touched here.
const CACHE_PREFIX='findmytree-shell-'; // only caches with this prefix are ever deleted
const CACHE='findmytree-shell';         // fixed: never changes between deploys
const INDEX='./index.html';
const SHELL=[INDEX,'./style.css','./i18n-phrases.js','./i18n.js','./app.js','./config.js','./backend.js','./storage.js','./districts.js','./location.js','./pwa.js','./manifest.webmanifest',
 './icons/icon.svg','./icons/favicon-32.png','./icons/apple-touch-icon.png','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png',
 './vendor/leaflet.js','./vendor/leaflet.css','./vendor/images/marker-icon.png','./vendor/images/marker-icon-2x.png','./vendor/images/marker-shadow.png','./vendor/images/layers.png','./vendor/images/layers-2x.png'];

const abs=path=>new URL(path,self.registration.scope).href;
const shellPaths=new Set(SHELL.map(f=>new URL(abs(f)).pathname));
const scopePath=new URL(self.registration.scope).pathname;

function sameBytes(a,b){if(a.byteLength!==b.byteLength)return false;const x=new Uint8Array(a),y=new Uint8Array(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;return true;}

// Fetch the whole shell past the HTTP cache (GitHub Pages sends max-age=600).
// All-or-nothing: if any file fails or is not a 200, nothing is replaced, so a
// 404/503 or a half-finished deploy can never break the saved offline app.
// Resolves true only when a saved copy existed and some file came back different.
let running=null;
function refreshShell(){
 if(running)return running;
 running=(async()=>{
  try{
   const fresh=await Promise.all(SHELL.map(async f=>{const res=await fetch(abs(f),{cache:'no-cache'});if(!res.ok)throw Error(f+': HTTP '+res.status);return [abs(f),res];}));
   const cache=await caches.open(CACHE);let hadCopy=false,changed=false;
   for(const [url,res] of fresh){const old=await cache.match(url);if(!old){changed=true;continue;}hadCopy=true;if(!changed&&!sameBytes(await old.arrayBuffer(),await res.clone().arrayBuffer()))changed=true;}
   if(!changed)return false;
   await Promise.all(fresh.map(([url,res])=>cache.put(url,res)));
   return hadCopy;
  }catch{return false;}
  finally{running=null;}
 })();
 return running;
}

self.addEventListener('install',event=>event.waitUntil(refreshShell().then(()=>self.skipWaiting())));

// Remove this app's old caches (including the old hash-versioned ones). Cache
// Storage is shared by every project on <user>.github.io, so never touch
// caches without our prefix.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 if(url.origin!==self.location.origin)return;
 const isAppPage=req.mode==='navigate'&&(url.pathname===scopePath||url.pathname===scopePath+'index.html');
 if(!isAppPage&&!shellPaths.has(url.pathname))return; // e.g. /api/* stays on the network
 const key=isAppPage?abs(INDEX):url.origin+url.pathname;
 event.respondWith((async()=>{
  // Only our own cache: never an answer from another app's (or an old) cache.
  const cached=await (await caches.open(CACHE)).match(key,{ignoreSearch:true});
  if(cached)return cached;
  const res=await fetch(req);
  if(res.ok&&res.type==='basic'){const copy=res.clone();caches.open(CACHE).then(c=>c.put(key,copy));}
  return res;
 })());
});

// A short fingerprint of every saved app file: the app's version.
async function version(){
 const cache=await caches.open(CACHE),parts=[];
 for(const f of SHELL){const res=await cache.match(abs(f));if(!res)return '';parts.push(new Uint8Array(await crypto.subtle.digest('SHA-256',await res.arrayBuffer())));}
 const all=new Uint8Array(parts.length*32);parts.forEach((h,i)=>all.set(h,i*32));
 const hash=await crypto.subtle.digest('SHA-256',all);
 return [...new Uint8Array(hash)].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
}

// The page drives the update check, so no message is sent before it listens.
// Each page asks once which version it was opened with ("hello"), then on every
// "check" is told the latest version. A page that is older than the latest sees
// the update bar, even when another tab already downloaded the new version.
self.addEventListener('message',event=>{
 const msg=event.data,client=event.source;
 if(msg==='check'){
  // Pages built before version tracking send a plain "check": they are old by
  // definition, so once the new version is saved, offer them the update.
  event.waitUntil(refreshShell().then(()=>client?.postMessage('updated')));
  return;
 }
 if(msg?.type==='hello'){event.waitUntil(version().then(v=>client?.postMessage({type:'version',when:'opened',version:v})));return;}
 if(msg?.type==='check')event.waitUntil(refreshShell().then(version).then(v=>client?.postMessage({type:'version',when:'latest',version:v})));
});

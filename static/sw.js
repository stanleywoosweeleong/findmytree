// FindMyTree service worker — self-updating, no version number to bump.
//
// The app shell opens instantly from the saved copy. After every launch (and
// whenever the app returns to the foreground) the page posts "check": every
// shell file is re-fetched past the HTTP cache and compared byte-for-byte with
// the saved copy. If anything changed, the new shell is saved in full into a
// cache of its own, and only then made the live copy by rewriting one small
// pointer entry. A failed download or a full disk therefore never mixes new
// files with old ones. Open windows are then offered a refresh.
//
// Only the application shell is cached. Map tiles, Auth/API traffic and other
// origins are never touched here.
const CACHE_PREFIX='findmytree-shell-'; // only caches with this prefix are ever deleted
const CACHE='findmytree-shell';         // fixed name: holds the pointer (and, on older installs, the shell itself)
const POINTER='./__live-shell';         // in CACHE: the name of the cache holding the live shell
const INDEX='./index.html';
const SHELL=[INDEX,'./style.css','./i18n-phrases.js','./i18n.js','./app.js','./config.js','./backend.js','./storage.js','./districts.js','./location.js','./pwa.js','./manifest.webmanifest',
 './icons/icon.svg','./icons/favicon-32.png','./icons/apple-touch-icon.png','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png',
 './vendor/leaflet.js','./vendor/leaflet.css','./vendor/images/marker-icon.png','./vendor/images/marker-icon-2x.png','./vendor/images/marker-shadow.png','./vendor/images/layers.png','./vendor/images/layers-2x.png'];

const abs=path=>new URL(path,self.registration.scope).href;
const shellPaths=new Set(SHELL.map(f=>new URL(abs(f)).pathname));
const scopePath=new URL(self.registration.scope).pathname;

// Each saved shell lives in its own cache, named by a fixed-width timestamp so
// that names sort by age. During a worker update two copies of this worker can
// each be saving a shell, so the pointer only ever moves to a newer copy, only
// copies older than the live one are deleted, and a pointer left naming a
// missing copy is repaired to the newest complete one.
const VERSIONED=/^findmytree-shell-v[0-9a-z]{10}$/;
const newName=()=>CACHE_PREFIX+'v'+Date.now().toString(36).padStart(10,'0');
async function isComplete(cache){for(const f of SHELL)if(!await cache.match(abs(f)))return false;return true;}
async function setPointer(name){await (await caches.open(CACHE)).put(abs(POINTER),new Response(name));}
// The live shell's cache name, read from the pointer every time (another copy
// of this worker may have switched it). Older installs kept the shell in CACHE
// itself and have no pointer yet: that copy stays live until the first update.
async function liveName(){
 const p=await (await caches.open(CACHE)).match(abs(POINTER));if(!p)return CACHE;
 const name=await p.text();if(await caches.has(name))return name;
 const saved=(await caches.keys()).filter(n=>VERSIONED.test(n)).sort().reverse();
 for(const n of saved)if(await isComplete(await caches.open(n))){await setPointer(n);return n;}
 await (await caches.open(CACHE)).delete(abs(POINTER));return CACHE;
}
async function live(){return caches.open(await liveName());}
// Delete this app's caches older than the live one (including the old
// hash-versioned ones). A newer one may be another worker's update in progress.
async function prune(keep){for(const n of await caches.keys())if(n.startsWith(CACHE_PREFIX)&&n!==keep&&!(VERSIONED.test(n)&&VERSIONED.test(keep)&&n>keep))await caches.delete(n);}

function sameBytes(a,b){if(a.byteLength!==b.byteLength)return false;const x=new Uint8Array(a),y=new Uint8Array(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;return true;}

// Fetch the whole shell past the HTTP cache (GitHub Pages sends max-age=600).
// All-or-nothing: if any file fails or is not a 200, nothing is replaced, so a
// 404/503 or a half-finished deploy can never break the saved offline app.
// Resolves 'failed' (offline, or a file missing/not 200), 'same' (nothing new),
// 'new' (first full copy saved) or 'updated' (a saved copy existed and changed).
let running=null;
function refreshShell(){
 if(running)return running;
 running=(async()=>{
  try{
   const fresh=await Promise.all(SHELL.map(async f=>{const res=await fetch(abs(f),{cache:'no-cache'});if(!res.ok)throw Error(f+': HTTP '+res.status);return [abs(f),res];}));
   const cache=await live();let hadCopy=false,changed=false;
   for(const [url,res] of fresh){const old=await cache.match(url);if(!old){changed=true;continue;}hadCopy=true;if(!changed&&!sameBytes(await old.arrayBuffer(),await res.clone().arrayBuffer()))changed=true;}
   if(!changed)return 'same';
   // Save the new shell beside the live one; switch only once every file is in.
   const name=newName();
   try{
    const next=await caches.open(name);
    for(const [url,res] of fresh)await next.put(url,res);
    if(!await isComplete(next))throw Error('incomplete');
   }catch(e){await caches.delete(name).catch(()=>{});throw e;}
   // Another copy of this worker may have switched to a newer shell meanwhile.
   const now=await liveName();
   if(VERSIONED.test(now)&&now>name){await caches.delete(name);memo=null;return 'same';}
   await setPointer(name); // the switch: one entry
   memo=null;
   await prune(name).catch(()=>{});
   return hadCopy?'updated':'new';
  }catch{return 'failed';}
  finally{running=null;}
 })();
 return running;
}

// Install only succeeds once every shell file is saved. Otherwise the browser
// keeps the previous worker and its cache, so a weak connection during an
// update never leaves the phone without its offline app.
async function complete(){return isComplete(await live());}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // The cache name is shared with the running worker, so check the download itself too.
 if(await refreshShell()==='failed'||!await complete())throw Error('App files could not all be saved; keeping the previous version.');
 await self.skipWaiting();
})()));

// Remove this app's old caches (including the old hash-versioned ones). Cache
// Storage is shared by every project on <user>.github.io, so never touch
// caches without our prefix.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keep=await liveName();
 await prune(keep);
 // Once a pointer exists, shell files left in CACHE by an older install are unused.
 if(keep!==CACHE){const c=await caches.open(CACHE);for(const f of SHELL)await c.delete(abs(f));}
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
  const cache=await live(),cached=await cache.match(key,{ignoreSearch:true});
  // Remember which version each page was opened with, so it can be told
  // later whether a newer one has been saved since.
  if(isAppPage&&event.resultingClientId)remember(event.resultingClientId,cached?await version():'network');
  if(cached)return cached;
  const res=await fetch(req);
  if(res.ok&&res.type==='basic'){const copy=res.clone();cache.put(key,copy).then(()=>{memo=null;},()=>{});}
  return res;
 })());
});

// A short fingerprint of every saved app file: the app's version. '' means
// some files are not saved yet (the next check fills them in).
let memo=null;
function version(){
 if(!memo)memo=(async()=>{
  const cache=await live(),parts=[];
  for(const f of SHELL){const res=await cache.match(abs(f));if(!res)return '';parts.push(new Uint8Array(await crypto.subtle.digest('SHA-256',await res.arrayBuffer())));}
  const all=new Uint8Array(parts.length*32);parts.forEach((h,i)=>all.set(h,i*32));
  const hash=await crypto.subtle.digest('SHA-256',all);
  return [...new Uint8Array(hash)].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
 })();
 return memo;
}
// Version served to each open page (page id → version), kept for the few
// seconds until the page says hello. If the worker restarted in between, the
// current version is the best answer left.
const served=new Map();
function remember(id,v){served.set(id,v);if(served.size>50)served.delete(served.keys().next().value);}

// The page drives the update check, so no message is sent before it listens.
// Each page asks once which version it was opened with ("hello"), then on every
// "check" is told the latest version. A page that is older than the latest sees
// the update bar, even when another tab already downloaded the new version.
self.addEventListener('message',event=>{
 const msg=event.data,client=event.source;
 if(msg==='check'){
  // Pages built before version tracking send a plain "check": they are old by
  // definition, so once the check has reached the server (and the new version
  // is saved), offer them the update. Offline, say nothing.
  event.waitUntil(refreshShell().then(r=>{if(r!=='failed')client?.postMessage('updated');}));
  return;
 }
 if(msg?.type==='hello'){const known=client&&served.has(client.id)?served.get(client.id):null;if(client)served.delete(client.id);event.waitUntil((known!==null?Promise.resolve(known):version()).then(v=>client?.postMessage({type:'version',when:'opened',version:v})));return;}
 if(msg?.type==='check')event.waitUntil(refreshShell().then(version).then(v=>client?.postMessage({type:'version',when:'latest',version:v})));
});

// Phone notifications (sent by the "push-notify" function). Tapping one opens
// the report or the Feedback screen, in an open FindMyTree window if there is one.
self.addEventListener('push',event=>{
 let m={};try{m=event.data?event.data.json():{};}catch{m={body:event.data?.text()||''};}
 event.waitUntil(self.registration.showNotification(m.title||'FindMyTree',{body:m.body||'',tag:m.tag||undefined,renotify:Boolean(m.tag),icon:abs('./icons/icon-192.png'),data:{url:m.url||'./'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=new URL(event.notification.data?.url||'./',self.registration.scope).href;
 event.waitUntil((async()=>{
  const open=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>c.url.startsWith(self.registration.scope));
  if(open){await open.focus();open.postMessage({type:'open',url});return;}
  await self.clients.openWindow(url);
 })());
});

// Verifies the self-updating service worker: no cache version to bump, an
// update bar when a deployed file changes, and a working offline/503 fallback.
// Serves a throwaway COPY of static/, so the real files are never edited.
const {chromium}=require('playwright');
const {knownUser}=require('./known-user.cjs');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const ROOT=fs.mkdtempSync(path.join(os.tmpdir(),'findmytree-update-'));
fs.cpSync(path.join(__dirname,'../../static'),ROOT,{recursive:true});
let fail=false,missing=null,broken=null;
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 if(fail){res.writeHead(503);return res.end('ERROR PAGE');}
 if(missing&&req.url.split('?')[0].endsWith(missing)){res.writeHead(404);return res.end('not found');}
 // Headers say 200, then the body breaks off: saving this file fails part-way through an update.
 if(broken&&req.url.split('?')[0].endsWith(broken)){res.writeHead(200,{'content-type':'text/javascript','content-length':'500000'});res.write('// partial');return setTimeout(()=>res.destroy(),50);}
 const u=decodeURIComponent(req.url.split('?')[0]),f=path.join(ROOT,u.endsWith('/')?u+'index.html':u);
 fs.stat(f,(e,s)=>{if(e||!s.isFile()){res.writeHead(404);return res.end('not found');}
  res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':'max-age=600'});fs.createReadStream(f).pipe(res);});
}).listen(0);
(async()=>{
 const url=`http://localhost:${server.address().port}/`;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await knownUser(browser,{viewport:{width:390,height:844}});
 await context.route(r=>!r.href.startsWith(url),route=>route.abort('internetdisconnected')); // keep the test hermetic
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const bar=()=>page.evaluate(()=>{const t=document.getElementById('updateToast');return !t.hidden&&getComputedStyle(t).display!=='none';});
 const settle=()=>page.waitForTimeout(1500);
 // The saved app the worker serves: the cache the pointer names (older installs: the fixed-name cache).
 const LIVE=`async()=>{const p=await (await caches.open('findmytree-shell')).match('./__live-shell');return caches.open(p?await p.text():'findmytree-shell');}`;
 // Ask the browser to check sw.js and follow the replacement worker itself: the
 // old worker stays "activated" while its replacement installs, so watching
 // registration.active can finish too early. Resolves 'activated' (it took
 // over), 'redundant' (its install failed) or 'none' (no new worker).
 const updateWorker=()=>page.evaluate(async()=>{
  const r=await navigator.serviceWorker.getRegistration(),previous=r.active;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>finish(null,Error('Replacement worker did not finish within 60 seconds')),60000);
   let candidate;
   const finish=(state,error)=>{clearTimeout(timer);r.removeEventListener('updatefound',found);candidate?.removeEventListener('statechange',changed);error?reject(error):resolve(state);};
   const changed=()=>{if(candidate.state==='activated'||candidate.state==='redundant')finish(candidate.state);};
   const found=()=>{if(candidate)return;const next=r.installing||r.waiting;if(!next||next===previous)return;candidate=next;candidate.addEventListener('statechange',changed);changed();};
   r.addEventListener('updatefound',found);
   r.update().then(()=>{found();if(!candidate)finish('none');},error=>finish(null,error));
  });
 });
 const saved=file=>page.evaluate(`(${LIVE})().then(c=>c.match('./${file}')).then(r=>r&&r.text())`);
 try{
  await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);await settle();
  assert.equal(await bar(),false,'fresh install shows no update bar');
  const manifest=await page.evaluate(async()=>(await fetch('./manifest.webmanifest')).json());
  assert(manifest.icons.some(i=>i.sizes==='192x192')&&manifest.icons.some(i=>i.sizes==='512x512')&&manifest.icons.some(i=>i.purpose==='maskable'),'manifest has installable icons');
  for(const i of manifest.icons)assert.equal((await page.request.get(url+i.src)).status(),200,i.src);
  await page.reload();await settle();
  assert.equal(await bar(),false,'unchanged reload shows no update bar');
  // A second tab left open on the old version (e.g. a forgotten browser tab).
  const old=await context.newPage();await old.goto(url);await old.waitForTimeout(1500);

  const index=path.join(ROOT,'index.html');
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace('</body>','<i id="__new"></i></body>'));
  await page.reload();
  await page.waitForSelector('#updateToast:not([hidden])',{timeout:10000});
  assert.equal(await page.$('#__new'),null,'old page keeps running until the user chooses to refresh');
  await Promise.all([page.waitForNavigation(),page.click('#updateReload')]);await settle();
  assert(await page.$('#__new'),'Refresh loads the new index.html');
  assert.equal(await bar(),false,'no update bar after refreshing');
  // The other tab is still old. The new version is already saved, yet it must still be offered there.
  assert.equal(await old.$('#__new'),null,'old tab still shows the old page');
  await old.evaluate(()=>dispatchEvent(new Event('online')));
  await old.waitForSelector('#updateToast:not([hidden])',{timeout:10000});
  await old.close();

  fs.appendFileSync(path.join(ROOT,'style.css'),'\n/* changed */');
  await page.reload();await page.waitForSelector('#updateToast:not([hidden])',{timeout:10000});
  await page.click('#updateDismiss');assert.equal(await bar(),false,'update bar can be dismissed');
  await page.reload();await settle();
  assert(await page.evaluate(async()=>(await (await fetch('./style.css')).text()).includes('/* changed */')),'dismissed update applies on next launch');

  // A new sw.js must remove this app's old hash-versioned cache but never another app's cache.
  await page.evaluate(async()=>{await caches.open('other-app-v3');await caches.open('findmytree-shell-227ff680da89');});
  fs.appendFileSync(path.join(ROOT,'sw.js'),'\n// new worker');
  assert.equal(await updateWorker(),'activated','new worker takes over');
  const names=await page.evaluate(()=>caches.keys());
  assert(names.includes('other-app-v3'),'caches of other apps on the origin survive');
  assert(!names.includes('findmytree-shell-227ff680da89'),'old versioned cache is removed');

  // A new worker that cannot save every file must not take over: the old one
  // and its saved app stay (a weak connection mid-update keeps the app usable).
  await page.evaluate(async()=>{await caches.open('findmytree-shell-0ld0ld0ld0ld');});
  missing='icons/maskable-512.png';fs.appendFileSync(path.join(ROOT,'sw.js'),'\n// newer worker');
  assert.equal(await updateWorker(),'redundant','failed install: the new worker is discarded');
  assert((await page.evaluate(()=>caches.keys())).includes('findmytree-shell-0ld0ld0ld0ld'),'failed install: the new worker never activated');
  assert(await saved('icons/maskable-512.png'),'failed install: saved files untouched');
  missing=null;
  // A saved copy missing a file still checks for updates, fills the gap and offers the refresh.
  await page.evaluate(`(${LIVE})().then(async c=>{for(const k of await c.keys())if(k.url.endsWith('maskable-512.png'))await c.delete(k);})`);
  fs.appendFileSync(path.join(ROOT,'app.js'),'\n// changed again');
  await page.reload();await page.waitForSelector('#updateToast:not([hidden])',{timeout:10000});
  assert(await saved('icons/maskable-512.png'),'incomplete copy refilled');
  await Promise.all([page.waitForNavigation(),page.click('#updateReload')]);await settle();
  assert.equal(await bar(),false,'no update bar after refreshing');

  // Saving breaks part-way through an update (here backend.js; on a phone, a full
  // disk): the saved app must stay entirely the old version, never a mix.
  // First let the worker left waiting by the failed install above take over, so
  // the only update in play is the one this step makes.
  assert.notEqual(await updateWorker(),'redundant','the waiting worker installs once every file is back');
  await page.reload();await settle();
  if(await bar())await Promise.all([page.waitForNavigation(),page.click('#updateReload')]).then(settle);
  const before={index:await saved('index.html'),app:await saved('app.js'),backend:await saved('backend.js')};
  const cachesBefore=(await page.evaluate(()=>caches.keys())).filter(n=>n.startsWith('findmytree-shell')).sort();
  fs.writeFileSync(path.join(ROOT,'index.html'),fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace('</body>','<i id="__mixed"></i></body>'));
  fs.appendFileSync(path.join(ROOT,'app.js'),'\n// half-saved update');
  broken='backend.js';
  await page.reload();await settle();
  assert.equal(await page.$('#__mixed'),null,'broken update: the page is still the old version');
  assert.equal(await bar(),false,'broken update: no update offered');
  assert.equal(await saved('index.html'),before.index,'broken update: saved index.html unchanged');
  assert.equal(await saved('app.js'),before.app,'broken update: saved app.js unchanged');
  assert.equal(await saved('backend.js'),before.backend,'broken update: saved backend.js unchanged');
  assert.deepEqual((await page.evaluate(()=>caches.keys())).filter(n=>n.startsWith('findmytree-shell')).sort(),cachesBefore,'broken update: half-saved copy removed');
  broken=null;
  await page.reload();await page.waitForSelector('#updateToast:not([hidden])',{timeout:10000});
  await Promise.all([page.waitForNavigation(),page.click('#updateReload')]);await settle();
  assert(await page.$('#__mixed'),'next good check installs the whole update');
  assert((await saved('app.js')).includes('half-saved update'),'next good check saves the new app.js');

  fail=true;await page.reload();await settle();
  assert(await page.$('#__new'),'server returning 503: saved app still loads');
  fail=false;await context.setOffline(true);await page.reload().catch(()=>{});
  assert(await page.$('#__new'),'offline: saved app still loads');
  assert.deepEqual(errors.filter(e=>/service ?worker|sw\.js|pwa/i.test(e)),[],'no service-worker page errors');
  console.log('Self-updating service worker verified.');
 }finally{await browser.close();server.close();fs.rmSync(ROOT,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});

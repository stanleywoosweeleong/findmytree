// Registers the service worker, asks it to look for a new version on every
// launch and whenever the app returns to the foreground, and shows a
// "new version" bar when this page is older than the latest saved version.
// Nothing reloads without a tap, so half-filled forms are never lost.
(()=>{
 const bar=document.getElementById('updateToast');
 document.getElementById('updateReload').onclick=()=>location.reload();
 document.getElementById('updateDismiss').onclick=()=>{bar.hidden=true;dismissed=latest;};
 if(!('serviceWorker' in navigator)||location.protocol==='file:')return;
 let opened=null,latest=null,dismissed=null,ask;
 const worker=()=>navigator.serviceWorker.ready.then(reg=>reg.active);
 const show=()=>{if(opened&&latest&&latest!==opened&&latest!==dismissed)bar.hidden=false;};
 navigator.serviceWorker.addEventListener('message',e=>{
  const m=e.data;
  if(m==='updated'){bar.hidden=false;return;}
  if(m?.type!=='version')return;
  if(m.when==='opened'){opened=m.version;ask?.();}
  else{latest=m.version;show();}
 });
 const check=()=>{if(navigator.onLine===false||!opened)return;worker().then(w=>w?.postMessage({type:'check'})).catch(()=>{});};
 // First learn which version this page is, then look for a newer one.
 const start=()=>navigator.serviceWorker.register('./sw.js').then(()=>worker()).then(w=>{ask=()=>{ask=null;check();};w?.postMessage({type:'hello'});}).catch(()=>{});
 if(document.readyState==='complete')start();else addEventListener('load',start);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});
 addEventListener('online',check);
})();

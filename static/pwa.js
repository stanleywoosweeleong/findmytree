// Registers the service worker, asks it to look for a new version on every
// launch and whenever the app returns to the foreground, and shows a
// "new version" bar when it finds one. Nothing reloads without a tap, so
// half-filled forms are never lost.
(()=>{
 const bar=document.getElementById('updateToast');
 document.getElementById('updateReload').onclick=()=>location.reload();
 document.getElementById('updateDismiss').onclick=()=>{bar.hidden=true;};
 if(!('serviceWorker' in navigator)||location.protocol==='file:')return;
 const check=()=>{if(navigator.onLine===false)return;navigator.serviceWorker.ready.then(reg=>reg.active&&reg.active.postMessage('check')).catch(()=>{});};
 navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='updated')bar.hidden=false;});
 const register=()=>navigator.serviceWorker.register('./sw.js').then(check).catch(()=>{});
 if(document.readyState==='complete')register();else addEventListener('load',register);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});
 addEventListener('online',check);
})();

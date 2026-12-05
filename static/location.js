// One user-initiated lookup at a time; no continuous tracking or bulk geocoding.
window.treeLocation=(()=>{
 const directory=window.MY_DISTRICTS||{};let lastRequest=0,inFlight=null,lastFix=null,tail=Promise.resolve();
 const normal=value=>String(value||'').toLowerCase().replace(/^(w\.?p\.?|wilayah persekutuan)\s*/, '').replace(/\b(daerah|district|wilayah persekutuan|w\.p\.)\b/g,'').replace(/[^a-z0-9]/g,'').replace(/^hulu/,'ulu');
 async function performLookup(lat,lng){
  const key=`ft-place2:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
  try{const cached=JSON.parse(localStorage.getItem(key)||'null');if(cached&&Date.now()-cached.saved<30*86400000)return cached.place;}catch{}
  if(!navigator.onLine) return null;
  if(inFlight)await inFlight.catch(()=>{});
  const delay=Math.max(0,1100-(Date.now()-lastRequest));if(delay)await new Promise(r=>setTimeout(r,delay));
  lastRequest=Date.now();
  inFlight=(async()=>{
   const base=window.FINDMYTREE_CONFIG?.reverseGeocodeUrl||'https://nominatim.openstreetmap.org/reverse';
   const url=new URL(base);Object.entries({format:'jsonv2',lat,lon:lng,zoom:18,addressdetails:1,'accept-language':'en'}).forEach(([k,v])=>url.searchParams.set(k,v));
   const response=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('District lookup unavailable');const data=await response.json(),a=data.address||{};
   const state=Object.keys(directory).find(s=>normal(s)===normal(a.state)||normal(s)===normal(a.city)&&s.startsWith('W.P.'))||'';
   const candidates=[a.district,a.county,a.state_district];
   const district=(directory[state]||[]).find(d=>candidates.some(c=>normal(c)===normal(d)))||((state.startsWith('W.P.')&&directory[state]?.length===1)?directory[state][0]:'');
   const place={state,district,road:a.road||a.pedestrian||'',locality:a.suburb||a.quarter||a.neighbourhood||a.village||a.town||a.city||'',label:[district||a.district||a.county||a.state_district||a.city,state||a.state].filter(Boolean).join(', ')};
   try{localStorage.setItem(key,JSON.stringify({saved:Date.now(),place}));}catch{}return place;
  })();
  try{return await inFlight;}catch{return null;}finally{inFlight=null;}
 }
 // Ask for a precise fix; if the phone has no signal in time, try once more at
 // lower accuracy before giving up. Both ask for a fresh reading, never one the
 // phone saved earlier: the user may have walked to another tree since.
 // Errors carry .code: 'denied' (blocked for the app), 'off' (no position: often location
 // switched off on the phone) or 'nosignal'.
 const DENIED='Location is blocked for FindMyTree. Allow it in your phone settings, then tap Use my location again. iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App. Android: tap the icon beside the web address → Permissions → Location.';
 const OFF='Your phone could not find its location. Check that Location is switched on in the phone settings (Location Services on iPhone), step into the open, then tap Use my location again.';
 const NOSIGNAL='No GPS signal yet. Step into the open, away from buildings and thick trees, then tap Use my location again.';
 function fail(e){const code=e&&e.code===1?'denied':e&&e.code===2?'off':'nosignal';const err=Error({denied:DENIED,off:OFF,nosignal:NOSIGNAL}[code]);err.code=code;return err;}
 function ask(opts){return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,opts));}
 async function capture(){if(!navigator.geolocation){const err=Error('GPS is unavailable in this browser.');err.code='nosignal';throw err;}let p;try{p=await ask({enableHighAccuracy:true,timeout:15000,maximumAge:0});}catch(e){if(e&&e.code===1)throw fail(e);try{p=await ask({enableHighAccuracy:false,timeout:15000,maximumAge:0});}catch(e2){throw fail(e2);}}lastFix={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:Math.round(p.coords.accuracy),captured:Date.now()};return lastFix;}
 return {lookup:(lat,lng)=>{const task=tail.then(()=>performLookup(lat,lng));tail=task.catch(()=>{});return task;},capture,last:()=>lastFix&&Date.now()-lastFix.captured<300000?lastFix:null};
})();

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
 function capture(){return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('GPS is unavailable in this browser.'));navigator.geolocation.getCurrentPosition(p=>{lastFix={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:Math.round(p.coords.accuracy),captured:Date.now()};resolve(lastFix);},e=>reject(Error(e.code===1?'Location permission denied. Allow location in browser settings or choose the position manually.':'Could not get your location. Move into an open area or choose the position manually.')),{enableHighAccuracy:true,timeout:20000,maximumAge:0});});}
 return {lookup:(lat,lng)=>{const task=tail.then(()=>performLookup(lat,lng));tail=task.catch(()=>{});return task;},capture,last:()=>lastFix&&Date.now()-lastFix.captured<300000?lastFix:null};
})();

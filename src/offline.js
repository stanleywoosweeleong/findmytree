// Durable outbox: commit locally before attempting any network write.
export function createStore(){
 let opened;
 const open=()=>opened ||= new Promise((resolve,reject)=>{const r=indexedDB.open('findmytree-field-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('queue',{keyPath:'id'});r.result.createObjectStore('cache');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Device storage unavailable. Enable browser storage to save field records.'));});
 async function run(name,mode,action){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction(name,mode);let result;const req=action(tx.objectStore(name));req.onsuccess=()=>{result=req.result;};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(Error('Could not save on this device. Free storage space, then try again. Your form has not been submitted.'));});}
 return {get:key=>run('cache','readonly',s=>s.get(key)),put:(key,value)=>run('cache','readwrite',s=>s.put(value,key)),del:key=>run('cache','readwrite',s=>s.delete(key)),entries:()=>run('queue','readonly',s=>s.getAll()),save:item=>run('queue','readwrite',s=>s.put(item))};
}
import { publicSubmit } from './human.js';
const NOT_CHECKED='Not sent yet: it needs a quick person check. Open Sync status and tap Retry upload.';
const networkError=e=>!navigator.onLine||/fetch|network|timeout|abort|load failed/i.test(e.message||'');
export function installOffline(client,config={}){
 const db=createStore(),auth=window.cloudAuth,onlineApi=window.cloudApi,onlineInit=auth.init.bind(auth),onlineLogout=auth.logout.bind(auth);
 // The person check is only opened when the visitor acts (a new report, Retry,
 // Sync now); background uploads use a recent pass or wait. One check per run.
 let askAgain=false;
 let syncing=false,shellReady=false,identityOffline=false,connectionLost=false,lastSync='';
 const owner=()=>auth.status().userId||null;
 const notify=()=>window.dispatchEvent(new Event('fieldqueuechange'));
 const mine=async()=> (await db.entries()).filter(i=>i.owner===owner() || i.owner===null);
 const cacheKey=path=>path==='trees'?'trees':`${owner()||'public'}:${path}`;
 async function loadProfile(){const saved=await db.get('profile');if(saved){auth.restoreProfile(saved);identityOffline=true;}return Boolean(saved&&saved.userId);}
 auth.init=async()=>{
  if(!navigator.onLine){await loadProfile();return auth.status().signedIn;}
  try{const result=await onlineInit();await db.put('profile',auth.exportProfile());identityOffline=false;connectionLost=false;return result;}
  catch(e){if(!networkError(e))throw e;connectionLost=true;return loadProfile();}
 };
 auth.logout=async()=>{if(!navigator.onLine||identityOffline)throw Error('Reconnect before signing out. Saved work stays on this device.');await onlineLogout();await db.del('profile');notify();};
 async function overlay(path,base){
  const pending=(await mine()).filter(i=>i.status!=='synced');
  if(path==='trees'){
   const result=[...(base||[])];for(const i of pending.filter(i=>i.kind==='trees')){const tree={...i.data,id:i.id,created:i.recordedAt,authority:auth.authorities().find(a=>a.id===i.data.authority_id)?.name||'',_pending:true};const n=result.findIndex(t=>t.id===i.id);if(n<0)result.unshift(tree);else result[n]=tree;}
   return result;
  }
  if(path.startsWith('trees/')){
   const id=path.split('/')[1],local=pending.find(i=>i.kind==='trees'&&i.id===id);
   const tree=base|| (local?{...local.data,id,created:local.recordedAt,authority:auth.authorities().find(a=>a.id===local.data.authority_id)?.name||'',inspections:[],_pending:true}:null);
   if(!tree)throw Error('This tree is not saved on this device. Open it while online before inspecting it offline.');
   const additions=pending.filter(i=>i.kind==='inspections'&&i.data.tree_id===id).map(i=>({...i.data,id:i.id,created:i.recordedAt,recorded_at:i.recordedAt,_pending:true}));
   return {...tree,inspections:[...additions,...(tree.inspections||[])]};
  }
  // A planting claim waiting to upload shows in My trees on this device.
  if(path==='plantings'){const result=[...(base||[])];for(const i of pending.filter(i=>i.kind==='trees'&&i.data.planted_by_me==='yes'))if(!result.some(p=>p.tree_id===i.id))result.unshift({tree_id:i.id,planter:owner(),planter_name:i.data.planter_name,planted_on:i.data.planted_on,status:'Waiting to upload',review_note:'',created:i.recordedAt});return result;}
  return base||[];
 }
 window.cloudApi=async(path,data)=>{
  if(data&&['trees','inspections','reports'].includes(path)){
   if(path!=='reports'&&!owner())throw Error('Sign in with Google while online before mapping trees.');
   const item={id:crypto.randomUUID(),kind:path,data:structuredClone(data),owner:owner(),recordedAt:new Date().toISOString(),status:'pending',error:''};
   await db.save(item);notify();void sync({ask:true});return {id:item.id,queued:true};
  }
  if(data){if(!navigator.onLine||identityOffline)throw Error('This action requires a connection. Field registrations, inspections and reports can be saved offline.');return onlineApi(path,data);}
  if(path==='staff')return {authenticated:Boolean(owner())};
  const key=cacheKey(path);
  if(navigator.onLine&&!identityOffline&&!connectionLost){
   try{const result=await onlineApi(path);await db.put(key,result);return overlay(path,result);}
   catch(e){if(!networkError(e)){
     if(path.startsWith('trees/')&&(await mine()).some(i=>i.kind==='trees'&&i.id===path.split('/')[1]))return overlay(path,null);
     throw e;
    }connectionLost=true;notify();}
  }
  let cached=await db.get(key);
  if(!cached&&path.startsWith('trees/')){const tree=((await db.get('trees'))||[]).find(t=>t.id===path.split('/')[1]);if(tree)cached={...tree,inspections:[],_historyUnavailable:true};}
  return overlay(path,cached);
 };
 async function sync({ask=false}={}){
  if(!navigator.onLine)return;
  if(syncing){if(ask)askAgain=true;return;}
  syncing=true;notify();let mayAsk=ask;
  const perform=async()=>{
   try{
    await onlineInit();await db.put('profile',auth.exportProfile());identityOffline=false;connectionLost=false;
    const items=(await mine()).filter(i=>i.status!=='synced').sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt));
    for(const item of items){
     if(item.owner!==null&&item.owner!==owner())continue;
     if(item.kind==='inspections'||item.data.tree_id){const parent=(await db.entries()).find(i=>i.id===item.data.tree_id);if(parent&&parent.status!=='synced'){item.error='Waiting for its tree registration to sync.';await db.save(item);continue;}}
     const checked=item.kind==='reports'&&!owner()&&Boolean(config.turnstileSiteKey);
     try{
      if(checked)await publicSubmit(config,'report',{p_id:item.id,p_data:item.data,p_recorded_at:item.recordedAt},{ask:mayAsk});
      else{
       const {error}=await client.rpc('ft_sync_record',{p_id:item.id,p_kind:item.kind,p_data:item.data,p_recorded_at:item.recordedAt});
       if(error)throw Object.assign(Error(error.message),{code:error.code});
      }
      // Refresh the cached tree before discarding a queue photo/body.
      if(item.kind==='trees'){
       const list=(await db.get('trees'))||[];
       if(!list.some(t=>t.id===item.id)){const {planted_by_me,planter_name,planted_on,...open}=item.data;list.unshift({...open,id:item.id,created:item.recordedAt,authority:auth.authorities().find(a=>a.id===item.data.authority_id)?.name||''});await db.put('trees',list);}
      }
      if(item.kind==='inspections'){
       const key=cacheKey('trees/'+item.data.tree_id),cached=await db.get(key);
       if(cached){cached.inspections=(cached.inspections||[]).filter(i=>i.id!==item.id);cached.inspections.unshift({...item.data,id:item.id,created:new Date().toISOString(),recorded_at:item.recordedAt});await db.put(key,cached);}
      }
      item.status='synced';item.error='';item.syncedAt=new Date().toISOString();
      // The tree is saved even when its planting claim is refused: say so.
      if(item.kind==='trees'&&item.data.planted_by_me==='yes'){
       let claim={error:true};try{claim=await client.rpc('ft_tree_planting',{p_tree_id:item.id});}catch{}
       if(!claim.error&&Array.isArray(claim.data)&&!claim.data.length)item.error='Tree uploaded, but your planting claim was not accepted. A claim needs a photo and GPS accurate to ±30 m. Open Help → Send feedback if you need help.';
      }
     }catch(e){
      if(e.code==='declined'||e.code==='needs-check'){mayAsk=false;item.status='attention';item.error=NOT_CHECKED;}
      else if(e.code==='captcha'){mayAsk=false;item.status='attention';item.error=e.message;}
      else{item.status=networkError(e)?'pending':'attention';item.error=networkError(e)?'Connection interrupted. Safe on this device; retry when connected.':e.message;if(networkError(e))connectionLost=true;}
     }
     await db.save(item);notify();if(connectionLost)break;
    }
    lastSync=new Date().toISOString();
   }catch(e){connectionLost=networkError(e);for(const item of await mine()){if(item.status!=='synced'){item.error=networkError(e)?'Waiting for a connection.':`Sign in again with the original account to upload. ${e.message}`;await db.save(item);}}}
  };
  try{if(navigator.locks)await navigator.locks.request('findmytree-outbox',perform);else await perform();}
  finally{syncing=false;notify();window.dispatchEvent(new Event('fieldsynccomplete'));if(askAgain){askAgain=false;void sync({ask:true});}}
 }
 window.fieldOffline={
  sync,
  async state(){const hiddenPending=(await db.entries()).filter(i=>i.owner!==null&&i.owner!==owner()&&i.status!=='synced').length;return {hiddenPending,online:navigator.onLine&&!connectionLost,syncing,shellReady,identityOffline,lastSync,items:await mine()};},
  async export(){const contents={exportedAt:new Date().toISOString(),records:await mine()};const url=URL.createObjectURL(new Blob([JSON.stringify(contents,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='findmytree-field-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},
  async retry(id){const i=(await mine()).find(i=>i.id===id);if(i&&i.status!=='synced'){i.status='pending';i.error='';await db.save(i);}await sync({ask:true});},
  async start(){
   await db.get('profile');
   if('serviceWorker' in navigator){try{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;shellReady=true;notify();}catch{shellReady=false;notify();}}
   navigator.storage?.persist?.().catch(()=>{});
  }
 };
 addEventListener('online',()=>{connectionLost=false;void sync();notify();});addEventListener('offline',notify);
 setInterval(()=>{if(navigator.onLine)void mine().then(items=>{if(items.some(i=>i.status!=='synced'))void sync();});},30000);
}

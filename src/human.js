// Cloudflare Turnstile "person check" for visitors who are not signed in.
// Used only when config.turnstileSiteKey is set. A small dialog opens on top of
// whatever is open; usually the check passes in a second or two without a tap. Resolves with a one-use token; rejects with code 'declined'
// (closed by the visitor) or 'unavailable' (script blocked or offline).
const SCRIPT='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading=null;
function load(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 return loading ||= new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=SCRIPT;s.async=true;
  s.onload=()=>window.turnstile?resolve(window.turnstile):reject(Error('unavailable'));
  s.onerror=()=>{loading=null;reject(Error('unavailable'));};
  document.head.append(s);
 });
}
const fail=(message,code)=>Object.assign(Error(message),{code});
export async function humanCheck(siteKey){
 let ts;
 try{ts=await load();}catch{throw fail('The person check could not load. Check your connection and try again.','unavailable');}
 const dialog=document.createElement('dialog');dialog.className='human-check';
 dialog.innerHTML='<p class="human-title">Checking before sending…</p><p class="hint">This keeps automated spam out of the tree records. If a box appears, tap it.</p><div class="human-widget"></div><button type="button" class="human-cancel">Cancel</button>';
 document.body.append(dialog);
 return new Promise((resolve,reject)=>{
  let id,done=false;
  const finish=(ok,value)=>{if(done)return;done=true;clearTimeout(timer);try{if(id!==undefined)ts.remove(id);}catch{}dialog.close();dialog.remove();ok?resolve(value):reject(value);};
    const timer=setTimeout(()=>finish(false,fail('The person check took too long. Please try again.','unavailable')),120000);
  dialog.querySelector('.human-cancel').onclick=()=>finish(false,fail('Not sent: the person check was closed.','declined'));
  // Escape/back after the check passed: keep going, the record is being sent.
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(dialog.classList.contains('passed'))return;finish(false,fail('Not sent: the person check was closed.','declined'));});
  // Shown at once (a hidden widget may not run); it closes by itself when the check passes.
  dialog.showModal();const shownAt=Date.now();
  try{
   id=ts.render(dialog.querySelector('.human-widget'),{sitekey:siteKey,appearance:'interaction-only',
    // Passed: say so, and keep the panel up about 1.5 s in all so it can be read.
    callback:token=>{if(done)return;dialog.classList.add('passed');dialog.querySelector('.human-title').textContent='✓ Checked — sending…';dialog.querySelector('.human-cancel').disabled=true;setTimeout(()=>finish(true,token),Math.max(700,1500-(Date.now()-shownAt)));},
    'error-callback':()=>{finish(false,fail('The person check did not pass. Please try again.','unavailable'));return true;},
    'expired-callback':()=>{try{ts.reset(id);}catch{}},
    'unsupported-callback':()=>finish(false,fail('This browser cannot run the person check. Sign in with Google to send instead.','unavailable'))});
  }catch{finish(false,fail('The person check could not load. Check your connection and try again.','unavailable'));}
 });
}
// A passed check earns a short pass from the server (10 minutes, this
// connection), kept for this browser tab, so several saved reports and a
// feedback message need one check. Without a valid pass, ask=false fails with
// code 'needs-check' instead of opening the check (background uploads).
const PASS_KEY='findmytree-check-pass';
function storedPass(){try{const p=sessionStorage.getItem(PASS_KEY)||'';return Number(p.split('.')[0])>Date.now()+15000?p:'';}catch{return '';}}
const keepPass=p=>{try{if(p)sessionStorage.setItem(PASS_KEY,p);else sessionStorage.removeItem(PASS_KEY);}catch{}};
async function send(config,body){
 const res=await fetch(config.supabaseUrl+'/functions/v1/public-submit',{method:'POST',headers:{'content-type':'application/json',apikey:config.publishableKey},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 let out={};try{out=await res.json();}catch{}
 if(out.pass)keepPass(out.pass);
 return {ok:res.ok,out};
}
// Sends a signed-out report or feedback through the "public-submit" function.
export async function publicSubmit(config,kind,record,{ask=true}={}){
 const pass=storedPass();
 if(pass){
  const {ok,out}=await send(config,{kind,record,pass});
  if(ok)return;
  if(out.code!=='captcha')throw fail(out.error||'Could not send. Please try again.','refused');
  keepPass('');
 }
 if(!ask)throw fail('Not sent yet: it needs a quick person check.','needs-check');
 const token=await humanCheck(config.turnstileSiteKey);
 const {ok,out}=await send(config,{kind,token,record});
 if(!ok)throw fail(out.error||'Could not send. Please try again.',out.code==='captcha'?'captcha':'refused');
}

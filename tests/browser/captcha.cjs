// Person check (Cloudflare Turnstile) for signed-out reports and feedback.
// Turnstile and the "public-submit" function are faked; nothing leaves the test.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
// The test chooses its own site key, or none (the direct path).
const config=require('./config-without-captcha.cjs').text;
const FAKE_TURNSTILE=`window.turnstile={render(el,o){const n=window.tsRenders=(window.tsRenders||0)+1;const mode=window.tsMode||'pass';
 if(mode==='pass')setTimeout(()=>o.callback('token-'+n),50);
 else if(mode==='error')setTimeout(()=>o['error-callback'](),50);
 else{const b=document.createElement('button');b.type='button';b.id='tsbox';b.textContent='Verify you are human';b.onclick=()=>o.callback('token-'+n);el.append(b);}
 return 'w'+n;},remove(){},reset(){}};`;
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'tester@example.test',app_metadata:{provider:'google'}}};}
async function open(browser,{user,siteKey=true,lang}={}){
 const context=await knownUser(browser,{viewport:{width:390,height:844},serviceWorkers:'block',geolocation:{latitude:3.1001,longitude:101.6001,accuracy:8},permissions:['geolocation']});
 const calls=[],fn=[],s=user&&session(user);let reply={status:200,json:{ok:true}},scriptLoads=0;
 if(s)await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 if(lang)await context.addInitScript(l=>localStorage.setItem('findmytree-lang',l),lang);
 await context.route('**/static/config.js',r=>r.fulfill({contentType:'text/javascript',body:siteKey?config.replace(/\}\s*;?\s*$/,",turnstileSiteKey:'0xTEST-SITE-KEY'};"):config}));
 await context.route('https://challenges.cloudflare.com/**',r=>{scriptLoads++;return r.fulfill({contentType:'text/javascript',body:FAKE_TURNSTILE});});
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:{address:{road:'Persiaran Sultan',city:'Shah Alam',district:'Petaling',state:'Selangor'}}}));
 await context.route(API+'/**',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let data=[];
  if(p==='/functions/v1/public-submit'){if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});fn.push({body:req.postDataJSON(),apikey:req.headers()['apikey']});return route.fulfill({status:reply.status,json:reply.json,headers:{'access-control-allow-origin':'*'}});}
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
  else if(p.endsWith('/ft_authorities'))data=[{id:'90000000-0000-0000-0000-000000000002',name:'Test council',state:'Selangor'}];
  else if(p.endsWith('/ft_trees'))data=[{id:'c0000000-0000-0000-0000-000000000001',authority_id:null,lat:3.08,lng:101.52,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Community road',district:'Petaling',state:'Selangor'}}];
  else if(p.endsWith('/ft_feedback')){calls.push(['ft_feedback',req.postDataJSON()]);data=null;}
  else if(p.includes('/rpc/')){calls.push([p.split('/').pop(),req.postDataJSON()]);data=req.postDataJSON().p_id||null;}
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_);await page.locator('#list .record').first().waitFor();
 return {page,calls,fn,errors,context,setReply:r=>{reply=r;},loads:()=>scriptLoads};
}
// Close the report's confirmation once it has replaced the form.
const shut=async page=>{for(let i=0;i<50&&await page.evaluate(()=>Boolean(document.querySelector('#entryForm')));i++)await page.waitForTimeout(100);await page.evaluate(()=>{const m=document.querySelector('#modal');if(m?.open)m.close();});};
const until=async(page,f,what)=>{for(let i=0;i<100;i++){if(await f())return;await page.waitForTimeout(100);}throw Error('Timed out: '+what);};
const items=page=>page.evaluate(async()=>(await window.fieldOffline.state()).items);
async function report(page,text){
 await page.getByRole('button',{name:'Report a concern',exact:false}).first().click();
 await page.locator('#gps').click();await page.locator('#gpsStatus').filter({hasText:'accuracy'}).waitFor();
 await page.locator('#entryForm [name="landmark"]').fill('Gate');await page.locator('[name="description"]').fill(text);
 await page.getByRole('button',{name:'Save report for submission'}).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  // 1. Signed out, check passes: the report goes through the function, never straight to the database.
  const a=await open(browser);
  assert.equal(a.loads(),0,'Turnstile is not loaded until something is sent');
  await report(a.page,'Branch hanging');
  // The check stays readable: about 1.5 s, ending with "Checked — sending".
  const opened=Date.now();
  await a.page.locator('dialog.human-check').getByText('✓ Checked — sending…').waitFor();
  await a.page.locator('dialog.human-check').waitFor({state:'detached'});
  assert(Date.now()-opened>=1300,'check panel visible long enough to read');
  await until(a.page,async()=>(await items(a.page)).some(i=>i.status==='synced'),'report synced');
  assert.equal(a.fn.length,1);assert.equal(a.fn[0].body.kind,'report');assert.equal(a.fn[0].body.token,'token-1');
  assert.equal(a.fn[0].body.record.p_data.description,'Branch hanging');assert.match(a.fn[0].apikey,/^sb_publishable_/);
  assert.equal(a.calls.filter(c=>c[0]==='ft_sync_record').length,0,'no direct database write');
  assert.equal(await a.page.locator('dialog.human-check').count(),0,'check dialog removed after passing');
  // Feedback from Help also goes through the function.
  await a.page.keyboard.press('Escape');
  await a.page.locator('.nav[data-action="help"]').click();await a.page.locator('#helpFeedback').click();
  await a.page.locator('[name="message"]').fill('Easy to use');await a.page.locator('#feedbackForm button').click();
  await a.page.locator('#toast').filter({hasText:'feedback was sent'}).waitFor();
  assert.equal(a.fn.length,2);assert.equal(a.fn[1].body.kind,'feedback');assert.deepEqual(a.fn[1].body.record,{message:'Easy to use',contact:'',page:'trees'});
  assert.notEqual(a.fn[1].body.token,a.fn[0].body.token,'every submission has its own token');
  assert.equal(a.calls.filter(c=>c[0]==='ft_feedback').length,0);
  // Feedback refused by the check: the form stays open with the message.
  await a.page.locator('.nav[data-action="help"]').click();await a.page.locator('#helpFeedback').click();
  await a.page.evaluate(()=>{window.tsMode='error';});
  await a.page.locator('[name="message"]').fill('Second note');await a.page.locator('#feedbackForm button').click();
  await a.page.locator('#feedbackForm').getByText('The person check did not pass',{exact:false}).waitFor();
  assert.equal(a.fn.length,2);
  assert.deepEqual(a.errors,[]);await a.context.close();

  // 2. A tap is needed, the visitor closes the check: the report stays on the
  //    phone, background syncs do not nag, Retry asks again and sends it.
  const b=await open(browser);
  await b.page.evaluate(()=>{window.tsMode='box';});
  await report(b.page,'Roots lifting path');
  const box=b.page.locator('dialog.human-check');
  await box.getByText('Checking before sending',{exact:false}).waitFor();
  await box.getByRole('button',{name:'Cancel'}).click();
  await until(b.page,async()=>(await items(b.page)).some(i=>i.status==='attention'),'report waits');
  assert.match((await items(b.page))[0].error,/needs a quick person check/);
  const renders=await b.page.evaluate(()=>window.tsRenders);
  await b.page.evaluate(()=>window.fieldOffline.sync());
  assert.equal(await b.page.evaluate(()=>window.tsRenders),renders,'background sync does not ask again');
  assert.equal(b.fn.length,0);
  const id=(await items(b.page))[0].id;
  const retry=b.page.evaluate(i=>window.fieldOffline.retry(i),id);
  await b.page.locator('#tsbox').click();await retry;
  await until(b.page,async()=>(await items(b.page)).every(i=>i.status==='synced'),'sent after retry');
  assert.equal(b.fn.length,1);assert.equal(b.fn[0].body.record.p_id,id);
  assert.deepEqual(b.errors,[]);await b.context.close();

  // 3. The hourly limit refuses it: the message is shown and the report is kept.
  const c=await open(browser);
  c.setReply({status:400,json:{error:'Too many submissions in the last hour. Please wait a while and try again.'}});
  await report(c.page,'Fallen tree');
  await until(c.page,async()=>(await items(c.page)).some(i=>i.status==='attention'),'refused');
  assert.match((await items(c.page))[0].error,/Too many submissions/);
  await c.context.close();

  // 4. Malay: the check dialog is translated.
  const m=await open(browser,{lang:'ms'});
  await m.page.evaluate(()=>{window.tsMode='box';});
  await m.page.locator('.nav[data-action="help"]').click();await m.page.locator('#helpFeedback').click();
  await m.page.locator('[name="message"]').fill('Bagus');await m.page.locator('#feedbackForm button').click();
  await m.page.locator('dialog.human-check').getByText('Menyemak sebelum menghantar',{exact:false}).waitFor();
  await m.page.locator('dialog.human-check').getByRole('button',{name:'Batal'}).click();
  await m.page.locator('#feedbackForm').getByText('Tidak dihantar',{exact:false}).waitFor();
  await m.context.close();

  // 5. Signed in: no person check; reports and feedback go straight to the database.
  const u=await open(browser,{user:'c1000000-0000-0000-0000-000000000001'});
  await report(u.page,'Signed-in report');
  await until(u.page,async()=>u.calls.some(c=>c[0]==='ft_sync_record'),'direct sync');
  await u.page.keyboard.press('Escape');
  await u.page.locator('.nav[data-action="help"]').click();await u.page.locator('#helpFeedback').click();
  await u.page.locator('[name="message"]').fill('Signed-in note');await u.page.locator('#feedbackForm button').click();
  await u.page.locator('#toast').filter({hasText:'feedback was sent'}).waitFor();
  assert.equal(u.fn.length,0);assert.equal(u.loads(),0,'Turnstile never loads for signed-in people');
  await u.context.close();

  // 6. No site key configured (the switch-off setting): the old direct path, no check.
  const o=await open(browser,{siteKey:false});
  await report(o.page,'Before switch-on');
  await until(o.page,async()=>o.calls.some(c=>c[0]==='ft_sync_record'),'direct sync');
  assert.equal(o.fn.length,0);assert.equal(o.loads(),0);
  await o.context.close();
  // 7. One check covers about ten minutes: the server's pass is reused, saved
  //    reports go up in the background without a dialog, and Escape after
  //    "Checked" no longer cancels sending.
  const q=await open(browser);
  const PASS=String(Date.now()+600000)+'.'+'f'.repeat(64);
  q.setReply({status:200,json:{ok:true,pass:PASS}});
  await report(q.page,'First with check');
  await q.page.locator('dialog.human-check').getByText('✓ Checked — sending…').waitFor();
  await q.page.keyboard.press('Escape');
  await until(q.page,async()=>(await items(q.page)).some(i=>i.status==='synced'),'sent despite Escape after the check passed');
  assert.equal(q.fn[0].body.token,'token-1');
  await shut(q.page);
  const before=await q.page.evaluate(()=>window.tsRenders);
  await q.context.setOffline(true);
  await report(q.page,'Saved offline one');await shut(q.page);
  await report(q.page,'Saved offline two');await shut(q.page);
  await q.context.setOffline(false);await q.page.evaluate(()=>dispatchEvent(new Event('online')));
  await until(q.page,async()=>(await items(q.page)).filter(i=>i.status==='synced').length===3,'saved reports sent with the pass');
  assert.equal(await q.page.evaluate(()=>window.tsRenders),before,'no new check while the pass is valid');
  assert.deepEqual(q.fn.slice(1).map(f=>[f.body.pass,f.body.token]),[[PASS,undefined],[PASS,undefined]]);
  // An expired or refused pass: background uploads wait, a new report asks again.
  q.setReply({status:403,json:{error:'The person check did not pass. Please try again.',code:'captcha'}});
  await q.context.setOffline(true);await report(q.page,'Pass refused');await shut(q.page);
  await q.context.setOffline(false);await q.page.evaluate(()=>dispatchEvent(new Event('online')));
  await until(q.page,async()=>(await items(q.page)).some(i=>i.status==='attention'),'waits for a check');
  assert.match((await items(q.page)).find(i=>i.status==='attention').error,/needs a quick person check/);
  assert.equal(await q.page.evaluate(()=>window.tsRenders),before,'background upload did not open the check');
  q.setReply({status:200,json:{ok:true,pass:PASS}});
  const waiting=(await items(q.page)).find(i=>i.status==='attention').id;
  await q.page.evaluate(i=>window.fieldOffline.retry(i),waiting);
  await until(q.page,async()=>(await items(q.page)).every(i=>i.status==='synced'),'sent after Retry with a new check');
  assert.equal(await q.page.evaluate(()=>window.tsRenders),before+1,'Retry asked once');
  assert.deepEqual(q.errors,[]);await q.context.close();
  console.log('captcha tests passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

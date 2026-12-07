// Phone notifications: on by default for staff, the Settings switch, who sees it, opening a report from a
// notification, and sign-out stopping alerts. The browser's push service is
// faked (a headless browser cannot reach the real one).
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const admin='a1000000-0000-0000-0000-000000000001',mapper='a1000000-0000-0000-0000-000000000009';
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:user.slice(0,4)+'@example.test',app_metadata:{provider:'google'}}};}
const KEY='BDzH-0w1mbSulJfaUZRQOJvgt1bfFAjjZg4oygVTQxCPb6xhj3YRzaBPyvJ7OUTyi27uZh9DDBHGSlCuwSsLRTo';
const report={id:'e0000000-0000-0000-0000-000000000077',authority_id:null,tree_id:null,lat:3.1,lng:101.6,status:'New',created:'2026-12-06T00:00:00Z',data:{problem:'Fallen tree',description:'Blocking road',road:'Jalan Push',landmark:'Gate',district:'Petaling',state:'Selangor'}};
const FAKE_PUSH=()=>{let sub=null;
 PushManager.prototype.getSubscription=async function(){return sub;};
 PushManager.prototype.subscribe=async function(o){window.subscribedWith=o;sub={endpoint:'https://fcm.googleapis.com/fcm/send/fake-1',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'BPpppp',auth:'aaaa'}};},async unsubscribe(){sub=null;window.unsubscribed=true;return true;}};return sub;};
};
async function open(browser,{user,ios=false,path='',allowed=true}={}){
 const context=await knownUser(browser,{viewport:{width:1280,height:900},...(ios?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}:{}),permissions:allowed?['notifications']:[]});
 const calls=[],s=session(user);
 await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 // Headless Chromium reports an unasked permission as denied: fake a phone that has not asked yet.
 if(!allowed)await context.addInitScript(()=>{let p='default';Object.defineProperty(Notification,'permission',{get:()=>p});Notification.requestPermission=async()=>(p='granted');});
 if(ios)await context.addInitScript(()=>{delete window.PushManager;});else await context.addInitScript(FAKE_PUSH);
 await context.route(API+'/**',route=>{
  const req=route.request(),p=new URL(req.url()).pathname;let data=[];
  if(p==='/functions/v1/push-notify'){calls.push(['key']);return route.fulfill({json:{publicKey:KEY},headers:{'access-control-allow-origin':'*'}});}
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;else if(p==='/auth/v1/logout')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
  else if(p.endsWith('/ft_admins'))data=user===admin?[{user_id:admin}]:[];
  else if(p.endsWith('/ft_reports'))data=user===admin?[report]:[];
  else if(p.includes('/rpc/ft_push_')){calls.push([p.split('/').pop(),req.postDataJSON()]);data=null;}
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_+path);
 return {page,calls,errors,context};
}
const settings=async page=>{await page.locator('.nav[data-action="settings"]').click();await page.locator('#settingsForm').waitFor();};
(async()=>{
 // Full Chromium (new headless): the slim headless shell always reports notifications as blocked.
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chromium'}),args:['--no-sandbox']});
 try{
  // 1. On a phone that already allows notifications, an administrator gets them
  // without doing anything, and can turn them off and on in Settings.
  const a=await open(browser,{user:admin});
  await a.page.locator('#feedbackNavButton').waitFor({state:'attached'});
  for(let n=0;n<50&&!a.calls.some(c=>c[0]==='ft_push_subscribe');n++)await a.page.waitForTimeout(100);
  assert.equal(await a.page.locator('#pushAsk').isVisible(),false,'no question when the phone already allows them');
  await settings(a.page);
  await a.page.getByText('You will be alerted to new reports without a council and to new feedback.').waitFor();
  await a.page.locator('#pushStatus').filter({hasText:'Notifications are on for this device.'}).waitFor();
  assert.deepEqual(a.calls.find(c=>c[0]==='ft_push_subscribe')[1],{p_endpoint:'https://fcm.googleapis.com/fcm/send/fake-1',p_p256dh:'BPpppp',p_auth:'aaaa',p_lang:'en'});
  const opts=await a.page.evaluate(()=>({user:window.subscribedWith.userVisibleOnly,len:window.subscribedWith.applicationServerKey.length}));
  assert.deepEqual(opts,{user:true,len:65},'subscribed with the 65-byte app key');
  // Changing the app language changes the alerts' language too.
  await a.page.locator('#settingsForm input[name="lang"][value="ms"]').check({force:true});
  for(let n=0;n<50&&!a.calls.some(c=>c[0]==='ft_push_subscribe'&&c[1].p_lang==='ms');n++)await a.page.waitForTimeout(100);
  assert.equal(a.calls.filter(c=>c[0]==='ft_push_subscribe').pop()[1].p_lang,'ms','language sent to the server');
  await a.page.locator('#settingsForm input[name="lang"][value="en"]').check({force:true});
  await a.page.locator('#pushStatus').filter({hasText:'Notifications are on for this device.'}).waitFor();
  await a.page.getByRole('button',{name:'Turn off notifications'}).click();
  await a.page.locator('#pushStatus').filter({hasText:'Notifications are off for this device.'}).waitFor();
  assert.deepEqual(a.calls.find(c=>c[0]==='ft_push_unsubscribe')[1],{p_endpoint:'https://fcm.googleapis.com/fcm/send/fake-1'});
  // Turned off stays off on the next launch.
  const subs=a.calls.filter(c=>c[0]==='ft_push_subscribe').length;
  await a.page.reload();await a.page.locator('#feedbackNavButton').waitFor({state:'attached'});await a.page.waitForTimeout(800);
  assert.equal(a.calls.filter(c=>c[0]==='ft_push_subscribe').length,subs,'not subscribed again after turning off');
  await settings(a.page);await a.page.locator('#pushStatus').filter({hasText:'Notifications are off for this device.'}).waitFor();
  // A notification tapped while the app is open: the report opens.
  await a.page.getByRole('button',{name:'Close dialog'}).click();
  await a.page.evaluate(id=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'open',url:'./?report='+id}})),report.id);
  await a.page.locator('#modalTitle').filter({hasText:'Review public report'}).waitFor();
  await a.page.getByText('Blocking road').waitFor();
  await a.page.getByRole('button',{name:'Close dialog'}).click();
  // Signing out stops this device's alerts.
  await settings(a.page);await a.page.getByRole('button',{name:'Turn on notifications'}).click();
  await a.page.locator('#pushStatus').filter({hasText:'on for this device'}).waitFor();
  await a.page.getByRole('button',{name:'Close dialog'}).click();
  const before=a.calls.filter(c=>c[0]==='ft_push_unsubscribe').length;
  await a.page.evaluate(()=>{window.unsubscribed=false;});
  await a.page.locator('#login').click();await a.page.locator('#signOut').click();
  for(let i=0;i<50&&!(await a.page.evaluate(()=>window.unsubscribed&&true));i++)await a.page.waitForTimeout(100);
  assert.equal(a.calls.filter(c=>c[0]==='ft_push_unsubscribe').length,before+1,'sign-out removes the subscription');
  assert.deepEqual(a.errors,[]);await a.context.close();

  // 1b. Not yet allowed: a banner offers them; Not now hides it until the next launch.
  const q=await open(browser,{user:admin,allowed:false});
  await q.page.locator('#pushAsk').filter({hasText:'Get an alert on this phone when a report arrives.'}).waitFor();
  await q.page.getByRole('button',{name:'Not now'}).click();
  assert.equal(await q.page.locator('#pushAsk').isVisible(),false);
  await q.page.reload();await q.page.locator('#feedbackNavButton').waitFor({state:'attached'});await q.page.waitForTimeout(800);
  assert.equal(await q.page.locator('#pushAsk').isVisible(),false,'Not now lasts for this session');
  await q.page.evaluate(()=>sessionStorage.clear());await q.page.reload();
  await q.page.locator('#pushAsk').waitFor();
  await q.page.locator('#pushAskYes').click();
  for(let n=0;n<50&&!q.calls.some(c=>c[0]==='ft_push_subscribe');n++)await q.page.waitForTimeout(100);
  assert.ok(q.calls.some(c=>c[0]==='ft_push_subscribe'),'Turn on subscribes');
  assert.equal(await q.page.locator('#pushAsk').isVisible(),false);
  assert.deepEqual(q.errors,[]);await q.context.close();

  // 2. Opening the app from a notification link: the report, or the Feedback screen.
  const l=await open(browser,{user:admin,path:'?report='+report.id});
  await l.page.locator('#modalTitle').filter({hasText:'Review public report'}).waitFor();
  assert.equal(new URL(l.page.url()).search,'','link cleared after opening');
  await l.context.close();
  const f=await open(browser,{user:admin,path:'?feedback=1'});
  await f.page.locator('#modalTitle').filter({hasText:'Feedback'}).waitFor();
  await f.context.close();

  // 3. A tree mapper (not staff) has no Notifications setting.
  const m=await open(browser,{user:mapper});
  await m.page.locator('#list').waitFor();await m.page.waitForTimeout(500);
  await settings(m.page);
  assert.equal(await m.page.locator('#pushToggle').count(),0);
  assert.equal(await m.page.locator('#pushAsk').isVisible(),false,'no banner for mappers');
  assert.ok(!m.calls.some(c=>c[0]==='ft_push_subscribe'));
  await m.context.close();

  // 4. iPhone in Safari (no push): told to add FindMyTree to the Home Screen.
  const i=await open(browser,{user:admin,ios:true});
  await i.page.locator('#feedbackNavButton').waitFor({state:'attached'});
  await i.page.locator('#pushAsk').filter({hasText:'add FindMyTree to the Home Screen'}).waitFor();
  assert.equal(await i.page.locator('#pushAskYes').isVisible(),false);
  await settings(i.page);
  await i.page.locator('#pushStatus').filter({hasText:'Add to Home Screen'}).waitFor();
  assert.equal(await i.page.locator('#pushToggle').isVisible(),false);
  await i.context.close();
  // 5. The real service worker turns a push message into a notification.
  const w=await knownUser(browser,{permissions:['notifications']}),wp=await w.newPage();
  await wp.goto(URL_);await wp.evaluate(()=>navigator.serviceWorker.ready);
  const cdp=await w.newCDPSession(wp);
  const regs=new Promise(r=>cdp.on('ServiceWorker.workerRegistrationUpdated',e=>{const x=e.registrations.find(g=>g.scopeURL.includes('/static/'));if(x)r(x);}));
  await cdp.send('ServiceWorker.enable');const reg=await regs;
  await cdp.send('ServiceWorker.deliverPushMessage',{origin:new URL(URL_).origin,registrationId:reg.registrationId,data:JSON.stringify({title:'New report: Fallen tree',body:'Jalan Push, Petaling',url:'./?report=abc',tag:'report-abc'})});
  let shown=[];for(let n=0;n<30&&!shown.length;n++){await wp.waitForTimeout(100);shown=await wp.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).map(x=>({title:x.title,body:x.body,tag:x.tag,url:x.data?.url})));}
  assert.deepEqual(shown,[{title:'New report: Fallen tree',body:'Jalan Push, Petaling',tag:'report-abc',url:'./?report=abc'}]);
  await w.close();
  console.log('notification tests passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

// Uses a simulated Data API and real browser IndexedDB/service-worker storage.
const {chromium}=require('playwright');
const {knownUser}=require('./known-user.cjs');
const assert=require('node:assert/strict');
async function until(fn){const deadline=Date.now()+60000;while(Date.now()<deadline){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timed out waiting for sync state');}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await knownUser(browser,{viewport:{width:390,height:844}});
 const user='90000000-0000-0000-0000-000000000001',authority='90000000-0000-0000-0000-000000000002';
 const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');
 const authSession={access_token:token,refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'field@example.test',app_metadata:{provider:'google'}}};
 let offline=false,dropAck=true,rejectReport=false,attempts=0;const uploaded=new Map();
 await context.addInitScript(session=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(session));sessionStorage.setItem('seeded','yes');}},authSession);
 await context.route('https://lykqikjuzzlghjwdolpo.supabase.co/**',async route=>{
  if(offline)return route.abort('internetdisconnected');
  const req=route.request(),url=new URL(req.url());let data=[];
  if(url.pathname==='/auth/v1/user')data=authSession.user;
  else if(url.pathname==='/auth/v1/token')data=authSession;
  else if(url.pathname.endsWith('/ft_authorities'))data=[{id:authority,name:'Test council',state:'Selangor'}];
  else if(url.pathname.endsWith('/ft_memberships'))data=[{authority_id:authority}];
  else if(url.pathname.endsWith('/ft_admins'))data=[];
  else if(url.pathname.endsWith('/ft_trees')){
   data=[...uploaded.values()].filter(i=>i.p_kind==='trees').map(i=>({id:i.p_id,authority_id:authority,lat:+i.p_data.lat,lng:+i.p_data.lng,condition:i.p_data.condition,created:i.p_recorded_at,data:i.p_data}));
   if(url.searchParams.has('id')){data=data.find(t=>'eq.'+t.id===url.searchParams.get('id'));if(!data)return route.fulfill({status:406,json:{message:'Not found'}});}
  }else if(url.pathname.endsWith('/ft_sync_record')){
   const body=req.postDataJSON();attempts++;if(rejectReport&&body.p_kind==='reports')return route.fulfill({status:403,json:{code:'42501',message:'Authority access denied'}});if(!uploaded.has(body.p_id))uploaded.set(body.p_id,body);
   if(dropAck){dropAck=false;return route.abort('connectionfailed');}data=body.p_id;
  }
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TEST_URL||'http://localhost:3001/static/');
 await page.getByText('Ready for offline recording.',{exact:false}).waitFor({state:'attached'});
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 offline=true;await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Register a tree',exact:false}).click();
 await page.locator('#moreDetails summary').click();
 for(const [name,value]of Object.entries({lat:'3.14',lng:'101.69',road:'Offline road',landmark:'Entrance',town:'Test town',species:'Rain tree'}))await page.locator(`#entryForm [name="${name}"]`).fill(value);
 await page.locator('#reportState').selectOption('Selangor');await page.locator('#reportDistrict').selectOption('Petaling');
 await page.locator('[name="authority_id"]').selectOption(authority);
 const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=2;return c.toDataURL('image/jpeg').split(',')[1];});
 await page.locator('[name="image"]').setInputFiles({name:'tree.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
 await page.getByRole('button',{name:'Save tree on device'}).click();
 await page.getByRole('button',{name:'Add inspection'}).click();await page.locator('[name="notes"]').fill('Observed offline');await page.getByRole('button',{name:'Save inspection on device'}).click();await page.getByText('Observed offline',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Close dialog'}).click();await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('.record').filter({hasText:'Offline road'}).waitFor();
 const before=await page.evaluate(()=>window.fieldOffline.state());assert.equal(before.items.length,2);assert(before.items.find(i=>i.kind==='trees').data.photo.startsWith('data:image/jpeg;base64,'));assert.equal(uploaded.size,0);
 offline=false;await context.setOffline(false);
 await until(async()=>uploaded.size>=1);
 await until(async()=>!(await page.evaluate(()=>window.fieldOffline.state())).syncing);
 assert.equal(dropAck,false,'Lost acknowledgement was exercised');
 await page.evaluate(()=>window.fieldOffline.sync());
 await until(async()=>{const s=await page.evaluate(()=>window.fieldOffline.state());return s.items.length===2&&s.items.every(i=>i.status==='synced');});
 assert.equal(uploaded.size,2);assert(attempts>=3,'Expected retry of same ID');
 await page.reload();await page.locator('.record').filter({hasText:'Offline road'}).waitFor();
 offline=true;await context.setOffline(true);await page.getByRole('button',{name:'Report a concern',exact:false}).first().click();
 for(const [n,v]of Object.entries({lat:'3.15',lng:'101.7',road:'Report road',landmark:'Gate',description:'Broken branch'}))await page.locator(`[name="${n}"]`).fill(v);
 await page.locator('#reportState').selectOption('Johor');await page.locator('#reportDistrict').selectOption('Johor Bahru');await page.getByRole('button',{name:'Save report for submission'}).click();await page.getByText('It is not delivered until Sync status shows Synced.',{exact:false}).waitFor();await page.getByRole('button',{name:'Close dialog'}).click();
 rejectReport=true;offline=false;await context.setOffline(false);await page.evaluate(()=>window.fieldOffline.sync());await until(async()=>{const s=await page.evaluate(()=>window.fieldOffline.state());return s.items.some(i=>i.kind==='reports'&&i.status==='attention');});
 assert.equal(uploaded.size,2,'Rejected report must remain on device');rejectReport=false;await page.evaluate(()=>window.fieldOffline.sync());await until(async()=>(await page.evaluate(()=>window.fieldOffline.state())).items.every(i=>i.status==='synced'));assert.equal(uploaded.size,3);
 assert.deepEqual(errors,[]);console.log('PASS: offline reload, photo + tree + inspection durability, ordered sync, lost acknowledgement retry without duplicates, public reports, rejected upload retention and retry.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

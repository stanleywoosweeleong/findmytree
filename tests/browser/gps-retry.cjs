// Registering a tree when the phone has a weak GPS signal, or location is blocked, on a small screen with large text.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await knownUser(browser,{geolocation:{latitude:3.0738,longitude:101.5183,accuracy:8},viewport:{width:320,height:700},isMobile:true,hasTouch:true});
 const user='90000000-0000-0000-0000-000000000001',authority='90000000-0000-0000-0000-000000000002';
 const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');
 const authSession={access_token:token,refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'officer@example.test',app_metadata:{provider:'google'}}};
 await context.addInitScript(session=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(session)),authSession);
 await context.addInitScript(()=>{localStorage.setItem('findmytree-size','xl');
  // Scripted phone GPS: window.gpsPlan lists what each request does in turn.
  window.gpsPlan=[];window.gpsAsked=[];
  navigator.geolocation.getCurrentPosition=(ok,fail,opts)=>{window.gpsAsked.push(!!opts?.enableHighAccuracy);window.gpsAges=(window.gpsAges||[]).concat(opts?.maximumAge);const step=window.gpsPlan.shift()||'timeout';setTimeout(()=>step==='fix'?ok({coords:{latitude:3.1415,longitude:101.6869,accuracy:40}}):fail({code:step==='denied'?1:step==='off'?2:3}),50);};});
 await context.route('https://lykqikjuzzlghjwdolpo.supabase.co/**',route=>{const url=new URL(route.request().url());let data=[];if(url.pathname==='/auth/v1/user')data=authSession.user;else if(url.pathname==='/auth/v1/token')data=authSession;return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});});
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:{address:{road:'Persiaran Tuanku Ja\'afar',city:'Kuala Lumpur',state:'W.P. Kuala Lumpur'}}}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TEST_URL||'http://localhost:3001/static/');await page.waitForFunction(()=>typeof register==='function'&&window.cloudAuth?.status().signedIn);
 await page.evaluate(()=>register());await page.locator('#gps').waitFor();
 const status=page.locator('#gpsStatus');
 // The form asks for a location by itself when it opens; let that finish (no signal by default).
 await status.getByText('No GPS signal yet.',{exact:false}).waitFor();
 const clear=()=>page.evaluate(()=>{document.querySelector('#gpsStatus').textContent='';});
 // Both tries fail: a no-signal message that says what to do, not "permission denied".
 await page.evaluate(()=>{window.gpsPlan=['timeout','timeout'];window.gpsAsked=[];});await clear();await page.locator('#gps').click();
 await status.getByText('No GPS signal yet.',{exact:false}).waitFor();
 assert.match(await status.textContent(),/Or tap the map where the tree stands\./);
 assert.deepEqual(await page.evaluate(()=>window.gpsAsked),[true,false],'retried once at lower accuracy');
 // The precise try times out but the second one works: the pin is placed.
 await page.evaluate(()=>{window.gpsPlan=['timeout','fix'];});await clear();await page.locator('#gps').click();
 await status.getByText('Phone-reported accuracy: ±40 m',{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>document.querySelector('#entryForm').elements.lat.value.slice(0,6)),'3.1415');
 assert(await page.evaluate(()=>window.gpsAges.every(a=>a===0)),'never accepts a reading saved earlier');
 // No position at all (location switched off): retried, then says to check the setting.
 await page.evaluate(()=>{window.gpsPlan=['off','off'];window.gpsAsked=[];});await clear();await page.locator('#gps').click();
 await status.getByText('Your phone could not find its location.',{exact:false}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.gpsAsked),[true,false]);
 // Blocked: no second try, and the message says where to allow it.
 await page.evaluate(()=>{window.gpsPlan=['denied'];window.gpsAsked=[];});await clear();await page.locator('#gps').click();
 await status.getByText('Location is blocked for FindMyTree.',{exact:false}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.gpsAsked),[true]);
 // The button shows its whole label, with the message below it, on a 320 px screen with extra large text.
 const box=await page.evaluate(()=>{const b=document.querySelector('#gps'),h=document.querySelector('#gpsStatus'),br=b.getBoundingClientRect(),hr=h.getBoundingClientRect();return {fits:b.scrollWidth<=b.clientWidth+1&&br.right<=innerWidth,below:hr.top>=br.bottom-1,width:innerWidth};});
 assert.deepEqual(box,{fits:true,below:true,width:320});
 // Malay: the new messages are translated.
 await page.evaluate(()=>window.I18N.set('ms'));
 await status.getByText('Lokasi disekat untuk FindMyTree.',{exact:false}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS: weak GPS retried at lower accuracy, clear blocked and no-signal messages, full Use my location button on a small screen.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});

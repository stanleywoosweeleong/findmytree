const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({geolocation:{latitude:3.0738,longitude:101.5183,accuracy:12},permissions:['geolocation'],viewport:{width:390,height:844}});
 let lookups=0,submission;
 await context.route('https://lykqikjuzzlghjwdolpo.supabase.co/**',r=>{if(r.request().url().includes('ft_sync_record')){submission=r.request().postDataJSON();return r.fulfill({json:submission.p_id});}return r.fulfill({json:[]});});
 await context.route('https://nominatim.openstreetmap.org/**',r=>{const url=new URL(r.request().url());assert.equal(url.searchParams.get('lon'),'101.5183');assert.equal(url.searchParams.get('zoom'),'18');lookups++;return r.fulfill({json:{address:{state:'Selangor',district:'Petaling',road:'Test road'}}});});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.TEST_URL||'http://localhost:3001/static/');await page.getByText('Ready for offline recording.',{exact:false}).waitFor({state:'attached'});assert.equal(lookups,0);
 await page.locator('#explorerLocate').click();await page.locator('#explorerLocationStatus').filter({hasText:'Suggested district: Petaling, Selangor'}).waitFor();assert.equal(lookups,1);
 await page.getByRole('button',{name:'Report a concern',exact:false}).first().click();await page.locator('#reportDistrict').selectOption('Petaling');await page.waitForFunction(()=>document.querySelector('#reportState').value==='Selangor');
 assert.equal(await page.locator('[name="authority_id"]').count(),0,'Public reporting must not require a council');
 assert.equal(await page.locator('[name="lat"]').inputValue(),'3.073800');
 await page.locator('#reportState').selectOption('Johor');await page.locator('#reportDistrict').selectOption('Johor Bahru');await page.locator('[name="landmark"]').fill('Gate');await page.locator('[name="description"]').fill('A damaged branch');await page.getByRole('button',{name:'Save report for submission'}).click();
 for(let i=0;i<100&&!submission;i++)await page.waitForTimeout(100);assert(submission);assert.equal(submission.p_data.district,'Johor Bahru');assert(!submission.p_data.authority_id);
 await page.getByRole('button',{name:'Close dialog'}).click();await page.getByRole('button',{name:'Report a concern',exact:false}).first().click();await page.locator('#reportState').selectOption('');assert.equal(await page.locator('#reportDistrict').inputValue(),'');
 assert.deepEqual(errors,[]);
 const denied=await browser.newContext();await denied.addInitScript(()=>{navigator.geolocation.getCurrentPosition=(ok,fail)=>fail({code:1});});await denied.route('https://lykqikjuzzlghjwdolpo.supabase.co/**',r=>r.fulfill({json:[]}));const deniedPage=await denied.newPage();await deniedPage.goto(process.env.TEST_URL||'http://localhost:3001/static/');await deniedPage.locator('#explorerLocate').click();await deniedPage.getByText('Location is blocked for FindMyTree.',{exact:false}).waitFor();
 console.log('PASS: user-initiated GPS, accuracy/district suggestion, cross-district anonymous report without council, unknown district and permission denial.');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

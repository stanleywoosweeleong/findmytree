// Officers attending a tree: GPS + photo + condition should be enough to register it.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await knownUser(browser,{geolocation:{latitude:3.0738,longitude:101.5183,accuracy:8},permissions:['geolocation'],viewport:{width:390,height:844}});
 const user='90000000-0000-0000-0000-000000000001',authority='90000000-0000-0000-0000-000000000002';
 const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');
 const authSession={access_token:token,refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'officer@example.test',app_metadata:{provider:'google'}}};
 await context.addInitScript(session=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(session)),authSession);
 const existingTree={id:'TREE-1',authority_id:authority,lat:3.0801,lng:101.5201,condition:'Healthy',created:'2026-12-01T00:00:00Z',data:{road:'Tree road',landmark:'Gate',town:'Tree town',district:'Petaling',state:'Selangor'}};
 const report={id:'90000000-0000-0000-0000-000000000009',authority_id:null,tree_id:null,lat:3.0702,lng:101.5101,status:'New',created:'2026-12-04T00:00:00Z',data:{road:'Jalan Report',landmark:'Bus stop',problem:'Leaning tree',description:'Leaning over the path',state:'Selangor',district:'Petaling'}};
 const submissions=[];let lookupDown=false;
 await context.route('https://lykqikjuzzlghjwdolpo.supabase.co/**',route=>{
  const url=new URL(route.request().url());let data=[];
  if(url.pathname==='/auth/v1/user')data=authSession.user;else if(url.pathname==='/auth/v1/token')data=authSession;
  else if(url.pathname.endsWith('/ft_authorities'))data=[{id:authority,name:'Test council',state:'Selangor'}];
  else if(url.pathname.endsWith('/ft_memberships'))data=[{authority_id:authority}];
  else if(url.pathname.endsWith('/ft_trees'))data=[existingTree];
  else if(url.pathname.endsWith('/ft_reports'))data=[report];
  else if(url.pathname.endsWith('/ft_sync_record')){const body=route.request().postDataJSON();submissions.push(body);data=body.p_id;}
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 await context.route('https://nominatim.openstreetmap.org/**',route=>lookupDown?route.abort('internetdisconnected'):route.fulfill({json:{address:{road:'Persiaran Sultan',quarter:'Section 14',city:'Shah Alam',district:'Petaling',state:'Selangor'}}}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TEST_URL||'http://localhost:3001/static/');
 await page.getByText('Ready for offline recording.',{exact:false}).waitFor({state:'attached'});
 const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=2;return c.toDataURL('image/jpeg').split(',')[1];});
 const photo={name:'tree.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')};

 // 1. Quick path: open, (GPS starts by itself), pick condition, take photo, save.
 await page.getByRole('button',{name:'Register a tree',exact:false}).click();
 await page.locator('#placeSummary').filter({hasText:'Persiaran Sultan · Section 14 · Petaling, Selangor'}).waitFor();
 assert.equal(await page.locator('#moreDetails').evaluate(d=>d.open),false,'address details stay folded away');
 assert.equal(await page.locator('[name="authority_id"]').inputValue(),authority,'only council is chosen automatically');
 await page.locator('.choice span',{hasText:'Needs attention'}).click();
 await page.locator('[name="image"]').setInputFiles(photo);
 await page.getByRole('button',{name:'Save tree on device'}).click();
 for(let i=0;i<100&&!submissions.length;i++)await page.waitForTimeout(100);
 const tree=submissions[0];assert(tree,'tree uploaded');
 assert.equal(tree.p_kind,'trees');
 const d=tree.p_data;
 assert.equal(d.road,'Persiaran Sultan');assert.equal(d.town,'Section 14');assert.equal(d.district,'Petaling');assert.equal(d.state,'Selangor');
 assert.equal(d.landmark,'Not recorded');assert.equal(d.condition,'Needs attention');assert.equal(d.authority_id,authority);assert.equal(d.locationSource,'phone GPS');
 await page.getByRole('button',{name:'Close dialog'}).click();

 // 2. From a public report: location, address and council-free district are copied; condition defaults to Needs attention.
 await page.locator('.nav[data-action="manage"]').click();await page.locator('[data-goto="reports"]').click();
 await page.locator('.record').filter({hasText:'Leaning tree'}).click();
 await page.getByRole('button',{name:'Register this tree'}).click();
 assert.equal(await page.locator('#entryForm [name="road"]').inputValue(),'Jalan Report');
 assert.equal(await page.locator('#entryForm [name="landmark"]').inputValue(),'Bus stop');
 assert.equal(await page.locator('#reportDistrict').inputValue(),'Petaling');
 assert.equal(+(await page.locator('#entryForm [name="lat"]').inputValue()),3.0702);
 assert.equal(await page.locator('[name="condition"]:checked').inputValue(),'Needs attention');
 assert.equal(await page.locator('[name="locationSource"]').inputValue(),'public report');
 await page.getByRole('button',{name:'Close dialog'}).click();

 // 3. No street lookup (offline / service down): the nearest registered tree supplies the address.
 lookupDown=true;await context.setGeolocation({latitude:3.0802,longitude:101.5202,accuracy:6});
 await page.locator('.nav[data-view="trees"]').click();
 await page.getByRole('button',{name:'Register a tree',exact:false}).click();
 await page.locator('#placeSummary').filter({hasText:'Tree road · Tree town · Petaling, Selangor'}).waitFor();

 // 4. Nothing known at all: saving opens the details and asks only for the district.
 await page.getByRole('button',{name:'Close dialog'}).click();
 await context.setGeolocation({latitude:5.4,longitude:100.3,accuracy:6});
 await page.getByRole('button',{name:'Register a tree',exact:false}).click();
 await page.locator('#gpsStatus').filter({hasText:'accuracy'}).waitFor();
 await page.getByRole('button',{name:'Save tree on device'}).click();
 assert.equal(await page.locator('#moreDetails').evaluate(d=>d.open),true,'missing district opens the details');
 assert.equal(await page.locator('#reportDistrict').evaluate(s=>s.validity.valueMissing),true);
 assert.equal(submissions.length,1,'nothing saved without a district');
 assert.equal(await page.locator('[name="authority_id"]').inputValue(),'','far from the council\'s trees: community record, not the officer\'s council');
 assert.equal(await page.locator('#accuracyWarn').isVisible(),false,'good GPS: no accuracy warning');

 // 5. Poor accuracy (laptop / weak GPS) shows a warning.
 await page.getByRole('button',{name:'Close dialog'}).click();
 await context.setGeolocation({latitude:5.4,longitude:100.3,accuracy:149});
 await page.getByRole('button',{name:'Register a tree',exact:false}).click();
 await page.locator('#accuracyWarn').filter({hasText:'±149 m'}).waitFor();

 // 6. Tree list: readable title, short ID, condition with date.
 await page.getByRole('button',{name:'Close dialog'}).click();
 const card=page.locator('.record').first();
 assert.match(await card.innerText(),/Tree on Tree road/);
 assert.match(await card.innerText(),/#TREE1/);
 assert.match(await card.innerText(),/checked (1 Dec|Dec 1),? 2026/);

 assert.deepEqual(errors,[]);
 console.log('PASS: quick registration from GPS, register from report, nearby-tree fallback and missing-district prompt, council only near its trees, accuracy warning, readable tree list.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});

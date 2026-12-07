// Community mapping: anyone with Google maps trees; councils are optional.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const authority='90000000-0000-0000-0000-000000000002';
const communityTree={id:'c0000000-0000-0000-0000-000000000001',authority_id:null,lat:3.0801,lng:101.5201,condition:'Monitor',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Community road',landmark:'Gate',town:'Town',district:'Petaling',state:'Selangor'}};
const otherStateTree={id:'c0000000-0000-0000-0000-000000000003',authority_id:null,lat:3.2479,lng:102.4189,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Pahang road',landmark:'Gate',town:'Triang',district:'Bera',state:'Pahang'}};
const councilTree={id:'c0000000-0000-0000-0000-000000000002',authority_id:authority,lat:3.1000,lng:101.6000,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Council road',landmark:'Gate',town:'Town',district:'Petaling',state:'Selangor'}};
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:user.slice(0,4)+'@example.test',app_metadata:{provider:'google'}}};}
async function open(browser,{user,member=false,admin=false,geo}={}){
 const context=await knownUser(browser,{viewport:{width:390,height:844},...(geo?{geolocation:geo,permissions:['geolocation']}:{})});
 const calls=[],s=user&&session(user);
 if(s)await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:{address:{road:'Persiaran Sultan',city:'Shah Alam',district:'Petaling',state:'Selangor'}}}));
 await context.route(API+'/**',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let data=[];
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
  else if(p.endsWith('/ft_authorities'))data=[{id:authority,name:'Test council',state:'Selangor'}];
  else if(p.endsWith('/ft_memberships'))data=member?[{authority_id:authority}]:[];
  else if(p.endsWith('/ft_admins'))data=admin?[{user_id:user}]:[];
  else if(p.endsWith('/ft_trees')){data=[communityTree,councilTree,otherStateTree];if(url.searchParams.has('id'))data=data.find(t=>'eq.'+t.id===url.searchParams.get('id'));}
  else if(p.endsWith('/rpc/ft_tree_reports'))data=[{id:'r1',created:'2026-12-03T00:00:00Z',status:'New',problem:'Leaning tree',council:null}];
  else if(p.endsWith('/ft_feedback')){calls.push(['ft_feedback',req.postDataJSON()]);data=null;}
  else if(p.endsWith('/rpc/ft_set_tree_hidden')){const b=req.postDataJSON();calls.push(['ft_set_tree_hidden',b]);communityTree.hidden=b.p_hidden;data=b.p_tree_id;}
  else if(p.includes('/rpc/')){calls.push([p.split('/').pop(),req.postDataJSON()]);data=req.postDataJSON().p_id||null;}
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_);await page.locator('#list .record').first().waitFor();
 return {page,calls,errors,context};
}
const openTree=async(page,road)=>{await page.locator('.record').filter({hasText:road}).click();await page.locator('#modalTitle').waitFor();};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  // Contributor: any Google account maps a community tree and adds observations.
  const c=await open(browser,{user:'c1000000-0000-0000-0000-000000000001',geo:{latitude:3.0738,longitude:101.5183,accuracy:8}});
  assert.equal(await c.page.locator('#accountStatus').textContent(),'Tree mapper');
  assert.equal(await c.page.locator('.nav[data-view="reports"]').isVisible(),false,'report inbox hidden from non-staff');
  assert.equal(await c.page.locator('.record').filter({hasText:'Community road'}).locator('.owner').textContent(),'Community recorded');
  await c.page.getByRole('button',{name:'Register a tree',exact:false}).click();
  assert.equal(await c.page.locator('[name="authority_id"]').count(),0,'contributors are not asked for a council');
  await c.page.getByText('Saved as a community record',{exact:false}).waitFor();
  await c.page.locator('#placeSummary').filter({hasText:'Persiaran Sultan'}).waitFor();
  await c.page.getByRole('button',{name:'Save tree on device'}).click();
  for(let i=0;i<100&&!c.calls.length;i++)await c.page.waitForTimeout(100);
  assert.equal(c.calls[0][0],'ft_sync_record');assert.equal(c.calls[0][1].p_kind,'trees');assert(!c.calls[0][1].p_data.authority_id,'community tree has no council');
  await c.page.getByRole('button',{name:'Close dialog'}).click();
  await openTree(c.page,'Community road');
  await c.page.locator('#modalBody .badge.community').filter({hasText:'Community recorded'}).waitFor();
  await c.page.locator('#modalBody').getByText('Handled by FindMyTree administrators',{exact:true}).waitFor();
  assert.equal(await c.page.locator('#claimForm').count(),0,'contributors cannot take over trees');
  assert.equal(await c.page.locator('#hideTree').count(),0,'contributors cannot hide trees');
  await c.page.getByRole('button',{name:'Add observation'}).click();
  await c.page.locator('#modalTitle').filter({hasText:'Add an observation'}).waitFor();
  await c.page.getByRole('button',{name:'Close dialog'}).click();
  await openTree(c.page,'Council road');
  assert.equal(await c.page.locator('#inspect').count(),0,'contributors cannot inspect council trees');
  await c.page.locator('#modalBody .badge.council').filter({hasText:'Council: Test council'}).waitFor();
  await c.page.getByRole('button',{name:'Close dialog'}).click();
  await c.page.locator('#login').click();
  await c.page.getByText('Work for a council? Request council access').waitFor();
  await c.page.locator('#accountFeedback').click();
  assert.equal(await c.page.locator('#feedbackForm [name="contact"]').count(),0,'signed-in senders are not asked for contact details');
  await c.page.getByText('the FindMyTree team knows who sent this',{exact:false}).waitFor();
  await c.page.locator('[name="message"]').fill('The map was easy to use');
  await c.page.locator('#feedbackForm button').click();
  await c.page.locator('#toast').filter({hasText:'feedback was sent'}).waitFor();
  assert.deepEqual(c.calls.find(x=>x[0]==='ft_feedback')[1],{message:'The map was easy to use',contact:'',page:'trees'});
  // About & privacy and feedback live in Help.
  await c.page.locator('.nav[data-action="help"]').click();
  await c.page.locator('#modalBody summary').filter({hasText:'About & privacy'}).click();
  await c.page.locator('#modalBody').getByText('What stays private').waitFor();
  assert.equal(await c.page.locator('#helpFeedback').isVisible(),true);
  await c.page.locator('#close').click();
  assert.equal(await c.page.locator('.nav[data-action="manage"]').isVisible(),false,'no Manage tab for contributors');
  assert.deepEqual(c.errors,[]);await c.context.close();

  // Council staff take over a community tree.
  const s=await open(browser,{user:'c1000000-0000-0000-0000-000000000002',member:true});
  assert.equal(await s.page.locator('.nav[data-action="manage"]').isVisible(),true,'council staff get the Manage tab on phones');
  await s.page.locator('.nav[data-action="manage"]').click();assert.equal(await s.page.locator('[data-goto="reports"]').isVisible(),true,'Manage lists the report inbox');await s.page.locator('#close').click();
  await openTree(s.page,'Pahang road');
  assert.equal(await s.page.locator('#claimForm').count(),0,'a Selangor council cannot take over a Pahang tree');
  await s.page.getByRole('button',{name:'Close dialog'}).click();
  await openTree(s.page,'Community road');
  await s.page.getByRole('button',{name:'Take over for Test council'}).click();
  for(let i=0;i<50&&!s.calls.some(x=>x[0]==='ft_claim_tree');i++)await s.page.waitForTimeout(100);
  assert.deepEqual(s.calls.find(x=>x[0]==='ft_claim_tree')[1],{p_tree_id:communityTree.id,p_authority_id:authority});
  assert.deepEqual(s.errors,[]);await s.context.close();

  // Administrators hide a wrong record.
  const a=await open(browser,{user:'c1000000-0000-0000-0000-000000000003',admin:true});
  await openTree(a.page,'Community road');
  a.page.once('dialog',d=>d.accept());
  await a.page.getByRole('button',{name:'Hide this record'}).click();
  for(let i=0;i<50&&!a.calls.some(x=>x[0]==='ft_set_tree_hidden');i++)await a.page.waitForTimeout(100);
  assert.deepEqual(a.calls.find(x=>x[0]==='ft_set_tree_hidden')[1],{p_tree_id:communityTree.id,p_hidden:true});
  // The dashboard counts only trees the public can see; un-hiding counts it again.
  await a.page.locator('#totalNote').filter({hasText:'+1 hidden'}).waitFor();
  assert.equal(await a.page.locator('#total').innerText(),'2');
  await a.page.getByRole('button',{name:'Show this record again'}).click();
  await a.page.locator('#totalNote').filter({hasText:'Building the inventory'}).waitFor({state:'attached'});
  assert.equal(await a.page.locator('#total').innerText(),'3');
  assert.deepEqual(a.errors,[]);await a.context.close();

  // Reporters are told plainly who handles their report.
  const message=async geo=>{const r=await open(browser,{geo});await r.page.getByRole('button',{name:'Report a concern',exact:false}).first().click();await r.page.locator('#gps').click();await r.page.locator('#gpsStatus').filter({hasText:'accuracy'}).waitFor();await r.page.locator('#entryForm [name="landmark"]').fill('Gate');await r.page.locator('[name="description"]').fill('Branch hanging');await r.page.getByRole('button',{name:'Save report for submission'}).click();const text=await r.page.locator('.route-note').textContent();assert.deepEqual(r.errors,[]);await r.context.close();return text;};
  assert.equal(await message({latitude:5.4,longitude:100.3,accuracy:8}),'Report recorded, but no council is assigned to this area yet. This report will be handled by a FindMyTree administrator.');
  assert.equal(await message({latitude:3.1001,longitude:101.6001,accuracy:8}),'Report recorded. A FindMyTree administrator will pass it to the responsible council.');
  console.log('PASS: community mapping and observations, council take-over, admin hiding, reporter routing messages.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

// Editing tree records: administrators edit any tree and choose its council;
// council staff edit their council's trees and community trees in their state.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const selangor='90000000-0000-0000-0000-000000000002',pahangA='90000000-0000-0000-0000-000000000003',pahangB='90000000-0000-0000-0000-000000000004';
const councils=[{id:selangor,name:'Selangor council',state:'Selangor'},{id:pahangA,name:'Bera council',state:'Pahang'},{id:pahangB,name:'Temerloh council',state:'Pahang'}];
const fresh=()=>[
 {id:'d0000000-0000-0000-0000-000000000001',authority_id:null,lat:3.2479,lng:102.4189,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Not recorded',landmark:'Not recorded',town:'Taman Sri Triang',district:'Bera',state:'Pahang'}},
 {id:'d0000000-0000-0000-0000-000000000002',authority_id:null,lat:3.0801,lng:101.5201,condition:'Monitor',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Community road',landmark:'Gate',town:'Shah Alam',district:'Petaling',state:'Selangor'}},
 {id:'d0000000-0000-0000-0000-000000000003',authority_id:selangor,lat:3.1000,lng:101.6000,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Council road',landmark:'Gate',town:'Shah Alam',district:'Petaling',state:'Selangor'}},
];
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:user.slice(0,4)+'@example.test',app_metadata:{provider:'google'},user_metadata:{full_name:'Test user'},aud:'authenticated',role:'authenticated'}};}
async function open(browser,{user,member=false,admin=false}){
 const context=await knownUser(browser,{viewport:{width:390,height:844}});
 const calls=[],s=session(user),trees=fresh();
 await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:{}}));
 await context.route(API+'/**',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let data=[],status=200;
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
  else if(p.endsWith('/ft_authorities'))data=councils;
  else if(p.endsWith('/ft_memberships'))data=member?[{authority_id:selangor}]:[];
  else if(p.endsWith('/ft_admins'))data=admin?[{user_id:user}]:[];
  else if(p.endsWith('/ft_trees')){data=trees;if(url.searchParams.has('id'))data=data.find(t=>'eq.'+t.id===url.searchParams.get('id'));}
  else if(p.endsWith('/rpc/ft_edit_tree')){const b=req.postDataJSON();calls.push(b);
   if(b.p_details.road==='FAIL'){status=400;data={message:'Only administrators can move a tree to another council'};}
   else{const t=trees.find(x=>x.id===b.p_tree_id);for(const [k,v] of Object.entries(b.p_details))t.data[k]=v||(k==='road'||k==='landmark'?'Not recorded':'');if(b.p_authority_id)t.authority_id=b.p_authority_id;data=b.p_tree_id;}}
  else if(p.includes('/rpc/'))data=p.endsWith('ft_tree_reports')||p.endsWith('ft_tree_inspections')?[]:null;
  return route.fulfill({status,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_);await page.locator('#list .record').first().waitFor();
 return {page,calls,errors,context};
}
const openTree=async(page,text)=>{await page.locator('#list .record').filter({hasText:text}).first().click();await page.locator('#modalTitle').waitFor();await page.locator('#treeReport').waitFor();};
const close=async page=>{await page.getByRole('button',{name:'Close dialog'}).click();await page.locator('#modal').waitFor({state:'hidden'});};
const options=sel=>sel.evaluate(s=>[...s.options].map(o=>o.textContent));
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  // A member of the public cannot edit records.
  const pub=await open(browser,{user:'d1000000-0000-0000-0000-000000000001'});
  for(const t of ['Taman Sri Triang','Community road','Council road']){await openTree(pub.page,t);assert.equal(await pub.page.locator('#editTree').count(),0,'public cannot edit '+t);await close(pub.page);}
  await pub.context.close();

  // Council staff (Selangor): their council's tree and Selangor community trees, not Pahang ones.
  const staff=await open(browser,{user:'d1000000-0000-0000-0000-000000000002',member:true});
  await openTree(staff.page,'Taman Sri Triang');assert.equal(await staff.page.locator('#editTree').count(),0,'staff cannot edit another state');await close(staff.page);
  await openTree(staff.page,'Council road');
  await staff.page.locator('#editTree').click();
  await staff.page.locator('#editTreeForm').waitFor();
  assert.equal(await staff.page.locator('#editTreeForm [name="authority_id"]').count(),0,'staff cannot move their tree to another council');
  assert.equal(await staff.page.locator('#editTreeForm [name="district"]').inputValue(),'Petaling');
  await staff.page.locator('#editTreeForm [name="landmark"]').fill('Beside the bus stop');
  await staff.page.getByRole('button',{name:'Save changes'}).click();
  await staff.page.locator('#modalBody .detail-grid').filter({hasText:'Beside the bus stop'}).waitFor();
  assert.equal(staff.calls.length,1);assert.equal(staff.calls[0].p_authority_id,null);
  assert.deepEqual(staff.calls[0].p_details,{road:'Council road',landmark:'Beside the bus stop',town:'Shah Alam',district:'Petaling',state:'Selangor',species:'',planted:''});
  await close(staff.page);
  // A Selangor community tree: staff may take it over for their own council only.
  await openTree(staff.page,'Community road');
  await staff.page.locator('#editTree').click();
  assert.deepEqual(await options(staff.page.locator('#editTreeForm [name="authority_id"]')),['No council yet','Selangor council']);
  await close(staff.page);
  assert.deepEqual(staff.errors,[]);await staff.context.close();

  // Administrator: fills in a tree reported by the public and gives it to the council in its state.
  const admin=await open(browser,{user:'d1000000-0000-0000-0000-000000000003',admin:true});
  await openTree(admin.page,'Taman Sri Triang');
  assert.equal(await admin.page.locator('#claimForm').count(),0,'administrators use the edit form');
  await admin.page.locator('#editTree').click();
  const f=admin.page.locator('#editTreeForm');await f.waitFor();
  assert.equal(await f.locator('[name="road"]').inputValue(),'','"Not recorded" shows as empty');
  assert.equal(await f.locator('[name="state"]').inputValue(),'Pahang');assert.equal(await f.locator('[name="district"]').inputValue(),'Bera');
  const sel=f.locator('[name="authority_id"]');
  assert.deepEqual(await options(sel),['No council yet','Bera council','Temerloh council'],'councils of the tree\'s state');
  await f.locator('[name="state"]').selectOption('Selangor');
  assert.deepEqual(await options(sel),['No council yet','Selangor council'],'list follows the chosen state');
  await f.locator('[name="state"]').selectOption('Pahang');await f.locator('[name="district"]').selectOption('Bera');
  // A refusal from the server is shown in the form, which stays open.
  await f.locator('[name="road"]').fill('FAIL');
  await admin.page.getByRole('button',{name:'Save changes'}).click();
  await f.locator('.error').filter({hasText:'Only administrators can move'}).waitFor();
  assert.equal(await admin.page.getByRole('button',{name:'Save changes'}).isEnabled(),true);
  await f.locator('[name="road"]').fill('Jalan Besar');await f.locator('[name="landmark"]').fill('Opposite the mosque');
  await sel.selectOption({label:'Bera council'});
  await admin.page.getByRole('button',{name:'Save changes'}).click();
  await admin.page.locator('#modalBody .badge.council').filter({hasText:'Council: Bera council'}).waitFor();
  const last=admin.calls.at(-1);assert.equal(last.p_authority_id,pahangA);assert.equal(last.p_details.road,'Jalan Besar');assert.equal(last.p_details.state,'Pahang');
  await admin.page.locator('#modalBody .detail-grid').filter({hasText:'Opposite the mosque'}).waitFor();
  // Saving again without changing the council does not send one.
  await admin.page.locator('#editTree').click();
  assert.equal(await admin.page.locator('#editTreeForm [name="authority_id"]').inputValue(),pahangA);
  assert.deepEqual(await options(admin.page.locator('#editTreeForm [name="authority_id"]')),['Bera council','Temerloh council'],'a council tree cannot go back to none');
  await admin.page.getByRole('button',{name:'Save changes'}).click();
  await admin.page.locator('#editTree').waitFor();
  assert.equal(admin.calls.at(-1).p_authority_id,null);
  // Cancel returns to the tree.
  await admin.page.locator('#editTree').click();await admin.page.locator('#cancelEdit').click();await admin.page.locator('#editTree').waitFor();
  assert.deepEqual(admin.errors,[]);await admin.context.close();
  console.log('edit tree test passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

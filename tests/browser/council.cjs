// An administrator can add a missing council from the report review and assign it at once.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const admin='a1000000-0000-0000-0000-000000000001';
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'admin@example.test',app_metadata:{provider:'google'}}};}
const report={id:'e0000000-0000-0000-0000-000000000001',authority_id:null,tree_id:null,lat:3.1,lng:101.6,status:'New',created:'2026-12-06T00:00:00Z',data:{problem:'Leaning tree',description:'Leaning tree to be trim',road:'Jalan Hijau Pelangi',landmark:'Near unit 11',district:'Petaling',state:'Selangor'}};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900}}),s=session(admin),calls=[];
  const authorities=[{id:'97b22847-bc21-4d8b-b812-e67fb1dc50af',name:'Shah Alam',state:'Selangor'}];
  await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
  await context.route(API+'/**',route=>{
   const req=route.request(),p=new URL(req.url()).pathname;let data=[];
   if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
   else if(p.endsWith('/ft_authorities')){if(req.method()==='POST'){const b=req.postDataJSON();calls.push(['add',b]);authorities.push({id:'97b22847-0000-0000-0000-00000000c0de',...b});data=null;}else data=authorities;}
   else if(p.endsWith('/ft_admins'))data=[{user_id:admin}];
   else if(p.endsWith('/ft_reports'))data=[report];
   else if(p.endsWith('/rpc/ft_assign_report')){calls.push(['assign',req.postDataJSON()]);report.authority_id=req.postDataJSON().p_authority_id;data=null;}
   return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(URL_);
  await page.locator('.nav[data-view="reports"]').click();
  await page.locator('.record').filter({hasText:'Leaning tree'}).click();
  await page.getByText('Council not in the list? Add a new council').click();
  assert.equal(await page.locator('#newCouncilForm [name="state"]').inputValue(),'Selangor','state taken from the report');
  await page.locator('#newCouncilForm [name="name"]').fill('Majlis Bandaraya Petaling Jaya');
  await page.getByRole('button',{name:'Add council and choose it'}).click();
  await page.locator('#toast').filter({hasText:'Majlis Bandaraya Petaling Jaya added and chosen'}).waitFor();
  assert.deepEqual(calls[0],['add',{name:'Majlis Bandaraya Petaling Jaya',state:'Selangor'}]);
  assert.equal(await page.locator('#assignReportForm select').inputValue(),'97b22847-0000-0000-0000-00000000c0de');
  await page.getByRole('button',{name:'Assign responsible council'}).click();
  await page.getByText('Assigned to Majlis Bandaraya Petaling Jaya').waitFor();
  assert.deepEqual(calls[1],['assign',{p_report_id:report.id,p_authority_id:'97b22847-0000-0000-0000-00000000c0de'}]);
  assert.deepEqual(errors,[]);
  console.log('council tests passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

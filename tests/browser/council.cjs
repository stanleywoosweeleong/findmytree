// An administrator can add a missing council from the report review and assign it at once.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const admin='a1000000-0000-0000-0000-000000000001';
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'admin@example.test',app_metadata:{provider:'google'}}};}
const report={id:'e0000000-0000-0000-0000-000000000001',authority_id:null,tree_id:null,lat:3.1,lng:101.6,status:'New',created:'2026-12-06T00:00:00Z',data:{problem:'Leaning tree',description:'Leaning tree to be trim',road:'Jalan Hijau Pelangi',landmark:'Near unit 11',district:'Petaling',state:'Selangor'}};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await knownUser(browser,{viewport:{width:1280,height:900}}),s=session(admin),calls=[];
  const inbox=[
   {id:'f1',created:'2026-12-06T08:00:00+00:00',message:'The map is great',contact:'',page:'trees',sender_id:'b1000000-0000-0000-0000-000000000001',sender_name:'Aminah Tan',sender_email:'aminah@example.test'},
   {id:'f2',created:'2026-12-06T07:00:00+00:00',message:'Cannot find my tree',contact:'012-345 6789',page:'mine',sender_id:null,sender_name:null,sender_email:null},
   {id:'f3',created:'2026-12-06T06:00:00+00:00',message:'Nice',contact:'',page:'trees',sender_id:null,sender_name:null,sender_email:null}];
  const authorities=[{id:'97b22847-bc21-4d8b-b812-e67fb1dc50af',name:'Shah Alam',state:'Selangor'}];
  await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
  await context.route(API+'/**',route=>{
   const req=route.request(),p=new URL(req.url()).pathname;let data=[];
   if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
   else if(p.endsWith('/ft_authorities')){if(req.method()==='POST'){const b=req.postDataJSON();calls.push(['add',b]);authorities.push({id:'97b22847-0000-0000-0000-00000000c0de',...b});data=null;}else data=authorities;}
   else if(p.endsWith('/ft_admins'))data=[{user_id:admin}];
   else if(p.endsWith('/ft_reports'))data=[report];
   else if(p.endsWith('/rpc/ft_feedback_inbox'))data=inbox;
   else if(p.endsWith('/ft_feedback')&&req.method()==='DELETE'){const id=new URL(req.url()).searchParams.get('id').replace('eq.','');calls.push(['delete',id]);const i=inbox.findIndex(f=>f.id===id);data=i<0?[]:[{id}];if(i>=0)inbox.splice(i,1);}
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
  // Already assigned: the list shows that council, and the button offers a change.
  assert.equal(await page.locator('#assignReportForm select').inputValue(),'97b22847-0000-0000-0000-00000000c0de','current council chosen');
  await page.getByRole('button',{name:'Change council'}).waitFor();
  if(process.env.SHOT)await page.locator('#modal').screenshot({path:process.env.SHOT});
  // Another administrator adds a council and assigns the report: after a refresh
  // this page shows that council's name and has it chosen.
  authorities.push({id:'97b22847-0000-0000-0000-0000000000aa',name:'Majlis Bandaraya Shah Alam',state:'Selangor'});report.authority_id='97b22847-0000-0000-0000-0000000000aa';
  await page.getByRole('button',{name:'Close dialog'}).click();
  await page.locator('#refreshRecords').click();
  await page.locator('.record').filter({hasText:'Leaning tree'}).click();
  await page.getByText('Assigned to Majlis Bandaraya Shah Alam').waitFor();
  assert.equal(await page.locator('#assignReportForm select').inputValue(),'97b22847-0000-0000-0000-0000000000aa','council from another administrator chosen');
  assert.deepEqual(calls[1],['assign',{p_report_id:report.id,p_authority_id:'97b22847-0000-0000-0000-00000000c0de'}]);
  await page.getByRole('button',{name:'Close dialog'}).click();

  // Feedback has its own screen, with who sent it and how to reply.
  await page.locator('#feedbackCount').filter({hasText:'3'}).waitFor();
  await page.locator('#feedbackNavButton').click();
  const items=page.locator('.feedback-item');
  await items.first().waitFor();
  assert.equal(await items.count(),3);
  const first=items.nth(0);
  assert.match(await first.textContent(),/Aminah Tan · aminah@example\.test/);
  assert.match(await first.textContent(),/User ID: b1000000-0000-0000-0000-000000000001/);
  const gmail=new URL(await first.getByRole('link',{name:'Reply in Gmail'}).getAttribute('href'));
  assert.equal(gmail.origin+gmail.pathname,'https://mail.google.com/mail/');
  assert.equal(gmail.searchParams.get('view'),'cm');assert.equal(gmail.searchParams.get('to'),'aminah@example.test');
  assert.equal(gmail.searchParams.get('su'),'Re: Your FindMyTree feedback');
  assert.match(gmail.searchParams.get('body'),/^Hi Aminah,\n\nThank you for your feedback on FindMyTree\.[\s\S]*Best regards,\nFindMyTree team[\s\S]*you wrote:\n> The map is great$/);
  assert.equal(await first.getByRole('link',{name:'Reply in Gmail'}).getAttribute('target'),'_blank');
  assert.match(await first.getByRole('link',{name:'Other email app'}).getAttribute('href'),/^mailto:aminah%40example\.test\?subject=Re%3A%20Your%20FindMyTree%20feedback/);
  const second=items.nth(1);
  assert.match(await second.textContent(),/Not signed in · Contact: 012-345 6789/);
  assert.match(await second.getByRole('link',{name:'Reply on WhatsApp'}).getAttribute('href'),/^https:\/\/wa\.me\/60123456789\?text=/);
  assert.equal(await second.getByRole('link',{name:'Call'}).getAttribute('href'),'tel:0123456789');
  assert.match(await items.nth(2).textContent(),/No way to reply/);
  assert.equal(await page.locator('#feedbackCount').textContent(),'','seen after opening');
  // Delete asks first; Cancel keeps it, OK takes it away.
  page.once('dialog',d=>d.dismiss());await items.nth(2).getByRole('button',{name:'Delete'}).click();
  assert.equal(await items.count(),3);assert.equal(calls.filter(c=>c[0]==='delete').length,0);
  page.once('dialog',d=>{assert.match(d.message(),/Delete this feedback\?/);d.accept();});await items.nth(2).getByRole('button',{name:'Delete'}).click();
  await page.locator('#toast').filter({hasText:'Feedback deleted.'}).waitFor();
  assert.equal(await items.count(),2);assert.deepEqual(calls.filter(c=>c[0]==='delete'),[['delete','f3']]);
  await page.getByRole('button',{name:'Close dialog'}).click();
  // Staff approvals no longer holds feedback.
  await page.locator('#adminPanelButton').click();await page.locator('#authorityForm').waitFor();
  assert.equal(await page.getByText('Tester feedback').count(),0);
  assert.equal(await page.locator('.feedback-item').count(),0);
  assert.deepEqual(errors,[]);
  console.log('council and feedback inbox tests passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

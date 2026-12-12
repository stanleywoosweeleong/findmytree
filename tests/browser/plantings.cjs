// Plantings: "I planted this tree", nickname, verification and a certificate only the planter sees.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const PLANTER='f1000000-0000-0000-0000-000000000001',STRANGER='f1000000-0000-0000-0000-000000000002',ADMIN='f1000000-0000-0000-0000-000000000003';
const myTree={id:'f3000000-0000-0000-0000-000000000001',authority_id:null,lat:3.0801,lng:101.5201,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{nickname:'Pokok Harapan',species:'Rain tree',road:'Jalan Kenari',landmark:'Not recorded',town:'Section 14',district:'Petaling',state:'Selangor',accuracy:'6',photo:''}};
const pendingTree={id:'f3000000-0000-0000-0000-000000000002',authority_id:null,lat:3.09,lng:101.53,condition:'Healthy',hidden:false,created:'2026-12-04T00:00:00Z',data:{road:'Jalan Baru',landmark:'Gate',town:'Town',district:'Petaling',state:'Selangor',accuracy:'9'}};
const acknowledged={tree_id:myTree.id,planter:PLANTER,planter_name:'Aisyah Rahman',planted_on:'2026-12-01',status:'Acknowledged',review_note:'',acknowledged_by:'FindMyTree administrators',reviewed_at:'2026-12-03T00:00:00Z',certificate_no:'FMT-2026-00001',created:'2026-12-01T00:00:00Z'};
const pending={tree_id:pendingTree.id,planter:STRANGER,planter_name:'Lim Wei',planted_on:'2026-12-04',status:'Pending',review_note:'',acknowledged_by:'',reviewed_at:null,certificate_no:null,created:'2026-12-04T00:00:00Z'};
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:'x@example.test',app_metadata:{provider:'google'},user_metadata:{full_name:'Aisyah Rahman'}}};}
async function open(browser,{user,admin=false,rows=[],refuse=false,geo={latitude:3.0738,longitude:101.5183,accuracy:8}}){
 const context=await knownUser(browser,{viewport:{width:390,height:844},geolocation:geo,permissions:['geolocation']});
 const calls=[],s=session(user);
 await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:{address:{road:'Persiaran Sultan',quarter:'Section 14',district:'Petaling',state:'Selangor'}}}));
 await context.route(API+'/**',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let data=[];
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
  else if(p.endsWith('/ft_admins'))data=admin?[{user_id:user}]:[];
  else if(p.endsWith('/ft_plantings')){if(req.method()==='PATCH'){calls.push(['rename',req.postDataJSON()]);data={tree_id:myTree.id};}else data=rows;}
  else if(p.endsWith('/ft_trees')){data=[myTree,pendingTree];if(url.searchParams.has('id'))data=data.find(t=>'eq.'+t.id===url.searchParams.get('id'));}
  else if(p.endsWith('/rpc/ft_tree_planting')){const id=req.postDataJSON().p_tree_id;data=id===myTree.id?[{status:'Acknowledged',planted_on:'2026-12-01'}]:refuse?[]:[{status:'Pending',planted_on:'2026-12-04'}];}
  else if(p.includes('/rpc/')){calls.push([p.split('/').pop(),req.postDataJSON()]);data=req.postDataJSON().p_id||null;}
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_);await page.locator('#list .record').first().waitFor();
 return {page,calls,errors,context};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  // 1. Planter registers a tree they planted, with a nickname.
  const a=await open(browser,{user:PLANTER,rows:[acknowledged]});
  // My trees badge: green when every planting is acknowledged and the tree is well.
  const tone=async pg=>pg.locator('#mineCount').evaluate(e=>({n:e.textContent,tone:e.dataset.tone,bg:getComputedStyle(e).backgroundColor}));
  assert.deepEqual(await tone(a.page),{n:'1',tone:'ok',bg:'rgb(47, 125, 79)'});
  { // Amber while waiting; red once a planting could not be verified (the most urgent wins).
   const w=await open(browser,{user:PLANTER,rows:[acknowledged,{...pending,planter:PLANTER}]});
   assert.deepEqual(await tone(w.page),{n:'2',tone:'wait',bg:'rgb(226, 178, 63)'});await w.context.close();
   const x=await open(browser,{user:PLANTER,rows:[{...pending,planter:PLANTER},{...acknowledged,status:'Not verified'}]});
   assert.deepEqual(await tone(x.page),{n:'2',tone:'act',bg:'rgb(192, 86, 63)'});await x.context.close();
  }
  const jpeg=await a.page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=2;return c.toDataURL('image/jpeg').split(',')[1];});
  // Dashboard cards open the matching trees.
  await a.page.locator('.stat[data-stat="healthy"]').click();
  assert.equal(await a.page.locator('#conditionFilter').inputValue(),'Healthy');
  await a.page.locator('.stat[data-stat="districts"]').click();
  await a.page.locator('[data-district="Petaling"]').click();
  assert.equal(await a.page.locator('#districtFilter').inputValue(),'Petaling');
  assert.equal(await a.page.locator('#list .record').count(),2);
  await a.page.locator('.stat[data-stat="total"]').click();
  // "Plant a tree" opens the form with the planting part already ticked.
  await a.page.getByRole('button',{name:'Plant a tree'}).click();
  await a.page.locator('#placeSummary').filter({hasText:'Persiaran Sultan'}).waitFor();
  assert.equal(await a.page.locator('[name="planted_by_me"]').isChecked(),true);
  assert.equal(await a.page.locator('[name="planter_name"]').inputValue(),'Aisyah Rahman','name prefilled from Google');
  await a.page.locator('[name="nickname"]').fill('Pokok Kasih');
  await a.page.getByRole('button',{name:/Save tree on device|Create tree record/}).click();
  await a.page.locator('#modalBody .error').filter({hasText:'Add a photo'}).waitFor();
  await a.page.locator('[name="image"]').setInputFiles({name:'t.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
  await a.page.getByRole('button',{name:/Save tree on device|Create tree record/}).click();
  for(let i=0;i<100&&!a.calls.some(c=>c[0]==='ft_sync_record');i++)await a.page.waitForTimeout(100);
  const d=a.calls.find(c=>c[0]==='ft_sync_record')[1].p_data;
  assert.equal(d.planted_by_me,'yes');assert.equal(d.nickname,'Pokok Kasih');assert.equal(d.planter_name,'Aisyah Rahman');assert.match(d.planted_on,/^\d{4}-\d{2}-\d{2}$/);
  await a.page.getByRole('button',{name:'Close dialog'}).click();

  // 2. My trees: nickname, acknowledged badge, private certificate.
  await a.page.locator('.nav[data-view="mine"]').click();
  const card=a.page.locator('.record').filter({hasText:'Pokok Harapan'});
  assert.match(await card.innerText(),/Planting acknowledged/);
  await card.click();
  await a.page.getByText('You planted this tree').waitFor();
  await a.page.getByRole('button',{name:'View my certificate'}).click();
  const cert=await a.page.locator('#certificate').innerText();
  for(const s of ['Certificate of Planting','Aisyah Rahman','Pokok Harapan','FMT-2026-00001','FindMyTree administrators'])assert(cert.includes(s),s);
  // Save as PDF: a real PDF file (iOS ignores window.print() in a Home Screen app). A computer downloads it…
  const [dl]=await Promise.all([a.page.waitForEvent('download'),a.page.getByRole('button',{name:'Save as PDF / Print'}).click()]);
  assert.equal(dl.suggestedFilename(),'FindMyTree-certificate-FMT-2026-00001.pdf');
  const pdf=require('node:fs').readFileSync(await dl.path());
  if(process.env.CERT_PDF)require('node:fs').writeFileSync(process.env.CERT_PDF,pdf);
  assert.equal(pdf.subarray(0,8).toString('latin1'),'%PDF-1.4');assert.match(pdf.subarray(-6).toString('latin1'),/%%EOF\n$/);
  assert(pdf.length>50000,'the PDF holds the certificate image');
  // …a phone opens the share sheet (Save to Files, Print, WhatsApp…) with the same file.
  await a.page.evaluate(()=>{window.matchMedia=q=>({matches:/coarse/.test(q),addEventListener(){},removeEventListener(){}});navigator.canShare=d=>!!d.files;
   navigator.share=async d=>{window.shared={name:d.files[0].name,type:d.files[0].type,size:d.files[0].size};};});
  await a.page.getByRole('button',{name:'Save as PDF / Print'}).click();
  await a.page.waitForFunction(()=>window.shared);
  const shared=await a.page.evaluate(()=>window.shared);
  assert.deepEqual({name:shared.name,type:shared.type},{name:'FindMyTree-certificate-FMT-2026-00001.pdf',type:'application/pdf'});
  // Cancelling the share sheet is not an error.
  await a.page.evaluate(()=>{navigator.share=async()=>{throw new DOMException('cancelled','AbortError');};});
  await a.page.getByRole('button',{name:'Save as PDF / Print'}).click();
  await a.page.waitForTimeout(300);assert.doesNotMatch(await a.page.locator('#toast').innerText(),/Could not/);
  assert.deepEqual(a.errors,[]);await a.context.close();

  // 3. Poor GPS: the claim is refused before anything is saved.
  const b=await open(browser,{user:PLANTER,geo:{latitude:3.0738,longitude:101.5183,accuracy:149}});
  await b.page.getByRole('button',{name:'Register a tree',exact:false}).click();
  await b.page.locator('#accuracyWarn').filter({hasText:'±149 m'}).waitFor();
  await b.page.getByText('I planted this tree').click();
  await b.page.locator('[name="image"]').setInputFiles({name:'t.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
  await b.page.getByRole('button',{name:/Save tree on device|Create tree record/}).click();
  await b.page.locator('#modalBody .error').filter({hasText:'±30 m or better'}).waitFor();
  assert.equal(b.calls.filter(c=>c[0]==='ft_sync_record').length,0);
  await b.context.close();

  // 4. A stranger sees the nickname and "planted by a community member", never the planter's name.
  const c=await open(browser,{user:STRANGER,rows:[]});
  await c.page.locator('.record').filter({hasText:'Pokok Harapan'}).click();
  await c.page.getByText('Planted by a community member').waitFor();
  const body=await c.page.locator('body').innerText();
  assert(!body.includes('Aisyah'),'planter name is private');
  assert.equal(await c.page.getByRole('button',{name:'View my certificate'}).count(),0);
  assert.equal(await c.page.locator('.nav[data-view="verify"]').isVisible(),false,'contributors have no verification list');
  await c.context.close();

  // 5. An administrator verifies a pending claim (a reason is required to decline).
  const v=await open(browser,{user:ADMIN,admin:true,rows:[pending]});
  assert.equal(await v.page.locator('#verifyCount').innerText(),'1');
  await v.page.locator('.nav[data-action="manage"]').click();
  // A background refresh while the menu is open must not take over its buttons.
  await v.page.evaluate(()=>refresh());
  await v.page.locator('[data-goto="verify"]').click();
  await v.page.locator('.record').filter({hasText:'Lim Wei'}).click();
  await v.page.getByRole('button',{name:"Can't verify"}).click();
  await v.page.locator('#reviewPlanting .error').filter({hasText:'Tell the planter why'}).waitFor();
  await v.page.getByRole('button',{name:'Acknowledge planting'}).click();
  for(let i=0;i<50&&!v.calls.some(x=>x[0]==='ft_review_planting');i++)await v.page.waitForTimeout(100);
  assert.deepEqual(v.calls.find(x=>x[0]==='ft_review_planting')[1],{p_tree_id:pendingTree.id,p_acknowledge:true,p_note:''});
  assert.deepEqual(v.errors,[]);await v.context.close();
  // 5. The server saved the tree but refused the claim: the sync screen says so.
  const r=await open(browser,{user:PLANTER,rows:[acknowledged],refuse:true});
  await r.page.getByRole('button',{name:'Plant a tree'}).click();
  await r.page.locator('#placeSummary').filter({hasText:'Persiaran Sultan'}).waitFor();
  await r.page.locator('[name="image"]').setInputFiles({name:'t.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
  await r.page.getByRole('button',{name:/Save tree on device|Create tree record/}).click();
  for(let i=0;i<100&&!r.calls.some(c=>c[0]==='ft_sync_record');i++)await r.page.waitForTimeout(100);
  await r.page.waitForTimeout(800);await r.page.locator('#queueButton').dispatchEvent('click');
  await r.page.locator('#modalBody .error').filter({hasText:'your planting claim was not accepted'}).waitFor();
  assert.deepEqual(r.errors,[]);await r.context.close();
  console.log('PASS: planting claim with nickname, GPS/photo rules, My trees, private certificate, verification.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

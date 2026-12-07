// Growth timeline: planting, registration and observations labelled by the tree's age.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
function session(user){const token=[{alg:'HS256',typ:'JWT'},{sub:user,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'},'test'].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString('base64url'):x).join('.');return {access_token:token,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:user,email:user.slice(0,4)+'@example.test',app_metadata:{provider:'google'}}};}
const svg=(h,c)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#dbeedd"/><rect x="95" y="${200-h}" width="10" height="${h}" fill="#6b4b2a"/><circle cx="100" cy="${200-h}" r="${h/3}" fill="${c}"/></svg>`);
const tree={id:'d0000000-0000-0000-0000-000000000001',authority_id:null,lat:3.0801,lng:101.5201,condition:'Healthy',hidden:false,created:'2019-03-10T02:00:00Z',data:{nickname:'Pokok Harapan',road:'Jalan Kebun',landmark:'School gate',town:'Shah Alam',district:'Petaling',state:'Selangor',photo:svg(40,'#7fb069')}};
const inspections=[
 {id:'i3',tree_id:tree.id,condition:'Healthy',notes:'Canopy now shades the bench.',photo:svg(150,'#2f7d4a'),created:'2025-06-01T02:00:00Z',recorded_at:'2025-06-01T02:00:00Z'},
 {id:'i2',tree_id:tree.id,condition:'Monitor',notes:'Some leaf spots after the dry spell.',photo:svg(100,'#5a9a5a'),created:'2022-08-15T02:00:00Z',recorded_at:'2022-08-15T02:00:00Z'},
 {id:'i1',tree_id:tree.id,condition:'Healthy',notes:'Staked and watered.',photo:svg(60,'#6aa65d'),created:'2020-04-02T02:00:00Z',recorded_at:'2020-04-02T02:00:00Z'}];
async function open(browser,user){
 const context=await knownUser(browser,{viewport:{width:390,height:844}}),s=user&&session(user);
 if(s)await context.addInitScript(x=>localStorage.setItem('sb-lykqikjuzzlghjwdolpo-auth-token',JSON.stringify(x)),s);
 await context.route(API+'/**',route=>{const url=new URL(route.request().url()),p=url.pathname;let data=[];
  if(p==='/auth/v1/user')data=s.user;else if(p==='/auth/v1/token')data=s;
  else if(p.endsWith('/ft_trees'))data=url.searchParams.has('id')?tree:[tree];
  else if(p.endsWith('/ft_inspections'))data=inspections;
  else if(p.endsWith('/rpc/ft_tree_planting'))data=[{status:'Acknowledged',planted_on:'2019-03-10'}];
  return route.fulfill({status:200,json:data,headers:{'access-control-allow-origin':'*'}});});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL_);await page.locator('#list .record').first().click();await page.locator('#growthTimeline .growth-item').first().waitFor();
 return {page,errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const {page,errors}=await open(browser,'c2000000-0000-0000-0000-000000000001');
  const box=page.locator('#growthTimeline');
  assert.match(await box.locator('.growth-summary').textContent(),/years? .*old.*Planted.*2019.*3 observations/s);
  assert.deepEqual(await box.locator('.growth-year').allTextContents(),['Year 7','Year 4','Year 2','Year 1'],'grouped by age, newest first');
  assert.equal(await box.locator('.growth-item strong').first().textContent(),'Healthy');
  assert.match(await box.locator('.growth-item').filter({hasText:'Some leaf spots'}).locator('small').textContent(),/3 years 5 months old/);
  assert.equal(await box.locator('.growth-photos figure').count(),4,'registration photo plus three observation photos');
  await box.getByText('Last checked',{exact:false}).waitFor();
  if(process.env.SHOT){await box.locator('.growth-top').evaluate(e=>e.scrollIntoView({block:'start'}));await page.waitForTimeout(300);await page.screenshot({path:process.env.SHOT});}
  await page.locator('#timelineOrder').click();
  assert.equal(await box.locator('.growth-item strong').first().textContent(),'Planted and registered','oldest first after toggling');
  assert.equal(await box.locator('.growth-year').first().textContent(),'Year 1');
  assert.deepEqual(errors,[]);
  // The public sees the timeline too, without the reminder to add observations.
  const pub=await open(browser,null);
  assert.equal(await pub.page.getByText('Last checked',{exact:false}).count(),0);
  assert.equal(await pub.page.locator('#growthTimeline .growth-item strong').first().textContent(),'Healthy','a new browser starts newest first');
  // Scroll rails: the map's edges scroll the page on phones; a tap jumps to the list.
  const q=pub.page;await q.getByRole('button',{name:'Close dialog'}).click();
  assert.equal(await q.locator('.scroll-rail:visible').count(),2,'two rails on phones');
  assert.equal(await q.locator('.scroll-rail.left').evaluate(e=>getComputedStyle(e).touchAction),'pan-y');
  const map=await q.locator('#map').boundingBox(),left=await q.locator('.scroll-rail.left').boundingBox(),right=await q.locator('.scroll-rail.right').boundingBox();
  assert(left.y>=map.y+80&&Math.abs(left.y+left.height-(map.y+map.height))<1,'left rail: below the zoom buttons to the bottom');
  assert(Math.abs(right.y-map.y)<1&&right.y+right.height<=map.y+map.height-20&&Math.abs(right.x+right.width-(map.x+map.width))<1,'right rail: from the top, above the map credits');
  await q.locator('.scroll-rail.left').click();await q.waitForFunction(()=>Math.abs(document.querySelector('#list').getBoundingClientRect().top-64)<30||Math.ceil(scrollY+innerHeight)>=document.documentElement.scrollHeight-2);assert(await q.evaluate(()=>scrollY)>200,'page scrolled down to the list');
  // Phone labels: short, on one line, nothing cut off, no sideways scrolling.
  for(const width of [390,307]){await q.setViewportSize({width,height:760});await q.evaluate(()=>scrollTo(0,0));
   const bad=await q.evaluate(()=>[...document.querySelectorAll('.header-actions button .brief,.stats article>span .brief,.sync-bar strong .brief,#queueButton .brief,.sidebar .nav:not([hidden]) .short,#login,#resultCount')].filter(e=>e.offsetParent).filter(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e),inner=r.height-['paddingTop','paddingBottom','borderTopWidth','borderBottomWidth'].reduce((n,k)=>n+parseFloat(cs[k]),0);return inner>parseFloat(cs.fontSize)*1.7||e.scrollWidth>e.clientWidth+1||r.right>innerWidth;}).map(e=>e.textContent));
   assert.deepEqual(bad,[],`labels wrap or are clipped at ${width}px`);
   assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`no sideways scrolling at ${width}px`);}
  assert.equal(await q.locator('#resultCount').textContent(),'1 tree');
  console.log('PASS: growth timeline grouped by tree age, photo strip, order toggle, reminder for mappers, map scroll rails, short phone labels.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

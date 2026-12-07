// Help, Settings (language, light/dark, text size) and the phone tab bar.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {knownUser}=require('./known-user.cjs');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
const tree={id:'e0000000-0000-0000-0000-000000000001',authority_id:null,lat:3.08,lng:101.52,condition:'Healthy',hidden:false,created:'2026-12-01T00:00:00Z',data:{road:'Jalan Satu',landmark:'Gate',town:'Shah Alam',district:'Petaling',state:'Selangor'}};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await knownUser(browser,{viewport:{width:390,height:844}});
  await context.route(API+'/**',r=>{const u=new URL(r.request().url());return r.fulfill({json:u.pathname.endsWith('/ft_trees')?(u.searchParams.has('id')?tree:[tree]):[],headers:{'access-control-allow-origin':'*'}});});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(URL_);await page.locator('#list .record').first().waitFor();

  // Every language has every English entry, and the guides line up.
  const missing=await page.evaluate(()=>{const I=window.I18N,cur=I.lang,res=[];const probe=['nav.trees','help.sections','about.sections','set.title','fb.title','sync.allSynced.short','count.trees','cond.Needs attention'];
   for(const l of Object.keys(I.LANGS)){I.set(l);for(const k of probe){const v=I.t(k);if(v===k)res.push(l+':'+k);}if(I.t('help.sections').length!==8||I.t('about.sections').length!==10)res.push(l+': sections');}I.set(cur);return res;});
  assert.deepEqual(missing,[],'translations complete');

  // Phone tab bar for a visitor: Trees, My trees, Help, Settings. No double-tap zoom.
  const tabs=await page.locator('.sidebar .nav:visible .short').allTextContents();
  assert.deepEqual(tabs,['Trees','My trees','Help','Settings']);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).touchAction),'manipulation');

  // Help: the guide, About & privacy and feedback in one place; no footer links.
  assert.equal(await page.locator('#aboutLink, #feedbackLink').count(),0);
  await page.locator('.nav[data-action="help"]').click();
  assert.equal(await page.locator('#modalBody details').count(),9,'8 guide sections plus About & privacy');
  await page.locator('#modalBody summary').filter({hasText:'No signal?'}).click();
  await page.locator('#modalBody').getByText('Do not clear your browser data').waitFor();
  await page.locator('#close').click();

  // Settings: Bahasa Melayu, dark mode, extra large text; all kept after reload.
  const titleSize=()=>page.locator('#list .record h3').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
  const normal=await titleSize();
  await page.locator('.nav[data-action="settings"]').click();
  await page.locator('#settingsForm label').filter({hasText:'Bahasa Melayu'}).click();
  await page.locator('#modalTitle').filter({hasText:'Tetapan'}).waitFor();
  await page.locator('#settingsForm label').filter({hasText:'Gelap'}).click();
  await page.locator('#settingsForm label').filter({hasText:'Sangat besar'}).click();
  await page.locator('#close').click();
  const check=async()=>{
   assert.equal(await page.evaluate(()=>document.documentElement.lang),'ms');
   assert.equal(await page.locator('.nav[data-view="trees"] .short').textContent(),'Pokok');
   assert.equal(await page.locator('#register .brief').textContent(),'Daftar');
   assert.equal(await page.locator('#resultCount').textContent(),'1 pokok');
   assert.equal(await page.locator('#districtFilter option').first().textContent(),'Semua daerah');
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
   const bg=await page.evaluate(()=>getComputedStyle(document.querySelector('.stats article')).backgroundColor);
   assert(bg.match(/\d+/g).slice(0,3).every(n=>+n<60),'dark cards: '+bg);
   assert(await titleSize()>=normal*1.25,'extra large text');
  };
  await check();
  await page.reload();await page.locator('#list .record').first().waitFor();
  await check();
  // Help follows the language.
  await page.locator('.nav[data-action="help"]').click();
  await page.locator('#modalTitle').filter({hasText:'Bantuan'}).waitFor();
  await page.locator('#helpFeedback').click();
  await page.locator('#modalTitle').filter({hasText:'Hantar maklum balas'}).waitFor();
  await page.locator('#close').click();
  // Tree pages and forms follow the language; submitted values stay English.
  await page.locator('#list .record').first().click();
  await page.locator('#modalBody').getByText('Garis masa pertumbuhan').waitFor();
  await page.locator('#modalBody').getByText('Jalan / tapak').waitFor();
  await page.locator('#close').click();
  await page.locator('#publicReport').click();
  await page.locator('#modalBody').getByText('Apakah masalahnya?').waitFor();
  const opt=await page.locator('#modalBody select option').filter({hasText:'Pokok condong'}).first();
  assert.equal(await opt.getAttribute('value'),'Leaning tree','report value stays English');
  await page.locator('#close').click();
  // Back to English and light.
  await page.locator('.nav[data-action="settings"]').click();
  await page.locator('#settingsForm label').filter({hasText:'English'}).click();
  await page.locator('#settingsForm label').filter({hasText:'Light'}).click();
  await page.locator('#settingsForm label').filter({hasText:'Standard'}).click();
  await page.locator('#close').click();
  assert.equal(await page.locator('#resultCount').textContent(),'1 tree');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light');
  // The explorer map opens at street level and keeps the zoom the user chose.
  await page.evaluate(()=>localStorage.removeItem('findmytree-map'));await page.reload();await page.locator('#list .record').first().waitFor();
  assert.equal(await page.evaluate(()=>map.getZoom()),16,'street level by default');
  await page.locator('.leaflet-control-zoom-in').click();await page.waitForTimeout(600);
  await page.locator('#list .record').first().click();await page.locator('#modalTitle').waitFor();await page.locator('#close').click();
  assert.equal(await page.evaluate(()=>map.getZoom()),17,'opening a tree keeps the chosen zoom');
  await page.reload();await page.locator('#list .record').first().waitFor();
  assert.equal(await page.evaluate(()=>map.getZoom()),17,'zoom remembered on the next launch');
  // A small iPhone with extra large text: nothing makes the page wider than the
  // screen, or it slides sideways while scrolling.
  const small=await knownUser(browser,{viewport:{width:320,height:640},isMobile:true,hasTouch:true});
  await small.addInitScript(()=>localStorage.setItem('findmytree-size','xl'));
  await small.route(API+'/**',r=>{const u=new URL(r.request().url());return r.fulfill({json:u.pathname.endsWith('/ft_trees')?(u.searchParams.has('id')?tree:[tree]):[],headers:{'access-control-allow-origin':'*'}});});
  const sp=await small.newPage();await sp.goto(URL_);await sp.locator('#list .record').first().waitFor();
  assert.equal(await sp.evaluate(()=>innerWidth),320,'page fits a 320 px screen with extra large text');
  await sp.locator('#list .record').first().click();await sp.locator('#modalTitle').waitFor();
  assert.equal(await sp.evaluate(()=>[innerWidth,document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth].join()),'320,true','tree sheet fits too');
  await small.close();
  assert.deepEqual(errors,[]);
  console.log('PASS: Help with About & feedback, four languages, dark mode and text size kept on the device, phone tabs, no double-tap zoom, remembered map zoom.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

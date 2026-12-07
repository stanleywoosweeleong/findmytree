// First launch asks for a language; the choice is kept on later launches and
// can be changed in Settings. Uses a plain session (no saved language).
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const URL_=process.env.TEST_URL||'http://localhost:3001/static/',API='https://lykqikjuzzlghjwdolpo.supabase.co';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const open=async(seed,locale='en-US')=>{
  const context=await browser.newContext({viewport:{width:390,height:844},locale});
  await context.route(API+'/**',r=>r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
  if(seed!==undefined)await context.addInitScript(v=>localStorage.setItem('findmytree-lang',v),seed);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(URL_);await page.locator('#heading').waitFor({state:'attached'});
  return {context,page,errors};
 };
 const state=page=>page.evaluate(()=>({
  shown:!document.getElementById('langPick').hidden,
  inert:document.querySelector('main').inert&&document.querySelector('.sidebar').inert,
  focus:document.activeElement?.id||document.activeElement?.tagName,
  lang:document.documentElement.lang,saved:localStorage.getItem('findmytree-lang'),
  scroll:getComputedStyle(document.documentElement).overflow}));
 try{
  // 1. Nothing saved: the picker covers the app, which cannot be reached behind it.
  //    The dialog itself has focus, so no language looks pre-selected.
  const a=await open();
  let s=await state(a.page);
  assert.deepEqual([s.shown,s.inert,s.focus,s.saved,s.scroll],[true,true,'langPick',null,'hidden'],'first launch shows the picker');
  for(const [label,lang] of [['Bahasa Melayu','ms'],['English','en'],['中文','zh-Hans'],['தமிழ்','ta']])
   assert.equal(await a.page.locator(`#langPick [data-lang]`).filter({hasText:label}).getAttribute('lang'),lang,label+' is labelled in its own language');
  await a.page.screenshot({path:process.env.PICK_SHOT||'/dev/null'}).catch(()=>{});
  // 2. Choosing Bahasa Melayu closes it, applies and saves it.
  await a.page.locator('#langPick [data-lang="ms"]').click();
  s=await state(a.page);
  assert.deepEqual([s.shown,s.inert,s.lang,s.saved],[false,false,'ms','ms'],'choice applied and saved');
  assert.equal(await a.page.locator('.nav[data-view="trees"] .short').textContent(),'Pokok');
  // 3. Next launch goes straight in, in the same language.
  await a.page.reload();await a.page.locator('#heading').waitFor({state:'attached'});
  s=await state(a.page);
  assert.deepEqual([s.shown,s.lang],[false,'ms'],'remembered on the next launch');
  // 4. Changed in Settings, the new choice sticks.
  await a.page.locator('.nav[data-action="settings"]').click();
  await a.page.locator('#settingsForm label').filter({hasText:'中文'}).click();
  await a.page.reload();await a.page.locator('#heading').waitFor({state:'attached'});
  s=await state(a.page);
  assert.deepEqual([s.shown,s.lang,s.saved],[false,'zh-Hans','zh'],'Settings change kept');
  assert.deepEqual(a.errors,[]);await a.context.close();

  // 5. Choosing the language the phone already uses is still saved (no repeat ask).
  const b=await open(undefined,'en-GB');
  await b.page.locator('#langPick [data-lang="en"]').click();
  await b.page.reload();await b.page.locator('#heading').waitFor({state:'attached'});
  s=await state(b.page);assert.deepEqual([s.shown,s.saved],[false,'en'],'default language saved too');
  await b.context.close();

  // 6. A saved language skips it; an unknown saved value asks again.
  const c=await open('ta');s=await state(c.page);
  assert.deepEqual([s.shown,s.lang],[false,'ta'],'saved language: no picker');await c.context.close();
  const d=await open('xx');s=await state(d.page);
  assert.equal(s.shown,true,'unknown saved value: picker shown');
  await d.page.locator('#langPick [data-lang="zh"]').click();
  assert.equal((await state(d.page)).saved,'zh');await d.context.close();
  console.log('PASS: first-launch language picker, remembered choice, Settings change, unknown value.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

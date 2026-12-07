// A browser session for someone who has used FindMyTree before: their language
// is saved, so the first-launch language picker does not appear. Tests that
// set another language (or test the picker) still can, because this only fills
// in English when nothing is saved.
async function knownUser(browser,options){
 const context=await browser.newContext(options);
 await context.addInitScript(()=>{try{if(!localStorage.getItem('findmytree-lang'))localStorage.setItem('findmytree-lang','en');}catch{}});
 return context;
}
module.exports={knownUser};

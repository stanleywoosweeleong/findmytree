// config.js as deployed, minus the Turnstile site key: for tests about other
// things that send signed-out reports or feedback straight to the database.
const fs=require('node:fs'),path=require('node:path');
const text=fs.readFileSync(path.join(__dirname,'../../static/config.js'),'utf8').replace(/,\s*\/\/[^\n]*\n\s*turnstileSiteKey:\s*'[^']*'/,'');
if(/turnstileSiteKey/.test(text))throw Error('Could not remove the site key from config.js for the test');
module.exports={text,route:context=>context.route('**/static/config.js',r=>r.fulfill({contentType:'text/javascript',body:text}))};

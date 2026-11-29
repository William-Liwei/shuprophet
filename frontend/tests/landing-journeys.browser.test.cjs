const {test}=require('node:test'), A=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
let pw;
for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const url=pathToFileURL(path.join(__dirname,'../../docs/index.html')).href;
test('public task guide opens exact evidence checkpoints, preserves actual local startup and exports blank no-data reviews offline',{
 skip:!pw||!chrome,timeout:50000,
},async()=>{
 const b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const phone of [false,true]){
   const ctx=await b.newContext(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}});
   const p=await ctx.newPage(), errors=[],http=[];
   p.on('pageerror',e=>errors.push(e.message));
   await ctx.route(/^https?:\/\//,async r=>{http.push(r.request().url());await r.abort()});
   await p.goto(url+'#journeys');
   const get=id=>p.locator('#'+id), card=id=>get('journey-'+id);
   const go=async id=>card(id).locator('.journey-link').press('Enter');
   await go('coverage');
   await p.waitForFunction(()=>document.activeElement.id==='lab-title');
   A.match(p.url(),/demo=equipment&signal=vibration&phase=discover/);
   A.equal(await get('dataset').inputValue(),'equipment');
   A.equal(await get('chart-variable').innerText(),'振动');
   A.equal(await p.locator('[data-phase="discover"]').getAttribute('aria-pressed'),'true');
   const audit=card('audit');
   await audit.locator('summary').click();
   A.match(await audit.innerText(),/不自动匿名/);
   await go('audit');
   await p.waitForFunction(()=>document.activeElement.parentNode?.id==='proof');
   A.match(p.url(),/demo=energy&signal=load&phase=evaluate/);
   A.equal(await get('proof').getAttribute('open'),'');
   A.match(await get('recipe-meaning').innerText(),/整体分布差异/);
   await get('site-language').click();
   const [download]=await Promise.all([p.waitForEvent('download'),audit.locator('.journey-export').click()]);
   A.equal(download.suggestedFilename(),'shuprophet-review-audit-en.md');
   const md=fs.readFileSync(await download.path(),'utf8');
   A.match(md,/# ShuProphet · Hand results to a reviewer/);
   A.equal((md.match(/^- \[ \]/gm)||[]).length,3);
   A.match(md,/report\.html.*manifest\.json/);
   A.doesNotMatch(md,/^[- ]*\[x\]|63ad3cd8|localhost:\d|file:\/\//mi);
   const csv=card('csv');
   await csv.locator('summary').click();
   await go('csv');
   await p.waitForFunction(()=>document.activeElement.parentNode?.id==='csv-preflight');
   A.match(p.url(),/#start$/);
   A.equal(await get('csv-preflight').getAttribute('open'),'');
   A.match(await get('commands').innerText(),/python scripts\/start_local\.py --basic --port 0/);
   await p.locator('.prebuilt-start summary').click();
   A.match(await get('commands-prebuilt').innerText(),/--skip-setup --basic --port 0/);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]); A.deepEqual(http,[]);
   await ctx.close();
  }
  const ctx=await b.newContext({javaScriptEnabled:false});
  const p=await ctx.newPage(); p.setDefaultTimeout(8500); await p.goto(url+'#journeys');
  const csv=p.locator('#journey-csv');
  await csv.locator('summary').press('Enter');
  A.match(await csv.innerText(),/不代表导入完成/);
  A.equal(await csv.locator('.journey-export').isVisible(),false);
  await csv.locator('.journey-link').press('Enter');
  A.match(p.url(),/#start$/);
  const coverage=p.locator('#journey-coverage');
  A.equal(await coverage.locator('.journey-link').getAttribute('href'),'#workflow');
  await coverage.locator('.journey-link').press('Enter');
  A.match(p.url(),/#workflow$/);
  await ctx.close();
 }finally{await b.close()}
});

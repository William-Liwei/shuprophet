const {test}=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {shuAlarmRuns}=require('../../docs/shuprophet-alarm.js');
let pw;
for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const url=pathToFileURL(path.join(__dirname,'../../docs/index.html')).href;
test('alarm bursts honor equality, last row flush, exact minimum and trigger step',()=>{
 A.deepEqual(shuAlarmRuns([2,3,3,5,1,3,2,3,3],'above',3,2),[
  {start:2,end:4,trigger:3,samples:3},{start:8,end:9,trigger:9,samples:2},
 ]);
 A.deepEqual(shuAlarmRuns([2,3,3,4,0,3],'below',3,3),[{start:1,end:3,trigger:3,samples:3}]);
 A.deepEqual(shuAlarmRuns([3,3,3],'below',3,4),[]);
 A.deepEqual(shuAlarmRuns([5],'above',5,1),[{start:1,end:1,trigger:1,samples:1}]);
});
test('real offline demo alarm rule compares exact windows, exports its results and works desktop, mobile and no JS',{
 skip:!pw||!chrome,timeout:50000
},async()=>{
 const b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const mobile of [false,true]){
   const ctx=await b.newContext(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}});
   const p=await ctx.newPage(),errors=[],net=[];
   p.on('pageerror',e=>errors.push(e.message));
   await ctx.route(/^https?:\/\//,async route=>{net.push(route.request().url());await route.abort()});
   await p.goto(url);
   const get=id=>p.locator('#'+id),box=get('alarm-lab');
   await box.locator('summary').focus();
   await box.locator('summary').press('Enter');
   A.equal(await box.getAttribute('open'),'');
   await get('alarm-threshold').fill('90');
   await get('alarm-duration').fill('3');
   const results=await get('alarm-cards').innerText();
   A.match(results,/次触发/);
   await p.waitForFunction(()=>document.querySelector('#alarm-track line').getAttribute('y1')==='36.75');
   const exportJson=async()=>{
    const [download]=await Promise.all([p.waitForEvent('download'),get('alarm-export').click()]);
    const payload=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    return {payload,name:download.suggestedFilename()};
   };
   const {payload,name}=await exportJson();
   A.equal(name,'shuprophet-energy-load-alarm.json');
   A.equal(payload.source_matrix_sha256,await get('recipe-digest').textContent());
   A.equal(payload.windows_are_synchronized,false);
   A.deepEqual(payload.rule,{direction:'above',inclusive:true,threshold:90,minimum_consecutive_samples:3});
   const source=await p.evaluate(()=>decodeURIComponent(document.getElementById('series-download').href.split(',').slice(1).join(',')).trim().split(/\r?\n/).slice(1).map(x=>x.split(',').slice(-2).map(Number)));
   const classify=array=>array.map(x=>x>=90?'1':'0').join('');
   const brackets=bits=>[...bits.matchAll(/1{3,}/g)].map(m=>({start:m.index+1,end:m.index+m[0].length,trigger:m.index+3,samples:m[0].length}));
   A.equal(source.length,48);
   A.deepEqual(payload.windows.map(x=>x.runs),[brackets(classify(source.map(row=>row[0]))),brackets(classify(source.map(row=>row[1])))]);
   A.notDeepEqual(payload.windows[0].runs,payload.windows[1].runs);
   A.equal(JSON.stringify(payload).includes(String(source[0][0])),false);
   A.match(results,new RegExp('第 '+payload.windows[0].runs[0].trigger+' 步触发'));
   await get('alarm-duration').fill('0');
   A.equal(await get('alarm-results').isVisible(),false);
   A.equal(await get('alarm-duration').getAttribute('aria-invalid'),'true');
   A.equal(await get('alarm-track').getAttribute('visibility'),'hidden');
   await get('alarm-duration').fill('4');
   await get('alarm-direction').selectOption('below');
   await get('variable').selectOption('1');
   A.equal(await get('alarm-unit').textContent(),'(°C)');
   A.equal(await get('alarm-duration').inputValue(),'3');
   await get('variable').selectOption('0');
   A.equal(await get('alarm-threshold').inputValue(),'90');
   A.equal(await get('alarm-duration').inputValue(),'4');
   A.equal(await get('alarm-direction').inputValue(),'below');
   await get('site-language').click();
   A.match(await box.innerText(),/different segments/);
   A.equal(await get('alarm-threshold').inputValue(),'90');
   A.equal((await exportJson()).payload.rule.direction,'below');
   await p.locator('[data-phase="generate"]').click();
   A.equal(await box.isVisible(),false);
   A.equal(await get('alarm-track').getAttribute('visibility'),'hidden');
   await p.locator('[data-phase="evaluate"]').click();
   A.equal(await get('alarm-threshold').inputValue(),'90');
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);
   A.deepEqual(net,[]);
   await ctx.close();
  }
  const ctx=await b.newContext({javaScriptEnabled:false});
  const p=await ctx.newPage();await p.goto(url);
  A.equal(await p.locator('#alarm-lab').isVisible(),false);
  A.match(await p.locator('.console noscript').innerText(),/第 3 步触发/);
  await ctx.close();
 }finally{await b.close()}
});

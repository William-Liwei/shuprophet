const {test}=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
let pw;
for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const executable=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
test('landing step inspection matches exact CSV on mobile and desktop and never invents a difference',{
 skip:!pw||!executable,timeout:30000
},async()=>{
 const b=await pw.chromium.launch({executablePath:executable,args:['--no-sandbox']});
 try{for(const mobile of [false,true]){
  const p=await b.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:980}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname,'../../docs/index.html')).href);
  const box=p.locator('#point-inspector'),summary=box.locator('summary'),slider=box.getByRole('slider'),read=box.locator('output');
  await summary.click();
  await slider.press('End');
  A.equal(await slider.inputValue(),'48');
  A.equal(await p.locator('#point-track line').getAttribute('x1'),'576');
  const expected=async()=>{
   const rows=await p.evaluate(()=>decodeURIComponent(document.getElementById('series-download').href.split(',').slice(1).join(',')).trim().split(/\r?\n/).slice(1).map(x=>x.split(',').slice(-2).map(Number)));
   let best=0;
   rows.forEach((r,i)=>{if(Math.abs(r[1]-r[0])>Math.abs(rows[best][1]-rows[best][0]))best=i});
   return {step:best+1,points:rows[best]};
  };
  for(const name of ['energy','equipment']){
   await p.locator('#dataset').selectOption(name);
   for(const channel of ['0','1']){
    await p.locator('#variable').selectOption(channel);
    const e=await expected();
    await box.getByRole('button',{name:'跳到差值最大点'}).click();
    A.equal(await slider.inputValue(),String(e.step));
    const msg=await read.innerText();
    A.ok(e.points.every(v=>msg.includes(String(v))),msg);
    A.ok(msg.includes(String(Number((e.points[1]-e.points[0]).toFixed(7)))),msg);
    A.equal(await p.evaluate(()=>document.activeElement.id),'point-slider');
    A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   }
  }
  const value=await slider.inputValue();
  await p.locator('#site-language').click();
  A.equal(await slider.inputValue(),value);
  A.match(await read.innerText(),/^Step .* Difference /);
  await p.locator('[data-phase="discover"]').click();
  A.match(await box.locator('#point-explanation').innerText(),/one curve/);
  A.equal(await box.getByRole('button',{name:'Jump to largest difference'}).count(),0);
  A.equal(await p.locator('#point-track circle').last().getAttribute('visibility'),'hidden');
  await summary.click();
  await p.waitForFunction(()=>document.getElementById('point-track').getAttribute('visibility')==='hidden');
  A.deepEqual(errors,[]);await p.close();
 }}finally{await b.close()}
});

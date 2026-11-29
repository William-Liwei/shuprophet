const test=require('node:test'),A=require('node:assert/strict'),{spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
let pw;for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const root=path.resolve(__dirname,'../..'),dist=path.join(root,'frontend/dist');
async function launch(){
 const child=spawn('python3',['scripts/start_local.py','--skip-setup','--basic','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']});
 const base=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{child.kill();reject(Error('engine startup timeout'))},10000);
  const done=(fn,v)=>{clearTimeout(timeout);fn(v)};
  child.once('error',e=>done(reject,e));child.once('exit',c=>done(reject,Error('engine exited '+c)));
  let buffer='';
  child.stdout.on('data',p=>{buffer+=p.toString();const m=buffer.match(/http:\/\/127\.0\.0\.1:\d+/);if(m)done(resolve,m[0]);});
 });
 return {child,base};
}
test('exact quality chapters reopen from a local bookmark only after identity/readiness check on both screen sizes',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:55000,
},async()=>{
 const {child,base}=await launch();const api=base+'/api/studio';let b
 try{
  b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
  const agent=await b.newPage();
  async function run(demo,seed) {
   const loaded=await agent.request.post(api+'/datasets/demo',{data:{demo}});A.ok(loaded.ok());
   const d=await agent.request.post(api+'/discover',{data:{dataset_id:(await loaded.json()).id,window:32,stride:32}});A.equal(d.status(),202);
   const g=await agent.request.post(api+'/generate',{data:{discovery_id:(await d.json()).id,count:8,seed}});A.equal(g.status(),202);
   return g.json();
  }
  const a=await run('energy',3), other=await run('equipment',4);await agent.close();
  for(const phone of [false,true]){
   const p=await b.newPage(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}}),errors=[];
   p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>{if(!localStorage.getItem('studio-dataset'))localStorage.setItem('studio-dataset','equipment');});
   await p.goto(base+'/evaluate?job='+a.id+'&channel=1&token=secret-never-save#quality-coordinates');
   const widget=p.locator('.quality-shelf');await widget.waitFor();
   await widget.locator('summary').press('Enter');
   await widget.getByLabel('要保存的证据章节').selectOption('quality-tail-runs');
   await widget.getByRole('button',{name:'保存当前变量和章节'}).click();
   await widget.getByText('已保存确切实验、变量位次与章节。').waitFor();
   A.match(await widget.innerText(),/变量位次 2/);
   A.equal(await widget.getByRole('button',{name:'此证据已保存'}).isDisabled(),true);
   const raw=await p.evaluate(()=>localStorage.getItem('studio-quality-shelf-v1'));
   A.doesNotMatch(raw,/secret-never-save|气温|http/);
   await p.goto(base+'/evaluate?job='+other.id+'&channel=0');
   await widget.locator('summary').press('Enter');
   A.equal(await widget.getByRole('link',{name:'打开已核对章节'}).count(),0);
   await widget.getByRole('button',{name:new RegExp('核对书签 '+a.id)}).click();
   await widget.getByText(/尚未切换工作台/).waitFor();
   A.match(p.url(),new RegExp('job='+other.id));
   const href=await widget.getByLabel('干净的证据链接').inputValue();
   A.equal(href,base+'/evaluate?job='+a.id+'&channel=1#quality-tail-runs');
   await widget.getByRole('link',{name:'打开已核对章节'}).press('Enter');
   await p.waitForURL(href);
   await p.waitForFunction(()=>document.activeElement.id==='quality-tail-runs');
   A.equal(await p.evaluate(()=>localStorage.getItem('studio-dataset')),'equipment');
   A.equal(await p.getByLabel(/^评估变量/).inputValue(),'1');
   await p.route(api+'/jobs/'+a.id,r=>r.fulfill({status:404,json:{error:'not there'}}));
   await widget.getByRole('button',{name:new RegExp('核对书签 '+a.id)}).click();
   await widget.getByText(/无法核对。没有换成其他实验/).waitFor();
   A.equal(await widget.getByRole('link',{name:'打开已核对章节'}).count(),0);
   await widget.getByRole('button',{name:new RegExp('移除书签 '+a.id)}).click();
   await widget.getByText(/未移除实验/).waitFor();
   A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('studio-quality-shelf-v1')).items.length),0);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);await p.close();
  }
 }finally{await b?.close();child.kill();}
});

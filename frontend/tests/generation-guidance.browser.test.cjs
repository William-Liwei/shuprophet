// Production build plus actual loopback Basic backend; no external service.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const net=require('node:net'),{spawn}=require('node:child_process')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const backend=path.resolve(__dirname,'../../scripts/basic_engine.py')
const freePort=async()=>{
 const s=net.createServer()
 await new Promise((resolve,reject)=>s.once('error',reject).listen(0,'127.0.0.1',resolve))
 const port=s.address().port
 await new Promise(resolve=>s.close(resolve));return port
}
test('actual Basic guidance uses selected training counts and reversible trial changes only count before explicit submit', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html'))||!fs.existsSync(backend),timeout:35000,
},async()=>{
 const port=await freePort(),origin='http://127.0.0.1:'+port
 const child=spawn(process.env.PYTHON||'python3',[backend,'--port',String(port),'--dist',dist],{stdio:['ignore','ignore','pipe']})
 let runtime,logs='',spawnError
 child.on('error',err=>{spawnError=err})
 child.stderr.on('data',chunk=>{logs+=chunk})
 try{
  let connected=false
  for(let i=0;i<50;i++){
   if(spawnError||child.exitCode!==null) throw new Error(String(spawnError||logs))
   try{const r=await fetch(origin+'/api/studio/capabilities');if(r.ok){connected=true;break}}catch{}
   await new Promise(resolve=>setTimeout(resolve,70))
  }
  assert.equal(connected,true,logs)
  const submit=async(route,body)=>{
   const res=await fetch(origin+'/api/studio'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   const report=await res.json();assert.ok(res.ok,JSON.stringify(report));return report
  }
  const data=await submit('/datasets/demo',{demo:'energy'})
  const source=await submit('/discover',{dataset_id:data.id,columns:data.columns,window:48,stride:48})
  const mode=source.result.clusters.find(row=>row.count>0)
  assert.ok(mode,JSON.stringify(source.result.clusters))
  runtime=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
  const page=await runtime.newPage({viewport:{width:1200,height:920}}),posts=[],errors=[]
  page.on('request',req=>{
   if(req.method()!=='POST')return
   const endpoint=new URL(req.url()).pathname
   if(endpoint==='/api/studio/generate'||endpoint==='/api/studio/generation-receipts/run')posts.push({endpoint,body:req.postDataJSON()})
  })
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/generate')
  const guide=page.getByLabel('生成试跑建议')
  await guide.getByText(new RegExp('记录了 '+source.result.train_windows+' 个可用训练窗口')).waitFor()
  const target=page.getByLabel('目标覆盖'),seed=page.getByLabel('随机种子'),count=page.getByLabel('生成窗口数')
  const strength=page.locator('input[type="range"]')
  await target.selectOption(String(mode.id));await seed.fill('11')
  await strength.focus()
  for(let i=0;i<5;i++)await strength.press('ArrowRight')
  assert.equal(await strength.inputValue(),'0.13')
  await page.getByText(/高斯扰动/).waitFor()
  assert.match(await page.getByText(/高斯扰动/).innerText(),/13\.0%/)
  await guide.getByText(new RegExp('记录了 '+mode.count+' 个可用训练窗口')).waitFor()
  await guide.getByText(/并分别扰动/).waitFor()
  const trial=guide.getByRole('button',{name:'试跑设为 16 个窗口'})
  await trial.click()
  assert.equal(await count.inputValue(),'16')
  assert.equal(await target.inputValue(),String(mode.id))
  assert.equal(await seed.inputValue(),'11');assert.equal(await strength.inputValue(),'0.13')
  assert.deepEqual(posts,[])
  await guide.getByRole('button',{name:'撤销试跑设置'}).click()
  assert.equal(await count.inputValue(),'96')
  await trial.click()
  await count.fill('18')
  assert.equal(await guide.getByRole('button',{name:'撤销试跑设置'}).count(),0)
  await trial.click()
  await page.getByRole('button',{name:'生成并验证数据'}).click()
  await page.getByRole('link',{name:/查看质量报告/}).waitFor()
  assert.equal(posts.length,1)
  assert.equal(posts[0].endpoint,'/api/studio/generation-receipts/run')
  assert.deepEqual(posts[0].body.recipe,{discovery_id:source.id,count:16,seed:11,target:mode.id,strength:.13})
  const after=await (await fetch(origin+'/api/studio/jobs')).json()
  const saved=after.jobs.filter(job=>job.kind==='generate')
  assert.equal(saved.length,1)
  assert.deepEqual(saved[0].config,{...posts[0].body.recipe,dataset_id:data.id})
  assert.deepEqual(errors,[])
 }finally{
  if(runtime)await runtime.close()
  child.kill()
 }
})

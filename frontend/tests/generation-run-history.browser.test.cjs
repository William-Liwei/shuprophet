// Production-build test for independently scoped history and a late submission.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const dataset={id:'data-main',name:'同数据集，不同来源'}
const discovery=(id,created)=>({id,kind:'discover',status:'completed',created,config:{dataset_id:dataset.id,window:48,columns:['load']},
 result:{clusters:[{id:0,count:12,name:'稳定'}],train_windows:26,holdout_windows:7}})
const [a,b,c]=['precise-source-a','precise-source-b','no-runs-source-c'].map((id,i)=>discovery(id,`2025-01-0${3-i}`))
const run=(id,source,seed,created,status='completed',datasetId=dataset.id)=>({
 id,kind:'generate',status,created,config:{dataset_id:datasetId,discovery_id:source.id,count:96,seed,target:0,strength:.08},
 result:{columns:['load'],sampling:{candidates:96,acceptance_rate:1}}
})
const ar=run('older-a-ready',a,0,'2025-02-01'), af=run('latest-a-failed',a,12,'2025-02-02','failed')
const br=run('correct-b-ready',b,77,'2025-02-09'), foreign=run('wrong-dataset-b',b,59,'2025-02-10','completed','alien')
const active=run('queued-b-exact',b,100,'2025-02-12','queued')
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('source changes never relabel a completed/failed or late accepted run; pending workload links remain exact', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:35000,
},async()=>{
 const jobs=[a,b,c,ar,af,br,foreign],posts=[]
 let release, confirmed
 const started=new Promise(resolve=>{confirmed=resolve})
 const finish=new Promise(resolve=>{release=resolve})
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const send=(code,body)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body))
   if(req.method==='POST'&&api==='/generate'){
    let raw='';for await(const piece of req)raw+=piece
    const config=JSON.parse(raw);posts.push(config);confirmed()
    await finish
    const row={...run('finished-request-a',a,config.seed,'2025-02-20'),config:{...config,dataset_id:dataset.id}}
    jobs.push(row);send(202,row);return
   }
   const content=({'/datasets':{datasets:[dataset]},'/capabilities':{engine:'basic'},'/jobs':{jobs}})[api]
   send(content?200:404,content||{error:'not found'});return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/generate')
  const source=page.getByLabel('源结构实验')
  const history=page.getByRole('region',{name:'当前来源的生成记录'})
  const picker=history.getByLabel('查看同源生成任务')
  await picker.waitFor()
  assert.equal(await source.inputValue(),a.id);assert.equal(await picker.inputValue(),af.id)
  assert.equal(await history.getByRole('link',{name:/查看质量报告/}).count(),0)
  await picker.selectOption(ar.id)
  assert.equal(await history.getByRole('link',{name:/查看质量报告/}).getAttribute('href'),'/evaluate?job='+ar.id)
  assert.match(await history.locator('.source-run-recipe').innerText(),/种子\s*0\b/)
  await source.selectOption(c.id)
  await history.getByText('这份结构实验还没有可见的生成记录。不会用其他来源的结果替代。').waitFor()
  await source.selectOption(b.id)
  assert.deepEqual(await picker.locator('option').evaluateAll(nodes=>nodes.map(node=>node.value)),[br.id])
  await source.selectOption(a.id)
  const submit=page.getByRole('button',{name:'生成并验证数据'})
  await submit.click();await started
  await source.selectOption(b.id);release()
  const link=page.getByRole('link',{name:'查看已提交的任务记录'})
  await link.waitFor()
  assert.equal(await link.getAttribute('href'),'/experiments?job=finished-request-a')
  assert.equal(await picker.inputValue(),br.id)
  assert.equal(await history.getByRole('link',{name:/查看质量报告/}).getAttribute('href'),'/evaluate?job='+br.id)
  assert.deepEqual(posts,[{discovery_id:a.id,count:96,seed:42,target:null,strength:.08}])
  jobs.push(active)
  await page.reload()
  const work=page.getByRole('link',{name:'查看正在处理的任务'})
  await work.waitFor()
  assert.equal(await work.getAttribute('href'),'/experiments?job='+active.id)
  assert.equal(await page.getByRole('button',{name:'鼠先知引擎正在生成…'}).isDisabled(),true)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{release();await browser.close();await new Promise(resolve=>server.close(resolve))}
})

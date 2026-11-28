// Production build first. Defaults to locally available Chromium for the smoke check.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const archive={id:'archive-evidence',kind:'generate',status:'completed',config:{dataset_id:'source-retired',discovery_id:'structure-retired',count:24,seed:0,target:0,
 strength:.08,provider_key:'not-public',window:{internal:'omit-this'}},result:{columns:['temperature'],evaluation:{wasserstein_mean:0}},created:'2025-08-01T12:00:00Z'}
const newer={...archive,id:'newest-result',config:{dataset_id:'active-now'},result:{columns:['pressure'],evaluation:{wasserstein_mean:42}}}
const mimetype={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('handoff recovers an exact archived run, saves only public recipe JSON and opens report without original dataset', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:30000,
},async()=>{
 const lookedUp=[]
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   lookedUp.push(api)
   const body=({'/datasets':{datasets:[{id:'active-now',name:'当前数据'}]},'/capabilities':{},'/jobs':{jobs:[newer]},
    ['/jobs/'+archive.id]:archive})[api]
   res.writeHead(body?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(body||{error:'Not found'}));return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mimetype[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const p=await browser.newPage({permissions:['clipboard-read','clipboard-write']}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(origin+'/experiments')
  const lookup=p.getByPlaceholder('粘贴实验编号'),open=p.getByRole('button',{name:'打开记录',exact:true})
  await lookup.fill('https://other.example/experiments?job='+archive.id)
  assert.equal(await open.isDisabled(),true)
  await lookup.fill(origin+'/experiments?job='+archive.id+'&compare=1')
  await open.click()
  await p.waitForURL(origin+'/experiments?job='+archive.id)
  const detail=p.getByRole('region',{name:'实验详情'})
  await detail.getByText('原始数据不在当前可见的数据集中。',{exact:false}).waitFor()
  assert.ok(lookedUp.includes('/jobs/'+archive.id))
  assert.equal(await p.getByRole('region',{name:'生成实验对照'}).count(),0)
  await detail.getByRole('button',{name:'复制实验记录链接'}).click()
  await detail.getByRole('status').getByText('实验链接已复制；收件人仍需当前工作区权限。').waitFor()
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),origin+'/experiments?job='+archive.id)
  await detail.getByText('查看实验配方',{exact:true}).click()
  const [download]=await Promise.all([p.waitForEvent('download'),detail.getByRole('button',{name:'保存配方 JSON'}).click()])
  assert.equal(download.suggestedFilename(),'shuprophet-'+archive.id+'-recipe.json')
  const portable=JSON.parse(fs.readFileSync(await download.path(),'utf8'))
  assert.equal(portable.experiment_id,archive.id);assert.equal(portable.config.target,0);assert.equal(portable.config.seed,0)
  assert.equal('provider_key'in portable.config,false);assert.equal('window'in portable.config,false);assert.equal('result'in portable,false)
  await detail.getByRole('button',{name:'查看质量报告'}).click()
  await p.waitForURL(origin+'/evaluate?job='+archive.id)
  await p.getByText('这份报告比较了什么？').waitFor()
  assert.match(await p.locator('.s-metric-grid article').first().innerText(), /\b0\b/)
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

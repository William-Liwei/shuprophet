const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}
const source={id:'mode-source',kind:'discover',status:'completed',config:{dataset_id:'series',window:24,columns:['负荷']},
 result:{train_windows:4,holdout_windows:2,clusters:[{id:0,name:'低起点'},{id:1,name:'空训练'},{id:2,name:'高起点'}]}}
const run={id:'mode-target-zero',kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',config:{dataset_id:'series',discovery_id:source.id,count:8,target:0},
 result:{method:'basic-resample-noise-v1',columns:['负荷'],evaluation:{coverage:{train_counts:[3,0,1],holdout_counts:[0,0,0],synthetic_counts:[2,1,5],ratio:.5}}}}
const unknown={...run,id:'mode-opaque',engine:undefined,result:{columns:['负荷'],evaluation:{coverage:{train_counts:[2,3],holdout_counts:[2,1],synthetic_counts:[3,2]}}}}

test('coverage evidence uses per-side counts/denominators and exact target zero, and does not guess when mapping is absent', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:26000,
},async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const content=({'/datasets':{datasets:[{id:'series',name:'当前数据'}]},'/capabilities':{engine:'basic'},'/jobs':{jobs:[run,unknown,source]}})[api]
   res.writeHead(content?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(content||{error:'not found'}));return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true}),errors=[]
  page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/evaluate?job='+run.id)
  const panel=page.getByRole('region',{name:'模式覆盖'}),table=panel.getByRole('table',{name:'逐模式窗口数与各自占比'})
  await panel.getByText(/定向目标：模式 ID 0/).waitFor()
  await panel.getByText(/生成结果有 2 个窗口被归到此目标.*25.0%/).waitFor()
  assert.equal(await panel.getByRole('img').count(),0)
  const row=table.getByRole('row').filter({hasText:'模式 ID 0'})
  assert.deepEqual(await row.getByRole('cell').allTextContents(),['375.0%','0占比不可算','225.0%'])
  assert.deepEqual(await table.getByRole('row').filter({hasText:'报告合计'}).getByRole('cell').allTextContents(),['4','0','8'])
  await panel.getByText(/与实验元数据的 2 不同/).waitFor()
  await page.locator('.s-metric-grid article').filter({hasText:'模式覆盖率'}).getByText('待核对',{exact:true}).waitFor()
  await panel.getByText(/不是发现新工况/).waitFor()
  await page.goto(origin+'/evaluate?job='+unknown.id)
  await panel.getByText(/无法把计数位置核对为目标 ID/).waitFor()
  assert.equal(await table.getByRole('rowheader',{name:'报告位置 1'}).count(),1)
  await panel.getByRole('img',{name:/模式覆盖占比/}).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

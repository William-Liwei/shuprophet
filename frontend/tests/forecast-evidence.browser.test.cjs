const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const source={id:'metric-source',kind:'discover',status:'completed',config:{dataset_id:'metric-data',window:24,columns:['信号']},result:{train_windows:12,holdout_windows:4}}
const run=(id,utility,known=false)=>({id,kind:'generate',status:'completed',engine:known?'鼠先知引擎-基础版':'private',
 config:{dataset_id:'metric-data',discovery_id:source.id,count:24,target:null},result:{columns:['信号'],evaluation:{utility,wasserstein_mean:0}}})
const reports=[
 run('basic-no-prediction',null,true),
 run('ratio-no-metrics',{augmentation_gain_percent:80}),
 run('baseline-zero',{trtr_mae:0,tstr_mae:1.2,augmented_mae:.00000072,persistence_mae:2.5,augmentation_gain_percent:80}),
 run('paired-conflict',{trtr_mae:2,augmented_mae:1.5,persistence_mae:0,augmentation_gain_percent:80}),
]
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('downstream panel never turns an unmeasured, zero-base or contradictory utility record into a success claim', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:26000,
},async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const content=({'/datasets':{datasets:[{id:'metric-data',name:'效用证据'}]},'/capabilities':{engine:'basic'},'/jobs':{jobs:[...reports,source]}})[api]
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
  const panel=page.getByRole('region',{name:'下游预测检查'})
  const open=id=>page.goto(origin+'/evaluate?job='+id)
  await open(reports[0].id)
  await panel.getByText(/基础版没有运行下游预测/).waitFor()
  assert.equal(await panel.getByRole('table').count(),0)
  await open(reports[1].id)
  await panel.getByText(/只能?|只留下变化百分比/).waitFor()
  assert.doesNotMatch(await panel.innerText(),/80%/)
  await open(reports[2].id)
  await panel.getByText(/基线为 0，相对百分比不可算/).waitFor()
  const table=panel.getByRole('table',{name:'报告中的预测与参照误差'})
  const row=name=>table.getByRole('row').filter({has:page.getByRole('rowheader',{name,exact:true})})
  assert.equal(await row('真实数据训练').getByRole('cell').first().textContent(),'0')
  assert.match(await row('真实 + 合成数据训练').getByRole('cell').first().textContent(),/7.2000e-7/)
  await open(reports[3].id)
  await panel.getByText(/算术换算：-25%/).waitFor()
  await panel.getByText(/未采用报告宣称的收益/).waitFor()
  assert.doesNotMatch(await panel.innerText(),/80%/)
  assert.equal(await row('持续值参照').getByRole('cell').first().textContent(),'0')
  await panel.getByText(/不用于跨实验排序/).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

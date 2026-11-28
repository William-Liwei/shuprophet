// Built frontend and a loopback API fixture. No service makes external requests.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const source={id:'source-eight',kind:'discover',status:'completed',config:{dataset_id:'data-one',window:8,columns:['细分幅度','只报告部分']},
 result:{train_windows:24,holdout_windows:11}}
const evidence={histograms:[
 {centers:[.000006001,.000006002,.000006003],real:[0,.5,.5],synthetic:[.25,.4,.35],wasserstein:0},
 {centers:[23,23,25],real:[.3,.2,.5],synthetic:[.5,.3,.2]}],
 acf:{real:[[0,null],[-.5,1.2],[null,.7]],synthetic:[[.25,.25],[-.25,.3],[.5,null]]},
 spectrum:{real:[[.4,null],[.2,null],[.2,null],[.2,null]],synthetic:[[.25,.1],[.25,.3],[.25,.4],[.25,.2]]},
 wasserstein_mean:.25}
const job={id:'exact-basic-shape',kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
 config:{dataset_id:'data-one',discovery_id:source.id,count:24,target:null},
 result:{method:'basic-resample-noise-v1',frequency:'间隔不均匀',columns:source.config.columns,evaluation:evidence}}
const unversioned={...job,id:'unknown-shape',engine:undefined,result:{...job.result,method:undefined}}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('quality page preserves tiny bin centers, exact correlation gaps, and scoped spectral units across variables on mobile', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:25000,
},async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const content=({'/datasets':{datasets:[{id:'data-one',name:'本地信号'}]},'/capabilities':{engine:'basic'},'/jobs':{jobs:[job,unversioned,source]}})[api]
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
  page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/evaluate?job='+job.id)
  const hist=page.getByRole('region',{name:'数值分布'}),acf=page.getByRole('region',{name:'时间依赖'}),freq=page.getByRole('region',{name:'频谱结构'})
  assert.match(await hist.getByText(/本变量标准化 Wasserstein/).innerText(),/Wasserstein 0/)
  await hist.locator('summary').click()
  const hTable=hist.getByRole('table',{name:/数值分布/})
  assert.deepEqual(await hTable.getByRole('rowheader').allTextContents(),['0.000006001','0.000006002','0.000006003'])
  assert.equal(await hTable.getByRole('columnheader',{name:'原始值分箱中心'}).count(),1)
  await acf.locator('summary').click()
  const aTable=acf.getByRole('table',{name:/时间依赖/})
  const two=aTable.getByRole('row').filter({has:page.getByRole('rowheader',{name:'2',exact:true})})
  assert.deepEqual(await two.getByRole('cell').allTextContents(),['-0.5','-0.25'])
  await acf.getByText(/双方均有效：2 \/ 3 个滞后/).waitFor()
  await freq.locator('summary').click()
  const fTable=freq.getByRole('table',{name:/频谱结构/})
  assert.deepEqual(await fTable.getByRole('rowheader').allTextContents(),['0.125','0.25','0.375','0.5'])
  assert.equal(await fTable.getByRole('columnheader',{name:'频率（周期/采样点）'}).count(),1)
  await freq.getByText(/不是 Hz/).waitFor()
  await page.getByLabel('评估变量').selectOption('1')
  await hist.getByText(/分箱中心有重复/).waitFor()
  await acf.getByText(/没有双方均有效/).waitFor()
  assert.equal(await hist.getByRole('table').count(),0)
  assert.equal(await acf.getByRole('table').count(),0)
  await page.goto(origin+'/evaluate?job='+unversioned.id)
  await freq.locator('summary').click()
  assert.deepEqual(await fTable.getByRole('rowheader').allTextContents(),['1','2','3','4'])
  await freq.getByText(/单位未声明/).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

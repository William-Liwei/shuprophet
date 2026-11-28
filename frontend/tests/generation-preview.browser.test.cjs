// Build production frontend first. Fixtures contain gaps and nonzero original indices.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const data={id:'probe-data',name:'多窗口样例'}
const source={id:'probe-source',kind:'discover',status:'completed',config:{dataset_id:data.id,window:32,columns:['负荷','温度']},
 result:{clusters:[{id:0,count:11}],train_windows:21,holdout_windows:5}}
const run={id:'probe-ready',kind:'generate',status:'completed',config:{dataset_id:data.id,discovery_id:source.id,count:24,seed:4,target:0,strength:.08},
 result:{columns:['负荷','温度'],preview:{real:[[[2,312],[null,313],[0,314]],[[7,315],[8,316],[9,317]]],
 synthetic:[[[40,2000],[null,2001],[43,2002]],[[50,3000],[55,3100],[58,3200]]]}}}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('result preview chooses exact disclosed windows at original positions, keeps gaps and can hide either side on mobile', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:35000,
},async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const content=({'/datasets':{datasets:[data]},'/capabilities':{engine:'basic'},'/jobs':{jobs:[run,source]}})[api]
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
  const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(7000)
  await page.goto(origin+'/generate')
  const panel=page.getByRole('region',{name:'当前来源的生成记录'})
  const real=panel.getByLabel('留出样本'),synthetic=panel.getByLabel('合成样本')
  const notes=panel.getByRole('list',{name:'已显示窗口的原始值范围与有效步数'})
  await real.waitFor()
  assert.equal(await real.inputValue(),'holdout-1')
  await notes.getByText(/2 \/ 3 有效步.*0 ～ 2/).first().waitFor()
  const toggle=panel.getByText('查看数据表')
  await toggle.click()
  const table=panel.getByRole('table',{name:'留出窗口与合成窗口示例'})
  await table.waitFor()
  const row2=table.getByRole('row').filter({has:page.getByRole('rowheader',{name:'2',exact:true})})
  assert.deepEqual(await row2.getByRole('cell').allTextContents(),['未提供','未提供','55'])
  await real.selectOption('holdout-2')
  await synthetic.selectOption('synthetic-2')
  assert.equal(await table.getByRole('columnheader',{name:'留出窗口 1'}).count(),0)
  assert.equal(await table.getByRole('columnheader',{name:'留出窗口 2'}).count(),1)
  assert.deepEqual(await row2.getByRole('cell').allTextContents(),['8','55'])
  await panel.getByLabel('查看变量').selectOption('1')
  await notes.getByText(/315 ～ 317/).waitFor()
  assert.deepEqual(await row2.getByRole('cell').allTextContents(),['316','3100'])
  await real.selectOption('none')
  await synthetic.selectOption('none')
  await panel.getByText('尚未选择要显示的留出或合成窗口。').waitFor()
  assert.equal(await table.count(),0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

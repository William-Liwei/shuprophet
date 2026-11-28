// Test the production UI against its local API contract. Build frontend first.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const data={id:'dataset-main',name:'边界测试'}
const source={id:'source-wide',kind:'discover',status:'completed',config:{dataset_id:data.id,window:256,columns:['load','temp']},
 result:{clusters:[{id:0,name:'有样本',count:12},{id:1,name:'空模式',count:0}],train_windows:12,holdout_windows:2}}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}
test('Basic browser refuses empty linked mode and over-budget recipe locally; exact corrected payload is submitted', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:30000,
},async()=>{
 const submitted=[]
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const send=(code,body)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body))
   if(req.method==='POST'&&api==='/generate'){
    let raw='';for await(const piece of req)raw+=piece
    const config=JSON.parse(raw);submitted.push(config)
    send(202,{id:'run-complete',kind:'generate',status:'completed',config:{dataset_id:data.id,...config},result:{columns:['load','temp']}})
    return
   }
   const content=({'/datasets':{datasets:[data]},'/capabilities':{engine:'basic'},'/jobs':{jobs:[source]}})[api]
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
  const page=await browser.newPage({viewport:{width:360,height:820},isMobile:true,hasTouch:true}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/generate?target=1')
  const mode=page.getByLabel('目标覆盖'),count=page.getByLabel('生成窗口数'),sub=page.getByRole('button',{name:'生成并验证数据'})
  await page.getByText(/模式 ID 1不可生成/).waitFor()
  assert.equal(await mode.inputValue(),'1')
  assert.equal(await mode.locator('option[value="1"]').evaluate(el=>el.disabled),true)
  assert.match(await mode.locator('option[value="1"]').textContent(),/没有可用训练窗口/)
  assert.equal(await sub.isDisabled(),true)
  assert.deepEqual(submitted,[])
  await mode.selectOption('0')
  await count.fill('293')
  await page.getByText(/当前配方最多生成 292 个窗口/).waitFor()
  assert.match(await page.locator('#generation-work').innerText(),/150,016\s*\/ 基础版上限 150,000/)
  assert.equal(await count.getAttribute('max'),'292')
  assert.equal(await sub.isDisabled(),true)
  assert.deepEqual(submitted,[])
  await page.getByRole('button',{name:'改为 292 个窗口'}).click()
  assert.equal(await count.inputValue(),'292')
  assert.match(await page.locator('#generation-work').innerText(),/149,504/)
  await page.getByLabel('随机种子').fill('0')
  await sub.click()
  await page.getByRole('link',{name:/查看质量报告/}).waitFor()
  assert.deepEqual(submitted,[{discovery_id:source.id,count:292,seed:0,target:0,strength:.08}])
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

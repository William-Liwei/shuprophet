// Exercise explicit replay against a local API fixture with the built UI.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const label='鼠先知引擎-基础版'
const original={id:'run-archived',kind:'generate',status:'completed',engine:label,config:{discovery_id:'source-archive',dataset_id:'data-ok',target:0,count:64,strength:.13,seed:0},
 result:{columns:['load'],evaluation:{wasserstein_mean:.2}}}
const source={id:'source-archive',kind:'discover',status:'completed',engine:label,
 config:{dataset_id:'data-ok',columns:['load'],window:64},result:{clusters:[{id:0,count:30,name:'低负荷'}]}}
const alternative={...source,id:'source-latest'}
const badJob={...original,id:'run-wrong-source',config:{...original.config,discovery_id:'no-access'}}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('replay locks original controls, changes only seed on explicit single submission and pins the new result', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:30000,
},async()=>{
 const loads=[],posts=[]
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const send=(code,body)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body))
   if(req.method==='POST'&&api==='/generate'){
    let raw='';for await(const chunk of req)raw+=chunk
    const change=JSON.parse(raw);posts.push(change)
    await new Promise(resolve=>setTimeout(resolve,300))
    send(202,{...original,id:'created-exact',config:{...change,dataset_id:'data-ok'},result:{...original.result,evaluation:{wasserstein_mean:.4}}})
    return
   }
   loads.push(api)
   const content=({'/datasets':{datasets:[{id:'data-ok',name:'需复跑的数据'}]},'/capabilities':{engine:'basic',engine_label:label},
    '/jobs':{jobs:[alternative,badJob]},['/jobs/'+source.id]:source,['/jobs/'+original.id]:original})[api]
   send(content?200:404,content||{error:'Not found'});return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const chrome=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const page=await chrome.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/experiments?job='+badJob.id)
  const detail=page.getByRole('region',{name:'实验详情'})
  let replay=detail.getByRole('region',{name:'复跑生成实验'})
  await detail.getByRole('button',{name:'从记录复跑'}).click()
  await replay.getByText('当前工作区找不到这次生成使用的结构实验；不会改用更新的来源。').waitFor()
  assert.equal(await replay.getByRole('button',{name:'提交新的生成任务'}).count(),0)
  assert.deepEqual(posts,[])

  await page.goto(origin+'/experiments?job='+original.id)
  await detail.getByRole('button',{name:'从记录复跑'}).click()
  const seed=replay.getByRole('spinbutton',{name:'复跑种子'})
  await seed.waitFor()
  assert.equal(await seed.inputValue(),'0')
  assert.equal(await replay.getByText('低负荷',{exact:true}).count(),1)
  assert.ok(loads.includes('/jobs/'+source.id))
  assert.deepEqual(posts,[])
  await seed.fill('9')
  await replay.getByRole('button',{name:'恢复原种子'}).click()
  assert.equal(await seed.inputValue(),'0')
  await seed.fill('9')
  await replay.getByRole('button',{name:'提交新的生成任务'}).click()
  assert.equal(await replay.getByRole('button',{name:'正在提交…'}).isDisabled(),true)
  await replay.getByText('已创建新任务',{exact:true}).waitFor()
  assert.deepEqual(posts,[{discovery_id:source.id,count:64,seed:9,target:0,strength:.13}])
  assert.equal(await replay.getByRole('link',{name:'查看新任务记录'}).getAttribute('href'),'/experiments?job=created-exact')
  await replay.getByRole('link',{name:'与原实验对照'}).click()
  await page.waitForURL(origin+'/experiments?compareA=run-archived&compareB=created-exact')
  await page.getByRole('region',{name:'生成实验对照'}).getByText(/仅一项已记录的设置不同：随机种子/).waitFor()
  assert.deepEqual(errors,[])
 }finally{await chrome.close();await new Promise(resolve=>server.close(resolve))}
})

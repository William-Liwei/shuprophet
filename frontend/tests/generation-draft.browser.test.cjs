// Build production frontend first. Exercises exact old sources and non-executing draft sharing.
const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const data=[{id:'recent-data',name:'当前常用数据'},{id:'archive-data',name:'旧样例'}]
const discovery=(id,dataset)=>({id,kind:'discover',status:'completed',config:{dataset_id:dataset,window:32,columns:['压力','温度']},
 result:{clusters:[{id:0,name:'压强平稳',count:22}],train_windows:22,holdout_windows:8}})
const recent=discovery('source-recent',data[0].id),old=discovery('archive-source-precise',data[1].id),slow=discovery('slow-source',data[1].id)
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('draft links round-trip exact archived controls and never execute, substitute, or apply canceled old responses', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:35000,
},async()=>{
 const gets=[],posts=[]
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   const send=(code,body)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body))
   if(req.method==='POST'){posts.push(api);send(400,{error:'must not submit'});return}
   gets.push(api)
   if(api==='/jobs/'+slow.id){await new Promise(resolve=>setTimeout(resolve,750));send(200,slow);return}
   const content=({'/datasets':{datasets:data},'/capabilities':{engine:'basic'},'/jobs':{jobs:[recent]},['/jobs/'+old.id]:old})[api]
   send(content?200:404,content||{error:'not found'});return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const draftUrl=(id,rest='count=24&seed=0&strength=0.13&target=0')=>origin+'/generate?source='+id+'&'+rest
 const browser=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage({permissions:['clipboard-read','clipboard-write']}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const source=page.getByLabel('源结构实验'),seed=page.getByLabel('随机种子'),target=page.getByLabel('目标覆盖')
  await page.goto(draftUrl(old.id))
  await page.getByText('已按链接锁定来源。').waitFor()
  assert.equal(await source.inputValue(),old.id)
  assert.equal(await source.isDisabled(),true)
  assert.equal(await seed.inputValue(),'0')
  assert.equal(await target.inputValue(),'0')
  assert.equal(await page.getByLabel('生成窗口数').inputValue(),'24')
  assert.ok(gets.includes('/jobs/'+old.id))
  assert.deepEqual(posts,[])
  await seed.fill('9')
  await page.getByText('检查与分享本次配方',{exact:true}).click()
  await page.getByText('压力 · 温度',{exact:true}).waitFor()
  await page.getByRole('button',{name:'复制当前配方链接'}).click()
  await page.getByText('当前配方链接已复制。').waitFor()
  const saved=await page.evaluate(()=>navigator.clipboard.readText())
  assert.equal(saved,draftUrl(old.id,'count=24&seed=9&strength=0.13&target=0'))
  await page.getByRole('button',{name:'解除来源锁定'}).click()
  await page.waitForURL(origin+'/generate')
  assert.equal(await source.isDisabled(),false)
  assert.equal(await source.inputValue(),old.id)
  assert.equal(await target.inputValue(),'0')
  assert.equal(await seed.inputValue(),'9')
  const mobile=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true})
  await mobile.goto(saved)
  await mobile.getByText('已按链接锁定来源。').waitFor()
  assert.equal(await mobile.getByLabel('随机种子').inputValue(),'9')
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  await page.goto(draftUrl(old.id,'count=24&count=25&seed=0&strength=0.13&target=0'))
  await page.getByText('链接缺少来源或合法参数，不会替你用默认配方。').waitFor()
  assert.equal(await page.getByRole('button',{name:'生成并验证数据'}).count(),0)
  await page.goto(draftUrl('not-allowed'))
  await page.getByText('找不到链接中的已完成结构实验。不会改用近期实验。').waitFor()
  assert.equal(await page.getByRole('button',{name:'生成并验证数据'}).count(),0)
  await page.goto(draftUrl(slow.id))
  await page.getByText('正在核对链接中的原结构实验…').waitFor()
  await page.getByRole('button',{name:'退出此配方链接'}).click()
  await page.waitForURL(origin+'/generate')
  // Clear the old response after visiting a different route without reloading the app.
  await new Promise(resolve=>setTimeout(resolve,820))
  assert.equal(await page.getByText('已按链接锁定来源。').count(),0)
  assert.deepEqual(posts,[]);assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

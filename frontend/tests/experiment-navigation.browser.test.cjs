const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const record=(id,i)=>({id,kind:'generate',status:'completed',config:{dataset_id:'fixture',discovery_id:'source',target:null},
 created:new Date(Date.UTC(2025,0,i+1)).toISOString(),result:{columns:['temperature'],evaluation:{wasserstein_mean:0}}})
const jobs=Array.from({length:26},(_,i)=>record(`test-record-${String(i).padStart(2,'0')}`,i))
const archive=record('archived-retry',1)
const mimetype={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}

test('opening and closing exact records preserve visible destination and keyboard position; intermittent failures retry only one ID', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:30000,
},async()=>{
 let archiveAttempts=0, listReads=0
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length)
   if(api==='/jobs')listReads++
   if(api==='/jobs/'+archive.id&&++archiveAttempts===1){
    res.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:'transient fixture'}));return
   }
   const body=({'/datasets':{datasets:[{id:'fixture',name:'长列表工作区'}]},'/capabilities':{},'/jobs':{jobs},['/jobs/'+archive.id]:archive})[api]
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
  const p=await browser.newPage({viewport:{width:1024,height:620}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(origin+'/experiments')
  const index=p.getByRole('region',{name:'实验索引'}),detail=p.getByRole('region',{name:'实验详情'})
  const row=index.getByRole('link',{name:/test-record-09/})
  await row.focus()
  await p.keyboard.press('Enter')
  await detail.getByText('test-record-09',{exact:true}).waitFor()
  assert.ok(await detail.evaluate(el=>document.activeElement===el))
  const top=await detail.boundingBox()
  assert.ok(top.y>=0 && top.y<380,'selected detail should be positioned onscreen')
  await detail.getByRole('link',{name:'关闭详情'}).click()
  await p.waitForFunction(()=>document.activeElement?.textContent.includes('test-record-09'))
  const field=index.getByPlaceholder('粘贴实验编号')
  await field.fill(archive.id)
  await field.press('Enter')
  const retry=detail.getByRole('button',{name:'重试读取此记录'})
  await retry.waitFor()
  assert.equal(archiveAttempts,1);assert.equal(listReads,1)
  await retry.click()
  await detail.getByText(archive.id,{exact:true}).waitFor()
  assert.equal(archiveAttempts,2);assert.equal(listReads,1)
  await detail.getByRole('link',{name:'关闭详情'}).click()
  await p.waitForFunction(()=>document.activeElement?.getAttribute('placeholder')==='粘贴实验编号')
  const m=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true})
  await m.goto(origin+'/experiments?job='+archive.id)
  const mobileDetail=m.getByRole('region',{name:'实验详情'})
  await mobileDetail.getByText(archive.id,{exact:true}).waitFor()
  const mobileY=(await mobileDetail.boundingBox()).y
  assert.ok(mobileY>=0 && mobileY<560)
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

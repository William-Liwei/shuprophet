const test=require('node:test'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
let pw
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
async function launch(){
  const main=['from pathlib import Path','from http.server import ThreadingHTTPServer','import basic_engine as e,sys',
    'e.D=Path(sys.argv[1]);e.ALLOW_UPLOAD=True','with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True);server.serve_forever()'].join('\n')
  const child=spawn('python3',['-c',main,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','ignore']})
  try {
    const port=await new Promise((resolve,reject)=>{
      const t=setTimeout(()=>reject(new Error('No local Basic port')),5000)
      child.once('error',e=>{clearTimeout(t);reject(e)})
      child.once('exit',code=>{clearTimeout(t);reject(new Error('Basic exited '+code))})
      child.stdout.once('data',raw=>{clearTimeout(t);resolve(Number(raw.toString().trim()))})
    })
    assert.ok(Number.isInteger(port)&&port>0)
    return {child,base:'http://127.0.0.1:'+port}
  }catch(err){child.kill();throw err}
}
test('seed study uses existing exact Basic reports on desktop and iPhone; no extra jobs or raw evidence',{
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
 const {child,base}=await launch()
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  const source='time,secret_source_column_x,secret_source_column_y\n'+Array.from({length:200},(_,i)=>[i,((i*13)%45)/10,Math.sin(i*.17).toFixed(7)].join(',')).join('\n')+'\n'
  const api=base+'/api/studio'
  const request=await pw.request.newContext()
  const u=await request.post(api+'/datasets/upload',{multipart:{file:{name:'original-source-name.csv',mimeType:'text/csv',buffer:Buffer.from(source)}}})
  assert.equal(u.status(),200)
  const dataset=(await u.json()).id
  const discover=await request.post(api+'/discover',{data:{dataset_id:dataset,window:8,stride:8}})
  assert.equal(discover.status(),202)
  const id=(await discover.json()).id
  const generate=async(seed,strength=.08)=>{
    const response=await request.post(api+'/generate',{data:{discovery_id:id,count:8,target:null,strength,seed}})
    assert.equal(response.status(),202);return await response.json()
  }
  const anchor=await generate(0)
  const desktop=await browser.newPage({viewport:{width:1440,height:960}})
  await desktop.goto(base+'/experiments?job='+anchor.id)
  const study=page=>page.getByRole('region',{name:'基础版 · 种子敏感度'})
  const open=page=>page.getByText('只改随机种子，结果变化多少？',{exact:true}).click()
  await open(desktop)
  await study(desktop).getByText(/至少有两个不同种子/).waitFor()
  assert.equal(await study(desktop).getByRole('button',{name:'下载种子敏感度 JSON'}).count(),0)
  const repeat=await generate(0)
  const other=await generate(77)
  await generate(3,.14)
  const observed=[anchor.result.evaluation.wasserstein_mean,other.result.evaluation.wasserstein_mean].sort((a,b)=>a-b)
  const status=async page=>await study(page).getByRole('status').innerText()
  const count=async()=> (await (await request.get(api+'/jobs')).json()).jobs.length
  const prior=await count(), pages=[desktop,await browser.newPage(pw.devices['iPhone 13'])]
  for(const [i,page] of pages.entries()){
   const errors=[], posts=[]
   page.on('pageerror',err=>errors.push(err.message))
   page.on('request',r=>{if(r.method()==='POST')posts.push(r.url())})
   await page.goto(base+'/experiments?job='+anchor.id)
   await open(page)
   await study(page).getByText('2 个可比较的不同种子',{exact:true}).waitFor()
   assert.match(await status(page),/合并 1 条.*排除 0 个.*1 条同源/)
   await study(page).getByRole('article').first().getByText('可用 2 / 2 个种子',{exact:true}).waitFor()
   await study(page).getByText('查看每个种子的记录和确切报告',{exact:true}).click()
   for(const job of [anchor,repeat,other]){
     assert.equal(await study(page).getByRole('link',{name:'查看报告 '+job.id}).getAttribute('href'),'/evaluate?job='+job.id)
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   if(i===0){
     const pending=page.waitForEvent('download')
     await study(page).getByRole('button',{name:'下载种子敏感度 JSON'}).click()
     const data=fs.readFileSync(await (await pending).path(),'utf8'),report=JSON.parse(data)
     assert.deepEqual([report.summaries[0].minimum,report.summaries[0].maximum],observed)
     assert.equal(report.support.repeated_records,1)
     assert.ok(!/original-source-name|secret_source_column|preview|token/.test(data))
   }
   if(process.env.SHUPROPHET_SEEDS_SCREENSHOT) await study(page).screenshot({path:process.env.SHUPROPHET_SEEDS_SCREENSHOT+(i?'mobile':'desktop')+'.png'})
   await study(page).getByRole('link',{name:'查看报告 '+other.id}).click()
   await page.waitForURL('**/evaluate?job='+other.id)
   assert.deepEqual(posts,[])
   assert.deepEqual(errors,[])
  }
  assert.equal(await count(),prior)
  await request.dispose()
 }finally{await browser?.close();child.kill()}
})

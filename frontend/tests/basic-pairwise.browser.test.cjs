const test=require('node:test'),assert=require('node:assert/strict')
const {spawn,spawnSync}=require('node:child_process')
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
test('actual Basic report exposes relationship reversal and round-trips aggregate evidence',{
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
 const {child,base}=await launch()
 let browser
 try {
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  const api=base+'/api/studio'
  for(const mobile of [false,true]){
   const page=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   page.setDefaultTimeout(12000)
   const payload='time,主信号,副信号\n'+Array.from({length:200},(_,i)=>{
      const n=[-2,-1,1,2][i%4];return [i,n,i<160?n:-n].join(',')
   }).join('\n')+'\n'
   const u=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'coupled-pair.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const d=(await u.json()).id
   const run=async columns=>{
    const f=await page.request.post(api+'/discover',{data:{dataset_id:d,window:8,stride:8,columns}})
    assert.equal(f.status(),202)
    const g=await page.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:8,seed:0}})
    assert.equal(g.status(),202);return await g.json()
   }
   const job=await run(['主信号','副信号'])
   assert.equal(job.result.paired_correlation.holdout.median,-1)
   assert.ok(job.result.paired_correlation.synthetic.median>.9)
   await page.goto(base+'/evaluate?job='+job.id)
   const region=page.getByRole('region',{name:'两种信号是否仍然一起变化？'})
   await region.getByText('主信号 × 副信号').waitFor()
   await region.getByRole('article',{name:'留出窗口'}).getByText('有效 5 / 5 窗；含恒定信号而跳过 0 窗。').waitFor()
   assert.equal(await region.getByRole('article',{name:'合成窗口'}).locator('meter').count(),5)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   if(!mobile){
    const prom=page.waitForEvent('download')
    await page.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await (await prom).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["paired_correlation"],"real" in r["preview"],"双变量相关" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr)
    assert.deepEqual(JSON.parse(inspect.stdout),[job.result.paired_correlation,false,true])
   }
   const single=await run(['主信号'])
   await page.goto(base+'/evaluate?job='+single.id)
   await region.getByText('本实验只有一个变量，无法评估两变量之间的相关。').waitFor()
   await page.close()
  }
 }finally{await browser?.close();child.kill()}
})

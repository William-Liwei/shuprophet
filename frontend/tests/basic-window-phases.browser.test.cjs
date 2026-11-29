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
test('real Basic phase audit preserves exact within-window origin, repeated support, and scoped exports',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch()
 const api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const page=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   page.setDefaultTimeout(20000)
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   const payload='time,负荷,流量\n'+Array.from({length:480},(_,i)=>
      [i, i<384?i:2000000-5*(i-384), i<384?2*i:3000+3*(i-384)].join(',')).join('\n')+'\n'
   const u=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'internal-measurements.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await page.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:12,stride:2,columns:['负荷','流量']}})
   assert.equal(f.status(),202)
   const g=await page.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:24,seed:120,strength:.01}})
   assert.equal(g.status(),202)
   const job=await g.json(),audit=job.result.window_phases
   assert.deepEqual(audit.phases[2].variables[0].holdout,
      {windows:43,point_visits:129,negative:43,flat:0,positive:0,median:-50,q1:-50,q3:-50})
   assert.ok(audit.phases[2].variables[0].synthetic.median>7)
   await page.goto(base+'/evaluate?job='+job.id+'&channel=0')
   await page.getByRole('link',{name:/按窗口阶段比较/}).click()
   const region=page.getByRole('region',{name:'变化在窗口的哪个阶段失真？'})
   await region.getByRole('button',{name:/后段 中位差/}).click()
   assert.equal(await region.getByRole('combobox',{name:'比较阶段'}).inputValue(),'late')
   await region.getByText(/129 行次，来自 87 个不同数据行/).waitFor()
   const hold=region.getByRole('article',{name:'留出窗口'})
   await hold.getByText('-50',{exact:false}).first().waitFor()
   await page.getByRole('combobox',{name:'评估变量'}).selectOption('1')
   await hold.getByText('30',{exact:false}).first().waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   assert.ok(page.url().includes('channel=1'))
   const prom=page.waitForEvent('download')
   await region.getByRole('button',{name:'下载此阶段证据 JSON'}).click()
   const filename=await (await prom).path()
   const raw=fs.readFileSync(filename,'utf8'), read=JSON.parse(raw)
   assert.equal(read.variable,'流量');assert.equal(read.experiment,job.id)
   assert.equal(read.source_sha256,audit.source_sha256);assert.equal(read.phase.id,'late')
   assert.deepEqual(read.phase.holdout,audit.phases[2].variables[1].holdout)
   assert.ok(!raw.includes('internal-measurements')&&!raw.includes('2000000'))
   assert.equal('phases' in read,false)
   if(!mobile){
    const pending=page.waitForEvent('download')
    await page.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await (await pending).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; m=json.loads(z.read("manifest.json")); print(json.dumps([r["window_phases"],"real" in r["preview"],"按窗口阶段检验变化" in z.read("report.html").decode(),m["source_sha256"]]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr)
    assert.deepEqual(JSON.parse(inspect.stdout),[audit,false,true,audit.source_sha256])
   }
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser?.close();child.kill()}
})

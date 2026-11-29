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
test('real Basic report compares identical training-tail thresholds, clipped persistence, and selected receipt',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch()
 const api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const page=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   page.setDefaultTimeout(18000);const errors=[];page.on('pageerror',e=>errors.push(e.message))
   const testBlock=[-10,-10,10,31913,31913,10,-10,10,31913,31913,31913,31913]
   const payload='time,峰值,常数\n'+Array.from({length:480},(_,i)=>
     [i, i<384?i%20:testBlock[(i-384)%12],5].join(',')).join('\n')+'\n'
   const u=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'internal-peaks.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await page.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:12,stride:12,columns:['峰值','常数']}})
   assert.equal(f.status(),202)
   const g=await page.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:24,seed:133}})
   assert.equal(g.status(),202)
   const job=await g.json(),audit=job.result.tail_runs
   assert.equal(audit.calibration_rows,384);assert.equal(audit.holdout_distinct_rows,96)
   const high=audit.variables[0].rules.find(x=>x.id==='high95')
   assert.equal(high.threshold,18)
   assert.deepEqual(high.holdout,{windows:8,point_visits:96,tail_visits:48,hit_windows:8,segments:16,starts_observed:16,boundary_segments:8,
     complete:8,bins:[0,8,0,0],median_complete:2,longest_complete:2})
   await page.goto(base+'/evaluate?job='+job.id+'&channel=0')
   await page.getByRole('link',{name:/检查尾部持续性/}).click()
   const panel=page.getByRole('region',{name:'极端值出现后，会持续多久？'})
   const hold=panel.getByRole('article',{name:'留出窗口'})
   await hold.getByText('50.00%',{exact:true}).waitFor()
   assert.equal(await hold.getByRole('meter',{name:'2–3 步持续段'}).getAttribute('value'),'8')
   await panel.getByRole('combobox',{name:'检查规则'}).selectOption('low05')
   await hold.getByText('25.00%',{exact:true}).waitFor()
   assert.equal(await hold.getByRole('meter',{name:'1 步持续段'}).getAttribute('value'),'8')
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=page.waitForEvent('download')
   await panel.getByRole('button',{name:'下载本规则证据 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),receipt=JSON.parse(raw)
   assert.equal(receipt.experiment,job.id);assert.equal(receipt.variable,'峰值')
   assert.equal(receipt.selected.id,'low05')
   assert.deepEqual(receipt.selected,audit.variables[0].rules.find(x=>x.id==='low05'))
   assert.ok(!raw.includes('internal-peaks')&&!raw.includes('31913'))
   assert.equal('rules' in receipt,false)
   await page.getByRole('combobox',{name:'评估变量'}).selectOption('1')
   await panel.getByText(/训练值恒定/).waitFor(); assert.equal(await hold.getByRole('meter').count(),0)
   if(!mobile){
    const pending=page.waitForEvent('download')
    await page.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await pending).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["tail_runs"],"real" in r["preview"],"窗口尾部持续性" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr)
    assert.deepEqual(JSON.parse(inspect.stdout),[audit,false,true])
   }
   assert.deepEqual(errors,[]);await page.close()
  }
 }finally{await browser?.close();child.kill()}
})

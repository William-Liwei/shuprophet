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
test('Basic near-copy distinguishes noisy copies from exact and held-out drift, with a reproducible receipt',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const page=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   page.setDefaultTimeout(19000);const errors=[];page.on('pageerror',e=>errors.push(e.message))
   const payload='time,波形,恒值\n'+Array.from({length:480},(_,i)=>
     [i,i<384?i%8:9876+i%8,2].join(',')).join('\n')+'\n'
   const u=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'protected-training.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const dataset=(await u.json()).id
   const run=async cols=>{
    const f=await page.request.post(api+'/discover',{data:{dataset_id:dataset,window:8,stride:8,columns:cols}})
    assert.equal(f.status(),202)
    const g=await page.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:128,seed:85,strength:.025}})
    assert.equal(g.status(),202);return await g.json()
   }
   const job=await run(['波形','恒值']),audit=job.result.near_copy
   assert.deepEqual(audit.scaled_columns,['波形']);assert.deepEqual(audit.unscaled_columns,['恒值'])
   assert.equal(audit.train_windows,48);assert.equal(audit.calibration_rows,384)
   assert.equal(audit.holdout.probed,12);assert.equal(audit.holdout.capped,12)
   assert.equal(audit.synthetic.probed,64);assert.equal(audit.synthetic.round_exact,0)
   assert.equal(audit.synthetic.within_not_exact[1],64)
   assert.equal(job.result.evaluation.privacy.exact_duplicate_rate,0)
   await page.goto(base+'/evaluate?job='+job.id)
   await page.getByRole('link',{name:/比较与训练数据的接近程度/}).click()
   const panel=page.getByRole('region',{name:'没有完全重复，就离训练数据够远吗？'})
   const synth=panel.getByRole('article',{name:'合成窗口'}),hold=panel.getByRole('article',{name:'留出窗口'})
   await hold.getByText('≥8',{exact:true}).waitFor()
   await panel.getByRole('combobox',{name:'距离上限'}).selectOption('1')
   await synth.getByText('64 / 64 窗',{exact:true}).waitFor()
   await synth.getByText('64 窗',{exact:true}).waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const wait=page.waitForEvent('download')
   await panel.getByRole('button',{name:'下载近邻汇总 JSON'}).click()
   const raw=fs.readFileSync(await(await wait).path(),'utf8'),file=JSON.parse(raw)
   assert.deepEqual(file.holdout,audit.holdout);assert.deepEqual(file.synthetic,audit.synthetic)
   assert.equal(file.experiment,job.id)
   assert.ok(!raw.includes('protected-training')&&!raw.includes('9876'))
   if(!mobile){
    const promise=page.waitForEvent('download')
    await page.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await promise).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["near_copy"],"real" in r["preview"],"与训练数据的近似复制" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[audit,false,true])
   }
   const single=await run(['恒值'])
   await page.goto(base+'/evaluate?job='+single.id)
   await panel.getByText(/距离不可计算，不显示为零/).waitFor()
   assert.equal(await panel.getByRole('button',{name:'下载近邻汇总 JSON'}).count(),0)
   assert.deepEqual(errors,[]);await page.close()
  }
 }finally{await browser?.close();child.kill()}
})

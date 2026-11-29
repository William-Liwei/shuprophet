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
test('real Basic study separates drift from multi-horizon residuals, shows overlap, and exports only scope',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const payload='time,斜率信号,固定参考\n'+Array.from({length:480},(_,i)=>
     [3*i+Number(i>425),i<384?2*i:876543+3*(i-384),4].join(',')).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-cadence.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await p.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:16,stride:3,columns:['斜率信号','固定参考']}})
   assert.equal(f.status(),202)
   const g=await p.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:32,seed:85,strength:.025}})
   assert.equal(g.status(),202)
   const job=await g.json(),audit=job.result.window_increments, k=audit.variables[0].horizons.find(x=>x.steps===4)
   assert.equal(k.holdout.raw.signed_p50,12);assert.equal(k.holdout.detrended.absolute_p90,0)
   assert.ok(k.synthetic.detrended.absolute_p90>6)
   assert.equal(k.holdout_distinct_pairs,90);assert.equal(k.holdout.raw.pairs,324)
   await p.goto(base+'/evaluate?job='+job.id+'&channel=0')
   await p.getByRole('link',{name:/比较不同跨度的波动/}).click()
   const panel=p.getByRole('region',{name:'不同跨度的波动还在吗？'})
   const hold=panel.getByRole('article',{name:'留出点对'})
   await panel.getByRole('button',{name:/^4 步/}).click()
   await hold.getByText('12 / 12 / 12',{exact:true}).waitFor()
   await panel.getByRole('combobox',{name:'变化口径'}).selectOption('detrended')
   await hold.getByText('0 / 0 / 0',{exact:true}).waitFor()
   await panel.getByText(/324 对次来自 90 个不同源点对/).waitFor()
   await panel.getByText(/步数不是秒数/).waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const promise=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载所选跨度证据 JSON'}).click()
   const raw=fs.readFileSync(await(await promise).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id);assert.equal(file.variable,'斜率信号')
   assert.deepEqual(file.selected,{mode:'detrended',steps:4,holdout_distinct_pairs:90,
     holdout:k.holdout.detrended,synthetic:k.synthetic.detrended})
   assert.equal('horizons' in file,false)
   assert.ok(!raw.includes('private-cadence')&&!raw.includes('876543'))
   await p.getByRole('combobox',{name:'评估变量'}).selectOption('1')
   await panel.getByText('固定参考',{exact:true}).waitFor()
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["window_increments"],"real" in r["preview"],"跨步波动检查" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[audit,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

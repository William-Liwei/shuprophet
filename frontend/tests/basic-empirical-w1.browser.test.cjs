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
test('actual Basic preserves legacy W1 but catches one rare event and a constant holdout level shift',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:75000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(24000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const payload='time,稀有值,平线\n'+Array.from({length:15360},(_,i)=>
       [i+(mobile?100000:0),i===15359?1000:0,i<12288?5:0].join(',')).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-distribution.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await p.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:48,stride:48,columns:['稀有值','平线']}})
   assert.equal(f.status(),202)
   const g=await p.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:64,seed:5}})
   assert.equal(g.status(),202)
   const job=await g.json(),r=job.result,e=r.empirical_w1
   assert.equal(r.evaluation.histograms[0].wasserstein,0)
   assert.equal(r.evaluation.wasserstein_mean,0);assert.equal(r.evaluation.histograms[1].wasserstein,null)
   assert.equal(e.holdout_visits,3072);assert.equal(e.normalized_contributors,1)
   assert.equal(e.variables[0].holdout_above,1)
   assert.ok(Math.abs(e.variables[0].native-.3255208333333333)<1e-13)
   assert.ok(Math.abs(e.variables[0].normalized-.01804513318462704)<1e-13)
   assert.equal(e.variables[1].native,5);assert.equal(e.variables[1].normalized,null)
   await p.goto(base+'/evaluate?job='+job.id+'&channel=0')
   await p.getByRole('link',{name:/核对完整分布距离/}).click()
   const panel=p.getByRole('region',{name:'完整分布距离：不让稀有值从近似中消失'})
   await panel.getByText('0.32552083',{exact:true}).waitFor()
   await panel.getByText('0 / 1',{exact:true}).waitFor()
   await panel.getByText(/纳入 1 \/ 2 变量/).waitFor()
   await p.getByRole('combobox',{name:'评估变量'}).selectOption('1')
   await panel.getByText(/留出标准差为零/).waitFor()
   await panel.getByText('5',{exact:true}).waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载所选变量距离 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id);assert.deepEqual(file.selected,e.variables[1])
   assert.deepEqual(file.contributor_names,['稀有值'])
   assert.ok(!raw.includes('private-distribution')&&!raw.includes('minvalue'))
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["empirical_w1"],r["evaluation"]["wasserstein_mean"],"real" in r["preview"],"完整经验分布距离 W1" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[e,0,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

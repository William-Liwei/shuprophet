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
test('Basic compares true per-mode candidate rows and preserves actual template reuse through generation and export',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const raw='time,原始信号\n'+Array.from({length:400},(_,i)=>[i+(mobile?10000:0),100000+i].join(',')).join('\n')+'\n'
   const upload=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'personal-fixture.csv',mimeType:'text/csv',buffer:Buffer.from(raw)}}})
   assert.equal(upload.status(),200);const dataset=(await upload.json()).id
   const f=await p.request.post(api+'/discover',{data:{dataset_id:dataset,window:8,stride:4,columns:['原始信号']}})
   assert.equal(f.status(),202);const ds=await f.json(), pool=ds.result.template_supply
   assert.deepEqual(pool.global_pool,{windows:79,distinct_rows:320,point_visits:632})
   await p.goto(base+'/generate?source='+ds.id+'&count=64&seed=24&target=2&strength=0.25')
   const card=p.getByRole('region',{name:'这份配方能从多少不同训练行取样？'})
   const target=p.getByRole('combobox',{name:'目标覆盖'})
   await card.getByText(pool.modes[2].windows+' 个模板 / '+pool.modes[2].distinct_rows+' 个不同训练行',{exact:true}).waitFor()
   await card.getByText(/期望/).waitFor()
   const before=await(await p.request.get(api+'/jobs')).json()
   await target.selectOption('all')
   await card.getByText('79 个模板 / 320 个不同训练行',{exact:true}).waitFor()
   await target.selectOption('2')
   assert.deepEqual(await(await p.request.get(api+'/jobs')).json(),before)
   const promise=p.waitForResponse(r=>r.request().method()==='POST'&&/(?:\/generate|\/generation-receipts\/run)$/.test(r.url()))
   await p.getByRole('button',{name:'生成并验证数据'}).click()
   const response=await promise;assert.ok(response.ok())
   const body=await response.json(),saved=body.job||body,draws=saved.result.template_draws
   assert.deepEqual(draws.candidate,pool.modes[2]);assert.deepEqual(draws.mode_draws,[0,0,64])
   assert.equal(draws.distinct_templates+draws.reuse_draws,64)
   assert.ok(draws.reuse_draws>0&&draws.max_template_draws>1)
   assert.ok(draws.drawn_distinct_rows<draws.drawn_point_visits)
   await p.goto(base+'/evaluate?job='+saved.id)
   await p.getByRole('link',{name:/核对真实抽中的训练模板/}).click()
   const report=p.getByRole('region',{name:'实际抽中了多少训练模板？'})
   await report.getByText(draws.distinct_templates+' / '+draws.candidate.windows,{exact:true}).waitFor()
   await report.getByText(/0 \/ 0 \/ 64 次/).waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=p.waitForEvent('download')
   await report.getByRole('button',{name:'下载模板抽样凭证 JSON'}).click()
   const json=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(json)
   assert.equal(file.experiment,saved.id);assert.equal(file.discovery,ds.id)
   assert.deepEqual(file.mode_draws,draws.mode_draws);assert.ok(!json.includes('personal-fixture')&&!json.includes('100000'))
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["template_draws"],"real" in r["preview"],"真实抽中的训练模板" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[draws,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

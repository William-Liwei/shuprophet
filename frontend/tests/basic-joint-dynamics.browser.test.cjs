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
test('real Basic separates matched state occupancy from next-step movement and exports exactly selected origin',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const payload='time,状态甲,状态乙\n'+Array.from({length:480},(_,i)=>{
     const v=(i<384?[0,1,4,5,8,9]:[0,4,8,1,5,9])[i%6]
     return [400000000+i,v,v+10].join(',')
   }).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-state-transitions.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await p.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:12,stride:12,columns:['状态甲','状态乙']}})
   assert.equal(f.status(),202)
   const g=await p.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:24,seed:85,strength:.01}})
   assert.equal(g.status(),202)
   const job=await g.json(), actual=job.result.joint_dynamics
   assert.equal(job.result.joint_states.tv.joint,0)
   assert.ok(Math.abs(actual.comparison.weighted_tv-6/11)<1e-12)
   assert.equal(actual.comparison.comparable_holdout_visits,88);assert.equal(actual.distinct_holdout_pairs,88)
   await p.goto(base+'/evaluate?job='+job.id)
   await p.getByRole('link',{name:/核对相同起点的下一状态/}).click()
   const panel=p.getByRole('region',{name:'从同一状态出发，下一步去哪里？'})
   await panel.getByText('54.5%',{exact:true}).waitFor()
   await panel.getByText('88 / 88 对次',{exact:true}).waitFor()
   const origin=panel.getByRole('combobox',{name:'选择起点'})
   await origin.selectOption('1')
   await panel.getByText('至少一侧支持不足',{exact:true}).waitFor()
   await origin.selectOption('0')
   await panel.getByRole('combobox',{name:'查看下一状态'}).selectOption('4')
   await panel.getByText('32 / 32 · 100.0%',{exact:true}).waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载所选起点证据 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id);assert.equal(file.selected.origin,0)
   assert.deepEqual(file.selected.measures.holdout.destinations,actual.matrices.holdout[0])
   assert.equal('matrices' in file,false)
   assert.ok(!raw.includes('private-state-transitions')&&!raw.includes('400000000'))
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["joint_dynamics"],"real" in r["preview"],"两变量的状态转移" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[actual,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

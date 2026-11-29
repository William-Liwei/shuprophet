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
test('actual Basic exposes missing joint states despite matching marginals, with reviewed browser receipt',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const payload='time,信号甲,信号乙\n'+Array.from({length:450},(_,i)=>
      [20000000+i,i%9,i<360?i%9:8-i%9].join(',')).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-states.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200);const id=(await u.json()).id
   const run=async cols=>{
    const f=await p.request.post(api+'/discover',{data:{dataset_id:id,window:9,stride:9,columns:cols}})
    assert.equal(f.status(),202)
    const g=await p.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:24,seed:85,strength:.01}})
    assert.equal(g.status(),202);return g.json()
   }
   const job=await run(['信号甲','信号乙']), joint=job.result.joint_states
   assert.ok(Math.abs(joint.tv.joint-2/3)<1e-12);assert.deepEqual(joint.tv.marginal,[0,0])
   assert.equal(joint.matrices.holdout[0][2],30);assert.equal(joint.matrices.synthetic[0][2],0)
   await p.goto(base+'/evaluate?job='+job.id)
   await p.getByRole('link',{name:/查看两个变量的组合/}).click()
   const panel=p.getByRole('region',{name:'两个变量的组合仍然相同吗？'})
   await panel.getByText('66.7%',{exact:true}).waitFor()
   assert.equal(await panel.getByText('0.0%',{exact:true}).count()>=2,true)
   await panel.getByRole('button',{name:/A1 与 B3/}).click()
   const details=panel.getByRole('article',{name:'所选组合'})
   await details.getByText(/合成样本中未出现/).waitFor()
   await details.getByText('30 / 90 · 33.3%',{exact:true}).waitFor()
   await panel.getByRole('combobox',{name:'矩阵显示'}).selectOption('holdout')
   assert.equal(await panel.getByRole('button',{name:'A1 与 B3：33.3%'}).getAttribute('aria-pressed'),'true')
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载联合状态证据 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id);assert.deepEqual(file.tv,joint.tv)
   assert.deepEqual(file.selected.counts,{train:0,holdout:30,synthetic:0})
   assert.ok(!raw.includes('20000000')&&!raw.includes('private-states'))
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["joint_states"],"real" in r["preview"],"两变量同一步的联合状态" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[joint,false,true])
   }
   const single=await run(['信号甲'])
   await p.goto(base+'/evaluate?job='+single.id)
   await panel.getByText(/只选择了一个变量/).waitFor()
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

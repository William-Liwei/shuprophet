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
test('real Basic shows stable-looking pooled result can flip when a true nonoverlapping period is omitted',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const payload='time,信号\n'+Array.from({length:480},(_,i)=>
       [40000000+i+(mobile?1000:0),i<384?10:i<456?0:i%2?42:38].join(',')).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-sensitivity.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   const f=await p.request.post(api+'/discover',{data:{dataset_id:(await u.json()).id,window:8,stride:4,columns:['信号']}})
   assert.equal(f.status(),202)
   const g=await p.request.post(api+'/generate',{data:{discovery_id:(await f.json()).id,count:16,seed:5}})
   assert.equal(g.status(),202)
   const job=await g.json(),e=job.result.block_stress
   assert.equal(e.variables[0].level.gap,0)
   assert.equal(e.variables[0].level.dropped[3],10)
   assert.deepEqual(e.excluded,{boundary:3,overlap:8})
   await p.goto(base+'/evaluate?job='+job.id)
   await p.getByRole('link',{name:/核对留出分段敏感性/}).click()
   const panel=p.getByRole('region',{name:'结论是否被某一段留出数据带偏？'})
   await panel.getByText(/差值方向会改变/).waitFor()
   await panel.getByRole('button',{name:'第 4 段 · 3 窗'}).click()
   await panel.getByRole('heading',{name:'原始数据第 457–480 行'}).waitFor()
   await panel.getByText(/不是置信区间/).waitFor()
   await panel.getByRole('combobox',{name:'比较统计'}).selectOption('step')
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   const prom=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载分段核对凭证 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id)
   assert.deepEqual(file.selected,{measure:'step',block:4,summary:e.variables[0].step})
   assert.ok(!raw.includes('private-sensitivity')&&!raw.includes('40000000'))
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["block_stress"],"real" in r["preview"],"留出时间块稳健性" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[e,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

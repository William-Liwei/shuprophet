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
test('real Basic documents early-late training drift ahead of generation and refuses uncovered late rows',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000
},async()=>{
 const {child,base}=await launch(),api=base+'/api/studio'
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const mobile of [false,true]){
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:1000}})
   p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
   const name=mobile?'Training baseline phone':'Training baseline desktop'
   const payload='time,负载,常量\n'+Array.from({length:1200},(_,i)=>
      [i+(mobile?10000:0),i<480?i%10:i<960?100+i%10:991234+i,8].join(',')).join('\n')+'\n'
   const u=await p.request.post(api+'/datasets/upload',{multipart:{file:{name:name+'.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
   assert.equal(u.status(),200)
   await p.goto(base+'/datasets')
   await p.getByRole('row').filter({hasText:name}).getByRole('button',{name:'探索',exact:false}).click()
   await p.waitForURL('**/discover')
   await p.getByLabel('窗口长度').fill('8')
   const discover=async s=>{
    await p.getByLabel('窗口步长').fill(String(s))
    const pending=p.waitForResponse(r=>r.url().endsWith('/discover')&&r.request().method()==='POST')
    await p.getByRole('button',{name:'发现数据结构'}).click()
    const response=await pending;assert.equal(response.status(),202);return response.json()
   }
   const job=await discover(8),e=job.result.training_regime
   assert.equal(e.late.distinct_rows,480);assert.equal(e.variables[0].late_above,480)
   assert.equal(e.variables[0].late_median,104.5);assert.equal(e.early.last,480)
   const panel=p.getByRole('region',{name:'训练前后段，是否还是同一基线？'})
   await panel.getByText('480 / 480 行（100.0%）',{exact:true}).waitFor()
   await panel.getByRole('combobox',{name:'基线变量'}).selectOption('1')
   await panel.getByText('无可用尺度',{exact:true}).waitFor()
   await panel.getByRole('combobox',{name:'基线变量'}).selectOption('0')
   const prom=p.waitForEvent('download')
   await panel.getByRole('button',{name:'下载训练基线凭证 JSON'}).click()
   const raw=fs.readFileSync(await(await prom).path(),'utf8'),file=JSON.parse(raw)
   assert.equal(file.experiment,job.id);assert.equal(file.discovery,job.id)
   assert.deepEqual(file.selected,e.variables[0]);assert.ok(!raw.includes(name)&&!raw.includes('991234'))
   const late=await discover(1)
   assert.equal(late.result.training_regime.late.distinct_rows,0)
   await panel.getByText('没有覆盖这一半，不能判定稳定。').waitFor()
   assert.equal(await panel.getByRole('combobox',{name:'基线变量'}).count(),0)
   const g=await p.request.post(api+'/generate',{data:{discovery_id:job.id,count:8,seed:10}})
   assert.equal(g.status(),202);const generated=await g.json()
   assert.deepEqual(generated.result.training_regime,e)
   await p.goto(base+'/evaluate?job='+generated.id)
   await p.getByRole('link',{name:/复核训练前后段基线/}).click()
   await panel.getByText('480 / 480 行（100.0%）',{exact:true}).waitFor()
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   if(!mobile){
    const wait=p.waitForEvent('download')
    await p.getByRole('button',{name:'导出数据与报告',exact:true}).click()
    const zip=await(await wait).path()
    const inspect=spawnSync('python3',['-c','import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read("report.json"))["result"]; print(json.dumps([r["training_regime"],"real" in r["preview"],"训练前后段核对" in z.read("report.html").decode()]))',zip],{encoding:'utf8'})
    assert.equal(inspect.status,0,inspect.stderr);assert.deepEqual(JSON.parse(inspect.stdout),[e,false,true])
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await browser?.close();child.kill()}
})

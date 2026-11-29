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
test('real Basic forecast shows four matched approaches, exact variable, and portable provenance',{
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
  const {child,base}=await launch()
  let b
  try{
    b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
    const root=base+'/api/studio'
    for(const mobile of [false,true]){
      const page=await b.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}})
      page.setDefaultTimeout(12000)
      const errs=[];page.on('pageerror',e=>errs.push(e.message))
      const raw='time,load,baseline\n'+Array.from({length:200},(_,i)=>[i,i+(i%3),12].join(',')).join('\n')+'\n'
      const uptake=await page.request.post(root+'/datasets/upload',{multipart:{file:{name:(mobile?'mobile':'desktop')+'.csv',mimeType:'text/csv',buffer:Buffer.from(raw)}}})
      const dataset=(await uptake.json()).id
      const found=await page.request.post(root+'/discover',{data:{dataset_id:dataset,window:12,stride:3,columns:['load','baseline']}})
      const source=await found.json()
      const sampled=await page.request.post(root+'/generate',{data:{discovery_id:source.id,count:8,seed:0}})
      assert.equal(sampled.status(),202);const job=await sampled.json()
      const probe=job.result.forecast_probe
      assert.equal(probe.variables[0].holdout_pairs,38)
      assert.equal(probe.variables[0].synthetic_pairs,88)
      assert.deepEqual(probe.variables[1].metrics.persistence,{mae:0,rmse:0})
      assert.equal(probe.variables[1].metrics.real,null)
      await page.goto(base+'/evaluate?job='+job.id+'#quality-forecast')
      const panel=page.getByRole('region',{name:'下游预测检查'})
      await panel.getByText('真实训练 158 对；合成训练 88 对；真实留出 38 对。',{exact:false}).waitFor()
      assert.equal(await panel.getByRole('row').count(),5)
      await panel.getByText(/混合训练相对仅真实训练/).waitFor()
      await panel.getByLabel('预测试验变量').selectOption('1')
      await panel.getByRole('row').filter({hasText:'仅真实训练'}).getByText('未评估').first().waitFor()
      assert.ok(page.url().endsWith('&channel=1#quality-forecast'))
      assert.equal(await panel.getByRole('row').filter({hasText:'沿用上一个值'}).getByText('0',{exact:true}).count(),2)
      const download=page.waitForEvent('download')
      await page.getByRole('button',{name:'导出数据与报告',exact:true}).click()
      const saved=await download
      const inspected=spawnSync('python3',['-c',"import zipfile,json,sys; z=zipfile.ZipFile(sys.argv[1]); r=json.loads(z.read('report.json'))['result']; print(json.dumps([r['forecast_probe'],'real' in r['preview'],'一步预测试验' in z.read('report.html').decode()]))",await saved.path()],{encoding:'utf8'})
      assert.equal(inspected.status,0,inspected.stderr)
      assert.deepEqual(JSON.parse(inspected.stdout),[probe,false,true])
      assert.deepEqual(errs,[])
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await page.close()
    }
  }finally{await b?.close();child.kill()}
})

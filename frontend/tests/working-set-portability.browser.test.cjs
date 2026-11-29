const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process')
const {chromium,devices}=require('playwright')
const root=path.resolve(__dirname,'../..')
async function launch(){
  const cp=spawn('python3',['scripts/start_local.py','--skip-setup','--basic','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']})
  let logs=''
  cp.stderr.on('data',bytes=>{logs+=bytes})
  return new Promise((resolve,reject)=>{
    const stop=setTimeout(()=>{cp.kill();reject(Error(logs || 'not listening'))},9000)
    cp.once('error',err=>{clearTimeout(stop);reject(err)})
    cp.once('exit',code=>{clearTimeout(stop);reject(Error('local server exited '+code+logs))})
    cp.stdout.on('data',bytes=>{const url=String(bytes).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url){clearTimeout(stop);resolve({cp,url})}})
  })
}
const csv=(name,n)=>({name,mimeType:'text/csv',buffer:Buffer.from('time,x\n'+Array.from({length:34},(_,i)=>i+','+(i+n)).join('\n'))})
const backup=buf=>({name:'shortlist.json',mimeType:'application/json',buffer:buf})
const store=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('studio-basic-dataset-working-set-v1')||'[]'))
const selected=p=>p.evaluate(()=>localStorage.getItem('studio-dataset'))
const pin=(p,name)=>p.getByRole('button',{name:'加入清单 '+name,exact:true}).click()
const upload=async(p,item)=>{
  const ready=p.waitForResponse(resp=>resp.url().endsWith('/datasets/upload')&&resp.status()===200)
  await p.getByLabel('选择要导入的 CSV 文件').setInputFiles(item)
  return (await ready).json()
}
const open=async p=>{
  await p.getByText(/本标签页的数据对照清单/).click()
  await p.getByText('备份或恢复这份对照清单',{exact:true}).click()
}
test('desktop/iPhone portability uses verified bytes across actual Basic instances and never switches active context',{timeout:110000},async()=>{
  const b=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const mobile of [false,true]){
    const origin=await launch(),dest=await launch(), errors=[],posts=[]
    const p=await b.newPage(mobile?devices['iPhone 13']:{viewport:{width:1440,height:950}})
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12500)
    p.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/'))posts.push(req.url())})
    async function demo(base,id) {
      const r=await p.request.post(base+'/api/studio/datasets/demo',{data:{demo:id}})
      assert.equal(r.status(),200);return r.json()
    }
    try{
      const energy=await demo(origin.url,'energy')
      await p.goto(origin.url+'/datasets')
      const original=await upload(p,csv('secret-a.csv',0))
      const absent=await upload(p,csv('secret-b.csv',100))
      await pin(p,original.name);await pin(p,energy.name);await pin(p,absent.name)
      await open(p)
      const pending=p.waitForEvent('download')
      await p.getByRole('button',{name:'下载清单备份 JSON'}).click()
      const item=await pending, bytes=await fs.readFile(await item.path()), data=JSON.parse(bytes)
      assert.equal(item.suggestedFilename(),'shuprophet-shortlist.json')
      assert.deepEqual(data.entries.map(x=>x.id),[original.id,energy.id,absent.id])
      assert.equal(data.entries[0].evidence,original.source_csv_sha256)
      assert.ok(!bytes.toString().includes('secret-a.csv')&&!bytes.toString().includes('secret-b.csv'))
      const equip=await demo(dest.url,'equipment')
      await demo(dest.url,'energy')
      await p.goto(dest.url+'/datasets')
      await pin(p,equip.name)
      await open(p)
      const chooser=p.getByLabel('选择清单备份 JSON')
      const preview=p.getByRole('region',{name:'恢复数据清单预览'})
      const initial=await store(p), initialActive=await selected(p), requests=posts.length
      await chooser.setInputFiles(backup(bytes))
      await preview.getByText('待核对：1 / 3 条可恢复').waitFor()
      assert.equal(await preview.getByText('当前缺失',{exact:true}).count(),2)
      assert.deepEqual(await store(p),initial)
      assert.equal(await selected(p),initialActive)
      assert.equal(posts.length,requests)
      await preview.getByRole('button',{name:'取消恢复清单'}).click()
      assert.deepEqual(await store(p),initial)
      await chooser.setInputFiles(backup(bytes))
      await preview.getByText('待核对：1 / 3 条可恢复').waitFor()
      const newId=await upload(p,csv('renamed.csv',0))
      assert.notEqual(newId.id,original.id)
      assert.equal(newId.source_csv_sha256,original.source_csv_sha256)
      await preview.getByText(/数据资产已变化/).waitFor()
      await preview.getByRole('button',{name:'重新核对恢复预览'}).click()
      await preview.getByText('待核对：2 / 3 条可恢复').waitFor()
      await preview.getByText('原始字节完全一致',{exact:true}).waitFor()
      assert.match(await preview.innerText(),new RegExp(newId.id))
      assert.deepEqual(await store(p),initial)
      const live=await selected(p),requestCount=posts.length
      await preview.getByRole('button',{name:'确认应用清单顺序'}).click()
      await p.getByText(/已保存核对后的清单顺序/).waitFor()
      assert.deepEqual((await store(p)).map(x=>x.id),[newId.id,energy.id,equip.id])
      assert.equal(await selected(p),live)
      assert.equal(posts.length,requestCount)
      assert.deepEqual(errors,[])
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(mobile?'iPhone':'desktop')+' ordered metadata-only manifest; explicit fresh check; exact bytes reattached under new ID; unrelated pin/active context unchanged')
    }finally{await p.close();origin.cp.kill();dest.cp.kill()}
  }}finally{await b.close()}
})

const test = require('node:test'), assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const fs = require('node:fs'), path = require('node:path')
let pw
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { pw = require(id); break } catch {} }
const chrome = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].find(x => x && fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const assets = ['./index.html','./logo.png'].every(name => fs.existsSync(path.join(dist,name)))
async function launchBasic() {
  const script = [
    'from pathlib import Path',
    'from http.server import ThreadingHTTPServer',
    'import basic_engine as e, sys',
    'e.D=Path(sys.argv[1]); e.ALLOW_UPLOAD=True',
    'with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True); server.serve_forever()',
  ].join('\n')
  const engine = spawn(process.env.SHUPROPHET_PYTHON || 'python3', ['-c',script,dist], {
    cwd: path.resolve(__dirname,'../../scripts'), stdio:['ignore','pipe','pipe'],
  })
  let error = ''
  engine.stderr.on('data', body=>{ error += body.toString().slice(0,4000) })
  const port = await new Promise((resolve, reject)=>{
    const deadline=setTimeout(()=>{engine.kill();reject(new Error('No local engine port: '+error))},5000)
    const done=fn=>value=>{clearTimeout(deadline);fn(value)}
    engine.once('error',done(reject))
    engine.once('exit',done(code=>reject(new Error('Local engine exited '+code+' '+error))))
    engine.stdout.once('data',done(raw=>resolve(Number(raw.toString().trim()))))
  })
  assert.equal(Number.isInteger(port),true)
  return { engine, base:'http://127.0.0.1:'+port }
}
test('real Basic compares exact bytes, equal matrices and reused names before touching assets or context',{
  skip:!pw || !chrome || !assets, timeout:60000,
},async()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[],intakeRequests=[]
      p.on('pageerror',e=>errors.push(e.message))
      p.on('request',r=>{if(r.method()==='POST'&&/\/datasets\/(upload|intake-preview)$/.test(r.url()))intakeRequests.push(r.url().split('/').at(-1))})
      p.setDefaultTimeout(10000)
      const rows=(offset=0)=>Array.from({length:40},(_,i)=>i+offset).join('\n')+'\n'
      const source='x\n'+rows(), alt='x\n'+rows(9)
      const api=base+'/api/studio'
      const db=async()=> (await (await p.request.get(api+'/datasets')).json()).datasets
      await p.goto(base+'/datasets')
      const input=p.getByLabel('选择要导入的 CSV 文件')
      const upload=(name,s)=>input.setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(s)})
      const dialog=p.getByRole('dialog',{name:'核对 CSV 导入'})
      const active=()=>p.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id')
      const retain=()=>dialog.getByRole('button',{name:'作为新文件保留'})
      const cancel=()=>dialog.getByRole('button',{name:'取消导入'}).click()
      await p.getByText(/本机已上传 0 \/ 24/).waitFor()
      await upload('source.csv',source)
      await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      const original=(await db())[0]
      const job=await p.request.post(api+'/discover',{data:{dataset_id:original.id,window:8,stride:8}})
      assert.equal(job.status(),202)
      await upload('different.csv',alt)
      await p.getByText(/本机已上传 2 \/ 24/).waitFor()
      const other=(await db()).find(x=>x.name==='different.csv')
      await p.locator('[data-dataset-id="'+other.id+'"][aria-current=true]').waitFor()
      await upload('same-bytes.csv',source)
      await dialog.getByText('字节完全一致',{exact:true}).waitFor()
      await dialog.getByText(/已关联实验/).waitFor()
      assert.equal(await retain().count(),0)
      assert.equal(await active(),other.id)
      assert.equal(intakeRequests.filter(x=>x==='upload').length,2)
      assert.equal((await db()).length,2)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await cancel();await dialog.waitFor({state:'hidden'})
      assert.equal(await active(),other.id)
      await upload('same-bytes.csv',source)
      await dialog.getByRole('button',{name:'打开已有记录'}).click()
      await p.getByText('已打开已有记录，没有导入新文件。').waitFor()
      assert.equal(await active(),original.id)
      const changedBytes=('time,x\n'+Array.from({length:40},(_,i)=>[i*2,i].join(',')).join('\n')+'\n')
      await upload('with-time.csv',changedBytes)
      await dialog.getByText('数值矩阵一致，原始字节不同',{exact:true}).waitFor()
      await dialog.getByText(/已核验时间升序/).waitFor()
      await dialog.getByText(/无时间列/).waitFor()
      assert.equal(intakeRequests.filter(x=>x==='upload').length,2)
      await retain().click()
      await p.getByText(/本机已上传 3 \/ 24/).waitFor()
      const records=await db(), independentlySaved=records.find(x=>x.name==='with-time.csv')
      assert.equal(independentlySaved.source_sha256, original.source_sha256)
      assert.notEqual(independentlySaved.source_csv_sha256, original.source_csv_sha256)
      await upload('source.csv','x\n'+rows(100))
      await dialog.getByText('仅同名，数值矩阵不同',{exact:true}).waitFor()
      await cancel();await dialog.waitFor({state:'hidden'})
      assert.equal((await db()).length,3)
      assert.equal(intakeRequests.filter(x=>x==='upload').length,3)
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

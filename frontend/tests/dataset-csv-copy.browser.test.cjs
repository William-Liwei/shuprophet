const test = require('node:test'), assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const fs = require('node:fs'), path = require('node:path')
let pw
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { pw = require(id); break } catch {} }
const chrome = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].find(x => x && fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const assets = ['./index.html','./logo.png'].every(name => fs.existsSync(path.join(dist,name)))
async function launchBasic(upload = true) {
  const script = [
    'from pathlib import Path',
    'from http.server import ThreadingHTTPServer',
    'import basic_engine as e, sys',
    'e.D=Path(sys.argv[1]); e.ALLOW_UPLOAD=sys.argv[2]=="1"',
    'with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True); server.serve_forever()',
  ].join('\n')
  const engine = spawn(process.env.SHUPROPHET_PYTHON || 'python3', ['-c',script,dist,upload ? '1' : '0'], {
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
const dateString=i=>new Date(Date.UTC(2034,5,20,12,0,i,0)).toISOString()
const fixture='timestamp,"\u200b＝MALICIOUS",temperature,secret-site-ID\n'+
  Array.from({length:220},(_,i)=>[dateString(i),i===1?'-0.0':i-7,(i+0.5)/8,5000+i].join(',')).join('\n')+'\n'

test('actual Basic scoped copy preserves exact data and requires review on desktop and iPhone',{
  skip:!pw || !chrome || !assets, timeout:90000,
},async()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage({...mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}},acceptDownloads:true})
      const errors=[],posts=[]
      p.on('pageerror',e=>errors.push(e.message))
      p.on('request',r=>{if(r.method()==='POST')posts.push(r.url())})
      p.setDefaultTimeout(10000)
      const api=base+'/api/studio'
      const db=async()=> (await (await p.request.get(api+'/datasets')).json()).datasets
      const jobs=async()=> (await (await p.request.get(api+'/jobs')).json()).jobs
      await p.goto(base+'/datasets')
      await p.getByText(/本机已上传 0 \/ 24/).waitFor()
      await p.getByLabel('选择要导入的 CSV 文件').setInputFiles({name:'client-proprietary.csv',mimeType:'text/csv',buffer:Buffer.from(fixture)})
      await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      const profile=(await db())[0]
      const job=await p.request.post(api+'/discover',{data:{dataset_id:profile.id,columns:['temperature'],window:8,stride:8}})
      assert.equal(job.status(),202)
      const baseline=await db(), originalJobs=await jobs()
      const panel=p.locator('details.csv-copy')
      await panel.locator('summary').click()
      await panel.getByText(/删列、改名不等于匿名化/).waitFor()
      const prepare=panel.getByRole('button',{name:'生成副本预览'})
      const download=panel.getByRole('button',{name:'下载已审阅的 CSV 副本'})
      assert.equal(await prepare.isDisabled(),true)
      assert.equal(await download.count(),0)
      const opts=panel.getByRole('checkbox')
      await opts.nth(1).check() // omit the original names and select a non-first signal
      await opts.nth(3).check()
      await prepare.click()
      const preview=panel.getByRole('region',{name:'即将下载的 CSV 副本'})
      await preview.getByText(/220 行 · 2 列 · .+ 字节 · 省略 2/).waitFor()
      assert.deepEqual(await preview.getByRole('columnheader').allTextContents(),['time','signal_01'])
      assert.deepEqual(await preview.getByRole('row').last().getByRole('cell').allTextContents(),['2','0.3125'])
      assert.equal(posts.filter(url=>url.endsWith('/csv-copy')).length,1)
      const [file] = await Promise.all([p.waitForEvent('download'),download.click()])
      assert.equal(file.suggestedFilename(),'shuprophet-selected-columns.csv')
      const bytes=fs.readFileSync(await file.path(),'utf8')
      const records=bytes.trimEnd().split('\r\n')
      assert.equal(records.length,221)
      assert.equal(records.at(-1),'219,27.4375')
      assert.ok(!/client-proprietary|secret-site-ID|MALICIOUS|2034-|temperature/.test(bytes))
      assert.equal(posts.filter(url=>url.endsWith('/csv-copy')).length,1) // button downloads those already previewed bytes
      await panel.getByLabel('变量表头').selectOption('names')
      assert.equal(await download.count(),0)
      await opts.nth(0).check();await opts.nth(3).uncheck()
      await prepare.click()
      await download.waitFor()
      assert.deepEqual(await preview.getByRole('columnheader').allTextContents(),["'＝MALICIOUS",'temperature'])
      const [named]=await Promise.all([p.waitForEvent('download'),download.click()])
      const namedBytes=fs.readFileSync(await named.path(),'utf8')
      assert.ok(namedBytes.startsWith("'＝MALICIOUS,temperature\r\n-7.0,0.0625\r\n-0.0,0.1875\r\n"))
      assert.ok(!/secret-site-ID|2034-/.test(namedBytes))
      await panel.locator('summary').click()
      await panel.locator('summary').click()
      assert.equal(await prepare.isDisabled(),true)
      assert.equal(await download.count(),0)
      assert.deepEqual(await db(),baseline)
      assert.deepEqual(await jobs(),originalJobs)
      assert.equal(await p.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id'),profile.id)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      const reject=async(data,headers={},cw=409)=>assert.equal((await p.request.post(api+'/datasets/csv-copy',{data,headers})).status(),cw)
      const rule={dataset_id:profile.id,source_csv_sha256:profile.source_csv_sha256,indices:[0],labels:'aliases',row_index:false}
      await reject({...rule,source_csv_sha256:'b'.repeat(64)})
      await reject(rule,{Origin:'https://not-this-workspace.invalid'},403)
      await reject({...rule,indices:[5]}, {},400)
      await reject(rule,{'Content-Type':'text/plain'},415)
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

test('actual demo-only engine exposes no copy action or endpoint access',{
  skip:!pw || !chrome || !assets, timeout:30000,
},async()=> {
 const {engine,base}=await launchBasic(false)
 const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try{
   const p=await browser.newPage()
   await p.goto(base+'/datasets')
   await p.locator('.s-demo-options button').first().click()
   await p.getByRole('region',{name:'所选数据集预览'}).waitFor()
   assert.equal(await p.locator('.csv-copy').count(),0)
   assert.equal((await p.request.post(base+'/api/studio/datasets/csv-copy',{data:{dataset_id:'csv-000000000000'}})).status(),403)
 }finally{await browser.close();engine.kill()}
})

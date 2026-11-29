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
test('Basic compares full-source signed offsets, checks real CSV line pairs and exports the selected evidence on desktop and iPhone',{
  skip:!pw || !chrome || !assets, timeout:60000,
},async()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const page=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000)
      const api=base+'/api/studio'
      async function upload(name,data){
        const response=await page.request.post(api+'/datasets/upload',{multipart:{file:{name,mimeType:'text/csv',buffer:Buffer.from(data)}}})
        assert.equal(response.status(),200)
        return response.json()
      }
      let rng=132214, t=820190771
      const x=Array.from({length:320},()=>{
        rng=(Math.imul(1664525,rng)+1013904223)>>>0
        return rng
      })
      const source=await upload('never-share.csv','time,velocity,pressure\n'+x.map((value,i)=>{
        if(i)t+=i===9?20:i===260?5:10
        return t+','+value+','+(i>=3?-3*x[i-3]:11+i)+(i===8?'\n':'')
      }).join('\n'))
      const noClock=await upload('without-clock.csv','a,b\n'+x.slice(0,30).map((value,i)=>value+','+i).join('\n'))
      assert.equal(source.preview.length,192)
      const row=id=>page.locator('[data-dataset-id="'+id+'"]')
      await page.goto(base+'/datasets')
      await row(source.id).click()
      const panel=page.locator('details.lag-inspector')
      await panel.getByText('检查两列的时间偏移',{exact:true}).click()
      const run=panel.getByRole('button',{name:'计算偏移关联'})
      await run.click()
      await panel.getByText(/320 行原数据/).waitFor()
      const zero=panel.getByRole('row',{name:/^0 行/})
      assert.match(await zero.innerText(),/320 \/ 320\s+0/)
      const positive=panel.getByRole('button',{name:'+3 行',exact:true})
      const detail=panel.getByRole('region',{name:'所选偏移的配对证据'})
      assert.match(await positive.locator('xpath=ancestor::tr').innerText(),/-1\.000\s+311 \/ 317\s+6/)
      await positive.click()
      await detail.getByRole('heading',{name:/偏移 \+3 行.*\+30 时间列单位/}).waitFor()
      await detail.getByText('CSV 第 8 行 → 第 12 行',{exact:true}).waitFor()
      const downloaded=page.waitForEvent('download')
      await detail.getByRole('button',{name:'下载所选偏移凭证 JSON'}).click()
      const file=await downloaded
      assert.equal(file.suggestedFilename(),'shuprophet-source-lag-evidence.json')
      const bytes=fs.readFileSync(await file.path(),'utf8'), evidence=JSON.parse(bytes)
      assert.equal(evidence.selected.shift,3)
      assert.equal(evidence.selected.r,-1)
      assert.equal(evidence.source_sha256,source.source_sha256)
      assert.deepEqual(evidence.selected.excluded_examples[0],{anchor_row:7,shifted_row:10,anchor_csv_line:8,shifted_csv_line:12})
      assert.equal(evidence.results.length,13)
      assert.ok(evidence.results.every(r=>!('included_examples' in r)))
      for(const never of ['never-share.csv','820190771',String(x[236]),source.id,'token'])assert.ok(!bytes.includes(never))
      await panel.getByLabel('配对口径').selectOption('same-anchors')
      await detail.waitFor({state:'hidden'})
      await run.click()
      await panel.getByText(/320 行原数据/).waitFor()
      assert.match(await zero.innerText(),/287 \/ 308\s+21/)
      await panel.getByLabel('基准变量 A').selectOption('pressure')
      assert.equal(await run.isEnabled(),false)
      await panel.getByLabel('偏移变量 B').selectOption('velocity')
      await panel.getByLabel('配对口径').selectOption('per-shift')
      await run.click()
      await panel.getByText(/320 行原数据/).waitFor()
      const minus=panel.getByRole('button',{name:'-3 行',exact:true})
      assert.match(await minus.locator('xpath=ancestor::tr').innerText(),/-1\.000\s+311 \/ 317\s+6/)
      await minus.click()
      await detail.getByRole('heading',{name:/偏移 -3 行.*-30 时间列单位/}).waitFor()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await row(noClock.id).click()
      await panel.locator('summary').click()
      await detail.waitFor({state:'hidden'})
      await run.click()
      await panel.getByText(/偏移不代表经过时间/).waitFor()
      assert.doesNotMatch(await detail.getByRole('heading',{level:3}).innerText(),/时间列单位/)
      const library=await (await page.request.get(api+'/datasets')).json()
      assert.equal(library.datasets.length,2)
      assert.equal(library.datasets.find(r=>r.id===source.id).source_csv_sha256,source.source_csv_sha256)
      const jobs=await (await page.request.get(api+'/jobs')).json()
      assert.deepEqual(jobs.jobs,[])
      const wrong=await page.request.post(api+'/datasets/lag-alignment',{data:{dataset_id:source.id,source_sha256:'wrong',columns:['velocity','pressure'],radius:6,policy:'per-shift'}})
      assert.equal(wrong.status(),400)
      assert.deepEqual(errors,[])
      await page.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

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
test('Basic identifies real CSV lines for sampling deviations and exports only diagnostic fields on desktop and iPhone',{
  skip:!pw || !chrome || !assets, timeout:60000,
},async()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
      const api=base+'/api/studio'
      const upload=async (name,csv)=>{
        const response=await p.request.post(api+'/datasets/upload',{multipart:{file:{name,mimeType:'text/csv',buffer:Buffer.from(csv)}}})
        assert.equal(response.status(),200)
        return await response.json()
      }
      let t=800815621
      const csv='time,private-measurement\n'+Array.from({length:40},(_,i)=>{
        if(i) t+=i===6?20:i===19?3:10
        return t+','+(938200451+i)+(i===5?'\n':'')
      }).join('\n')
      const main=await upload('private-asset.csv',csv)
      t=810451164
      const unstable=await upload('alternating.csv','time,x\n'+Array.from({length:40},(_,i)=>[(t+=1+i%3),i].join(',')).join('\n'))
      const noTime=await upload('no-clock.csv','x\n'+Array.from({length:40},(_,i)=>i).join('\n'))
      const unverified=await upload('text-clock.csv','time,x\n'+Array.from({length:40},(_,i)=>'earlier-'+i+','+i).join('\n'))
      const row=id=>p.locator('[data-dataset-id="'+id+'"]')
      await p.goto(base+'/datasets')
      await row(main.id).click()
      const panel=p.locator('details.sampling-inspector')
      await panel.locator('summary').click()
      await panel.getByText(/多数间隔：10 时间列单位。较长 1 个，较短 1 个/).waitFor()
      const table=panel.getByRole('table')
      await table.getByRole('rowheader',{name:'第 7 行 → 第 9 行'}).waitFor()
      await table.getByRole('rowheader',{name:'第 21 行 → 第 22 行'}).waitFor()
      await panel.getByLabel('筛选偏离').selectOption('shorter')
      assert.equal(await table.getByRole('rowheader').count(),1)
      assert.match(await table.innerText(),/-7/)
      const event=p.waitForEvent('download')
      await panel.getByRole('button',{name:'下载间隔检查 JSON'}).click()
      const stored=await event
      assert.equal(stored.suggestedFilename(),'shuprophet-csv-intervals.json')
      const bytes=fs.readFileSync(await stored.path(),'utf8')
      const report=JSON.parse(bytes)
      assert.deepEqual(report.locations.map(r=>r.direction),['longer','shorter'])
      assert.equal(report.locations[0].interval,'20')
      for(const needle of ['private-measurement','private-asset','800815621','938200451','token'])assert.ok(!bytes.includes(needle))
      await panel.getByLabel('筛选偏离').selectOption('all')
      await panel.getByLabel('查看顺序').selectOption('deviation')
      assert.match(await table.getByRole('rowheader').first().innerText(),/第 7 行/)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await row(unstable.id).click()
      await panel.locator('summary').click()
      await panel.getByText(/没有超过半数的间隔/).waitFor()
      assert.equal(await panel.getByRole('table').count(),0)
      for(const [id,msg] of [[noTime.id,/未找到时间列/],[unverified.id,/时间列未通过格式验证/]]){
        await row(id).click();await panel.locator('summary').click();await panel.getByText(msg).waitFor()
        assert.equal(await panel.getByRole('button').count(),0)
      }
      assert.deepEqual(errors,[]);await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

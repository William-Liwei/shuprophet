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
test('real same-name CSV profiles keep exact selections, column gaps and independent fingerprints', {
  skip: !pw || !chrome || !assets, timeout:60000,
}, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
      await p.goto(base+'/datasets')
      await p.getByRole('button',{name:'导入 CSV'}).waitFor()
      const contents=Array.from({length:40},(_,i)=>`${i},${100+i}`).join('\n')+'\n'
      const upload=header=>p.getByLabel('选择要导入的 CSV 文件').setInputFiles({name:'same.csv',mimeType:'text/csv',buffer:Buffer.from(header+'\n'+contents)})
      await upload('power,temp');await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      await upload('power,Temp');
      const review=p.getByRole('dialog',{name:'核对 CSV 导入'})
      await review.getByText('数值矩阵一致，原始字节不同',{exact:true}).waitFor()
      await review.getByRole('button',{name:'作为新文件保留'}).click()
      await p.getByText(/本机已上传 2 \/ 24/).waitFor()
      const active=(await (await p.request.get(base+'/api/studio/datasets')).json()).datasets
      await p.getByText('对照两份数据概况',{exact:true}).click()
      await p.getByLabel('对照数据集',{exact:true}).selectOption(active[0].id)
      const table=p.getByRole('table',{name:'严格按列名对齐的均值与分布范围'})
      await table.waitFor()
      assert.deepEqual(await table.getByRole('row').filter({hasText:'power'}).getByRole('cell').allTextContents(),
                       ['19.5','19.5','0','0 至 39 / 0 至 39'])
      await table.getByText('对照无此列',{exact:true}).waitFor()
      await table.getByText('当前无此列',{exact:true}).waitFor()
      const profile=p.locator('.s-profile-compare')
      assert.match(await profile.locator('dl').innerText(),/数值矩阵指纹\s+相同[\s\S]*原始 CSV 字节指纹\s+不同/)
      await profile.getByText(/不会对齐时间/).waitFor()
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

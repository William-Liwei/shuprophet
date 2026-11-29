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
test('real local import preserves identity, explains quota, and removes only confirmed unused uploads', {
  skip: !pw || !chrome || !assets, timeout:60000,
}, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try { for (const mobile of [false,true]) {
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const failures=[]
      p.on('pageerror',e=>failures.push(e.message))
      p.setDefaultTimeout(10000)
      await p.goto(base+'/datasets')
      const input=p.getByLabel('选择要导入的 CSV 文件')
      const upload=(name,offset=0)=>input.setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(
        'values\n'+Array.from({length:40},(_,i)=>String(i+offset)+'\n').join(''))})
      const library=async()=>await (await p.request.get(base+'/api/studio/datasets')).json()
      await p.getByText(/本机已上传 0 \/ 24/).waitFor()
      await upload('original.csv')
      await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      const original=(await library()).datasets[0]
      await upload('same-content-other-name.csv')
      const repeat=p.getByRole('dialog',{name:'核对 CSV 导入'})
      await repeat.getByText('字节完全一致',{exact:true}).waitFor()
      assert.equal(await repeat.getByRole('button',{name:'作为新文件保留'}).count(),0)
      await repeat.getByRole('button',{name:'打开已有记录'}).click()
      await p.getByText('已打开已有记录，没有导入新文件。',{exact:true}).waitFor()
      assert.equal((await library()).datasets[0].id, original.id)
      await upload('other.csv',5)
      await p.getByText(/本机已上传 2 \/ 24/).waitFor()
      const remove=p.getByRole('button',{name:'移除 other.csv'})
      await remove.click()
      const dialog=p.getByRole('dialog',{name:'移除本机导入'})
      await dialog.getByText(/磁盘上的原文件不会被删除/).waitFor()
      await dialog.getByRole('button',{name:'取消',exact:true}).click()
      assert.equal((await library()).datasets.length,2)
      await remove.click()
      await dialog.getByRole('button',{name:'确认移除'}).click()
      await p.getByText(/已从工作台移除「other.csv」/).waitFor()
      const reply=await p.request.post(base+'/api/studio/discover',{data:{dataset_id:original.id,window:8,stride:8}})
      assert.equal(reply.status(),202)
      await p.reload()
      await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      assert.equal(await p.getByRole('button',{name:'移除 original.csv'}).count(),0)
      const denied=await p.request.post(base+'/api/studio/datasets/remove',{data:{dataset_id:original.id}})
      assert.equal(denied.status(),409)
      assert.equal((await library()).datasets[0].id,original.id)
      assert.deepEqual(failures,[])
      await p.close()
    } finally {engine.kill()}
  }} finally {await browser.close()}
})

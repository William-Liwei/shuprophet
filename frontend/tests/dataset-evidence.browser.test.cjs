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
test('actual uploaded dataset proofs separate both hashes and download only the declared evidence fields', {
  skip: !pw || !chrome || !assets, timeout:60000,
}, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  const createHash=require('node:crypto').createHash
  try { for(const mobile of [false,true]) {
    const {engine,base}=await launchBasic()
    try{
      const p=await browser.newPage({...mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}},permissions:['clipboard-read','clipboard-write']})
      const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
      await p.goto(base+'/datasets')
      await p.getByRole('button',{name:'导入 CSV'}).waitFor()
      const data=Buffer.from('power,temp\n'+Array.from({length:40},(_,i)=>`${i+82716},${i+89216}\n`).join(''))
      const exact=createHash('sha256').update(data).digest('hex')
      await p.locator('input[type=file]').setInputFiles({name:'private-test.csv',mimeType:'text/csv',buffer:data})
      await p.getByText('数据来源凭证',{exact:true}).click()
      await p.getByText(exact,{exact:true}).waitFor()
      const [saved]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下载数据凭证 JSON'}).click()])
      const evidence=JSON.parse(fs.readFileSync(await saved.path(),'utf8'))
      assert.equal(evidence.source_csv_sha256,exact);assert.notEqual(evidence.source_sha256,exact)
      assert.deepEqual(evidence.columns,['power','temp']);assert.equal(evidence.rows,40)
      assert.ok(!JSON.stringify(evidence).includes('private-test.csv'))
      assert.ok(!JSON.stringify(evidence).includes('82716'))
      await p.getByRole('button',{name:'复制原始 CSV 字节指纹'}).click()
      await p.getByText('已复制原始 CSV 字节指纹。',{exact:true}).waitFor()
      assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),exact)
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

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
test('Basic workspace links identify a same-named upload exactly and never auto-switch or recover to the wrong dataset',{
  skip:!pw || !chrome || !assets, timeout:60000,
},async()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
      const file=(offset)=>({name:'matches.csv',mimeType:'text/csv',buffer:Buffer.from('x\n'+Array.from({length:40},(_,i)=>i+offset).join('\n')+'\n')})
      const api=base+'/api/studio'
      const upload=async offset=>(await(await p.request.post(api+'/datasets/upload',{multipart:{file:file(offset)}})).json()).id
      const a=await upload(0),b=await upload(100)
      const row=id=>p.locator('[data-dataset-id="'+id+'"]')
      const active=id=>p.waitForFunction(id=>document.querySelector('[data-dataset-id][aria-current=true]')?.dataset.datasetId===id,id)
      await p.goto(base+'/datasets?noise=not-copied')
      await row(b).click()
      await p.getByText('这份数据集的书签',{exact:true}).click()
      const link=await p.getByLabel('数据集书签地址').inputValue()
      assert.equal(link,base+'/datasets?asset='+b)
      await row(a).click()
      await p.goto(link)
      const section=p.getByRole('region',{name:'来自数据集书签'})
      await section.getByText(/准确匹配到本工作区的/).waitFor()
      await active(a)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await section.getByRole('button',{name:'关闭书签提示'}).click()
      await section.waitFor({state:'hidden'})
      await active(a)
      await p.goto(link)
      await section.getByRole('button',{name:'打开此数据集'}).click()
      await active(b)
      await p.waitForFunction(id=>document.activeElement?.dataset.datasetId===id,b)
      await p.goto(base+'/datasets?asset='+a)
      await section.getByRole('button',{name:'用此数据进入结构发现'}).click()
      await p.waitForURL('**/discover')
      assert.equal(await p.locator('form select').first().inputValue(),a)
      await p.goto(base+'/datasets?asset='+b)
      await section.getByRole('button',{name:'打开此数据集'}).waitFor()
      const removed=await p.request.post(api+'/datasets/remove',{data:{dataset_id:b}})
      assert.equal(removed.status(),200)
      await section.getByRole('button',{name:'打开此数据集'}).click()
      await section.getByText(/找不到这条记录/).waitFor()
      await active(a)
      await p.goto(base+'/datasets?asset='+a+'&asset=equipment')
      await section.getByText(/需要唯一的有效数据集标识/).waitFor()
      assert.equal(await section.getByRole('button',{name:'打开此数据集'}).count(),0)
      await active(a)
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

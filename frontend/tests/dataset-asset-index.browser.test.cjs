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

test('dataset finder matches exact CSV fingerprints and keeps active selection on desktop and mobile', {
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
      const upload=(header,len)=>p.getByLabel('选择要导入的 CSV 文件').setInputFiles({name:'same.csv',mimeType:'text/csv',
        buffer:Buffer.from(header+'\n'+Array.from({length:len},(_,i)=>`${i},${100+i}`).join('\n')+'\n')})
      await upload('power,temp',40);await p.getByText(/本机已上传 1 \/ 24/).waitFor()
      await upload('power,humidity',56);
      const review=p.getByRole('dialog',{name:'核对 CSV 导入'})
      await review.getByText('仅同名，数值矩阵不同',{exact:true}).waitFor()
      await review.getByRole('button',{name:'作为新文件保留'}).click()
      await p.getByText(/本机已上传 2 \/ 24/).waitFor()
      await p.locator('.s-demo-options button').first().click()
      await p.getByRole('status').filter({hasText:'显示 3 / 3'}).waitFor()
      const records=(await (await p.request.get(base+'/api/studio/datasets')).json()).datasets
      const small=records.find(d=>d.rows===40)
      const search=p.getByRole('textbox',{name:'搜索数据集'})
      const source=p.getByRole('combobox',{name:'数据集来源'})
      const rows=p.locator('.s-table').first().getByRole('row')
      const original=small.source_csv_sha256
      assert.match(original,/^[0-9a-f]{64}$/)
      await search.fill(original.slice(0,12).toUpperCase())
      await p.getByRole('status').filter({hasText:'显示 1 / 3'}).waitFor()
      const target=p.locator(`[data-dataset-id="${small.id}"]`)
      assert.equal(await target.count(),1)
      assert.equal(await target.getAttribute('aria-current'),null)
      await p.getByRole('button',{name:'显示当前数据集'}).click()
      await p.getByRole('status').filter({hasText:'显示 3 / 3'}).waitFor()
      assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-current')),'true')
      await source.selectOption('upload')
      await search.fill(' ＨＵＭＩＤ ')
      await p.getByRole('status').filter({hasText:'显示 1 / 3'}).waitFor()
      assert.match(await rows.nth(1).innerText(), /56 行/)
      await source.selectOption('demo')
      await p.getByText('没有匹配的数据集',{exact:true}).waitFor()
      await p.getByRole('button',{name:'重置查找条件'}).click()
      await source.selectOption('upload')
      await p.getByRole('combobox',{name:'数据集排序'}).selectOption('rows')
      assert.match(await rows.nth(1).innerText(), /56 行/)
      assert.match(await rows.nth(2).innerText(), /40 行/)
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

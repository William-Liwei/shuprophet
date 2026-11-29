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

test('actual Basic working set reorders and compares exact data without switching context, then exposes removed originals',{
 skip:!pw||!chrome||!assets,timeout:60000
},async()=>{
 const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try {for(const mobile of [false,true]){
  const {engine,base}=await launchBasic()
  try{
   const page=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}})
   page.setDefaultTimeout(12000)
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   const put=async (header,len,offset)=>{
     const csv=header+'\n'+Array.from({length:len},(_,i)=>[i,i+offset].join(',')).join('\n')+'\n'
     const r=await page.request.post(base+'/api/studio/datasets/upload',{multipart:{file:{name:'same.csv',mimeType:'text/csv',buffer:Buffer.from(csv)}}})
     assert.equal(r.status(),200);return (await r.json()).id
   }
   const a=await put('power,temperature',40,100), b=await put('power,humidity',56,200)
   await page.goto(base+'/datasets')
   await page.locator('.s-demo-options button').first().click()
   await page.getByRole('status').filter({hasText:'显示 3 / 3'}).waitFor()
   const active=await page.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id')
   assert.equal(active,'energy')
   const target=id=>page.getByRole('row').filter({has:page.locator('[data-dataset-id="'+id+'"]')})
   for(const id of [a,b])await target(id).getByRole('button',{name:'加入清单 same.csv'}).click()
   const panel=page.locator('details.working-set')
   await panel.locator(':scope > summary').click()
   const rows=panel.getByRole('list',{name:'数据对照清单'}).getByRole('listitem')
   await rows.nth(1).getByRole('button',{name:'上移清单项 2'}).click()
   assert.ok((await rows.first().innerText()).includes(b))
   const filter=page.getByRole('textbox',{name:'搜索数据集'})
   await filter.fill('不存在的来源')
   await page.getByText('没有匹配的数据集',{exact:true}).waitFor()
   await panel.getByRole('button',{name:'定位 '+a,exact:true}).click()
   assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-dataset-id')),a)
   const left=panel.getByRole('combobox',{name:'清单基准数据'}),right=panel.getByRole('combobox',{name:'清单对照数据'})
   await left.selectOption(a);await right.selectOption(b)
   const cmp=panel.getByRole('region',{name:'清单两份数据对照'})
   await cmp.getByText('基准 same.csv · 40 行 / 对照 same.csv · 56 行',{exact:true}).waitFor()
   const power=cmp.getByRole('row').filter({hasText:'power'})
   assert.equal(await power.getByRole('cell').last().innerText(),'8')
   assert.equal(await cmp.getByRole('row').filter({hasText:'temperature'}).getByText('无此列').count(),1)
   await panel.getByRole('button',{name:'交换对照方向'}).click()
   assert.equal(await power.getByRole('cell').last().innerText(),'-8')
   assert.equal(await page.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id'),active)
   await page.reload()
   await panel.locator(':scope > summary').click()
   await rows.first().getByText(new RegExp(b)).waitFor()
   assert.equal(await page.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id'),active)
   assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('studio-basic-dataset-working-set-v1')).map(x=>Object.keys(x).sort())),[['evidence','id'],['evidence','id']])
   const gone=await page.request.post(base+'/api/studio/datasets/remove',{data:{dataset_id:b}})
   assert.equal(gone.status(),200)
   await page.reload()
   await panel.locator(':scope > summary').click()
   await rows.first().getByText('找不到原记录',{exact:true}).waitFor()
   assert.equal(await rows.first().getByRole('button',{name:/定位/}).count(),0)
   assert.ok((await rows.nth(1).innerText()).includes(a))
   await rows.first().getByRole('button',{name:'移出清单项 1'}).click()
   assert.equal(await rows.count(),1)
   assert.equal(await target(a).count(),1)
   assert.equal(await page.locator('[data-dataset-id][aria-current=true]').getAttribute('data-dataset-id'),active)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   await page.goto(base+'/')
   if(mobile) await page.getByRole('button',{name:'展开导航'}).click()
   await page.getByRole('button',{name:'连接设置',exact:true}).click()
   const dialog=page.getByRole('dialog',{name:'工作区连接'})
   await dialog.getByLabel('工作区访问令牌').fill('local-test-workspace-change')
   await dialog.getByRole('button',{name:'保存并连接'}).click()
   await dialog.waitFor({state:'hidden'})
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('studio-basic-dataset-working-set-v1')),null)
   await page.goto(base+'/datasets')
   await panel.locator(':scope > summary').click()
   await panel.getByText('清单还没有数据集。',{exact:true}).waitFor()
   assert.deepEqual(errors,[])
   await page.close()
  }finally{engine.kill()}
 }}finally{await browser.close()}
})

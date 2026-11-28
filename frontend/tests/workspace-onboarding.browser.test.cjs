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
test('real Basic engine onboarding: scenario, deduplication, exact report, platform help and mobile navigation', {
  skip: !pw || !chrome || !assets, timeout:60000,
}, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try { for (const mobile of [false,true]) {
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[], posts=[]
      p.on('pageerror',e=>errors.push(e.message))
      p.on('request',r=>{if(r.method()==='POST' && r.url().includes('/api/studio/')) posts.push(new URL(r.url()).pathname)})
      p.setDefaultTimeout(8000)
      await p.goto(base+'/')
      const scenario=p.getByRole('combobox',{name:'选择演示场景'})
      await scenario.selectOption('equipment')
      await p.getByText(/设备传感器 · 模拟数据/).waitFor()
      await p.getByRole('button',{name:'开启交互演示'}).click()
      await p.waitForURL('**/discover')
      assert.deepEqual(posts,['/api/studio/datasets/demo','/api/studio/discover'])
      const discovery=(await (await p.request.get(base+'/api/studio/jobs')).json()).jobs[0]
      assert.equal(discovery.config.dataset_id,'equipment')
      await p.getByText(/独立留出窗口/).first().waitFor()
      await p.goto(base+'/')
      await scenario.selectOption('equipment')
      await p.getByRole('button',{name:'继续已有演示'}).click()
      await p.waitForURL('**/discover')
      assert.deepEqual(posts,['/api/studio/datasets/demo','/api/studio/discover'])

      // The fixture submits two actual Basic generations from one known demo source.
      const from=discovery.id
      const response1=await p.request.post(base+'/api/studio/generate',{data:{discovery_id:from,count:8,seed:5}})
      const response2=await p.request.post(base+'/api/studio/generate',{data:{discovery_id:from,count:8,seed:6}})
      assert.equal(response1.status(),202)
      assert.equal(response2.status(),202)
      const earliest=await response1.json(), latest=await response2.json()
      await p.goto(base+'/')
      await p.getByRole('link',{name:/全部记录/}).waitFor()
      assert.equal(await p.getByRole('link',{name:/全部记录/}).getAttribute('href'),'/experiments')
      const namedReport=p.getByRole('button',{name:new RegExp(earliest.id.slice(0,8))})
      await namedReport.click()
      await p.waitForURL('**/evaluate?job='+earliest.id)
      assert.notEqual(new URL(p.url()).searchParams.get('job'),latest.id)
      await p.goto(base+'/')
      await p.getByRole('button',{name:'打开质量报告'}).click()
      await p.waitForURL('**/evaluate?job='+latest.id)
      if(mobile) {
        await p.getByRole('button',{name:'展开导航'}).click()
        await p.getByRole('dialog',{name:'工作区导航'}).getByRole('link',{name:'连接与帮助'}).click()
        assert.equal(await p.locator('.s-body').evaluate(e=>e.inert),false)
      } else {
        await p.getByRole('link',{name:'连接与帮助'}).click()
      }
      await p.waitForURL('**/help')
      await p.getByRole('heading',{name:'鼠先知引擎-基础版已连接'}).waitFor()
      await p.getByRole('region',{name:'在自己的电脑上运行'}).getByRole('combobox',{name:'系统'}).selectOption('windows')
      await p.getByText('py -3 scripts/start_local.py',{exact:true}).waitFor()
      await p.getByText('终端提示 8080 端口已经占用',{exact:true}).click()
      await p.getByText('py -3 scripts/start_local.py --port 8081',{exact:true}).waitFor()
      const jump=p.getByRole('button',{name:'快捷导航'})
      if(mobile) await jump.tap(); else await p.keyboard.press('Control+k')
      const palette=p.getByRole('dialog',{name:'快捷导航'})
      const quickSearch=palette.getByRole('combobox',{name:'搜索工作区页面'})
      await quickSearch.waitFor()
      assert.equal(await p.locator('.s-body').evaluate(e=>e.inert),true)
      await quickSearch.fill('not-a-destination')
      await p.getByText(/没有匹配页面/).waitFor()
      await quickSearch.fill('历史')
      await palette.getByRole('option',{name:/实验记录/}).waitFor()
      await quickSearch.press('ArrowDown')
      assert.equal(await palette.getByRole('option',{name:/实验记录/}).getAttribute('aria-selected'),'true')
      await quickSearch.press('Enter')
      await p.waitForURL('**/experiments')
      assert.equal(await p.locator('main').evaluate(e=>document.activeElement===e),true)
      await jump.click()
      await quickSearch.waitFor()
      await quickSearch.press('Escape')
      await p.getByRole('dialog',{name:'快捷导航'}).waitFor({state:'hidden'})
      await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='快捷导航')
      await jump.click()
      await p.getByRole('button',{name:'管理常用页面'}).click()
      await p.waitForURL('**/help#workspace-pins')
      const pins=p.getByRole('region',{name:'固定常用页面'})
      await pins.getByRole('combobox',{name:'选择要固定的页面'}).selectOption('/evaluate')
      await pins.getByRole('button',{name:'固定页面',exact:true}).click()
      await pins.getByRole('combobox',{name:'选择要固定的页面'}).selectOption('/experiments')
      await pins.getByRole('button',{name:'固定页面',exact:true}).click()
      await pins.getByRole('button',{name:'上移 实验记录'}).click()
      assert.equal(await pins.getByRole('link',{name:'实验记录'}).evaluate(e=>e===document.activeElement),true)
      assert.deepEqual(await pins.getByRole('listitem').getByRole('link').allTextContents(),['实验记录','质量评估'])
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('shu-workspace-pins-v1'))),['/experiments','/evaluate'])
      await p.reload()
      assert.deepEqual(await pins.getByRole('listitem').getByRole('link').allTextContents(),['实验记录','质量评估'])
      if(mobile) await p.getByRole('button',{name:'展开导航'}).click()
      const rail=p.getByRole('navigation',{name:'常用页面'})
      assert.deepEqual(await rail.getByRole('link').allTextContents(),['实验记录','质量评估'])
      if(mobile) await p.getByRole('button',{name:'关闭导航'}).click()
      await jump.click()
      assert.match(await palette.getByRole('option').first().textContent(),/实验记录已固定/)
      await p.getByRole('combobox',{name:'搜索工作区页面'}).press('Escape')
      await p.getByRole('dialog',{name:'快捷导航'}).waitFor({state:'hidden'})
      await pins.getByRole('button',{name:'移除 实验记录'}).click()
      assert.deepEqual(await pins.getByRole('listitem').getByRole('link').allTextContents(),['质量评估'])
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }} finally {await browser.close()}
})

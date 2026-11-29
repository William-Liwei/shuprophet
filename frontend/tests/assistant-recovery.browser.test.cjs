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


test('assistant preserves dataset drafts and recovers only explicitly retried exact prompts', {
  skip: !pw || !chrome || !assets, timeout:60000,
}, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {for(const mobile of [false,true]){
    const {engine,base}=await launchBasic()
    try {
      const p=await browser.newPage(mobile ? pw.devices['iPhone 13'] : {viewport:{width:1440,height:900}})
      const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
      await p.goto(base+'/datasets')
      await p.locator('.s-demo-options button').first().click()
      await p.getByRole('status').filter({hasText:'显示 1 / 1'}).waitFor()
      await p.locator('.s-demo-options button').nth(1).click()
      await p.getByRole('status').filter({hasText:'显示 2 / 2'}).waitFor()
      await p.goto(base+'/assistant')
      const question=p.getByRole('textbox',{name:'向鼠先知助手提问'})
      const dataset=p.getByRole('combobox',{name:'当前数据集'})
      const send=p.getByRole('button',{name:'发送',exact:true})
      await p.getByText(/当前引擎未启用模型对话。仍可使用/).waitFor()
      await p.getByRole('link',{name:/检查连接与工作区/}).waitFor()
      await p.getByRole('link',{name:/前往数据资产/}).waitFor()
      await question.fill('未发送的 A 草稿')
      assert.equal(await send.isDisabled(),true)
      const a=await dataset.inputValue(), b=(await dataset.locator('option').evaluateAll(rows=>rows.map(row=>row.value))).find(id=>id!==a)
      await dataset.selectOption(b)
      assert.equal(await question.inputValue(),'')
      await question.fill('未发送的 B 草稿')
      await dataset.selectOption(a)
      assert.equal(await question.inputValue(),'未发送的 A 草稿')
      assert.equal(await p.evaluate(()=>JSON.stringify(sessionStorage).includes('未发送的')),false)
      // Only the public Basic engine runs. Mock its capability and the assistant response,
      // not the UI, and capture every request and its context.
      await p.route('**/api/studio/capabilities',async route=>{
        const response=await route.fetch(), data=await response.json()
        await route.fulfill({response,json:{...data,assistant:{configured:true,mode:'llm'}}})
      })
      const requests=[]
      let held, release
      await p.route('**/api/studio/assistant',async route=>{
        const req=route.request().postDataJSON(); requests.push(req)
        if(requests.length===1){
          await route.fulfill({status:503,json:{code:'llm_timeout'}})
        }else if (requests.length===3){
          await new Promise(resolve=>{release=resolve;held=true})
          try {await route.fulfill({json:{message:'应忽略的旧回复',answer_source:'llm'}})}catch{}
        }else{
          await route.fulfill({json:{message:'完成回复 '+requests.length,answer_source:'llm'}})
        }
      })
      await p.reload()
      await p.getByText('LLM 对话已配置',{exact:true}).waitFor()
      assert.equal(await question.inputValue(),'')
      await question.fill('精确重试 A')
      await send.click()
      const retry=p.getByRole('button',{name:'重试上一个问题'})
      await retry.waitFor()
      await retry.click()
      await p.getByText('完成回复 2',{exact:true}).waitFor()
      assert.equal(await p.getByText('精确重试 A',{exact:true}).count(),1)
      assert.equal(await p.getByText('模型响应超时。原有对话仍在，可以稍后重试。',{exact:true}).count(),0)
      assert.deepEqual(requests[0],requests[1]);assert.equal(requests[1].dataset_id,a)
      await question.fill('重新加载后继续 A')
      await send.click()
      await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem('studio-llm-conversation-v1')).some(row=>row.delivery==='pending'))
      while(!held) await new Promise(resolve=>setTimeout(resolve,10))
      // A new page render must not auto-send to the model.
      await p.reload({waitUntil:'domcontentloaded'})
      release()
      await retry.waitFor()
      assert.equal(requests.length,3)
      assert.equal(await p.getByText('应忽略的旧回复',{exact:true}).count(),0)
      await dataset.selectOption(b)
      assert.equal(await retry.count(),0)
      await dataset.selectOption(a)
      await retry.click()
      await p.getByText('完成回复 4',{exact:true}).waitFor()
      assert.equal(await p.getByText('重新加载后继续 A',{exact:true}).count(),1)
      assert.deepEqual(requests[3],requests[2])
      assert.deepEqual(requests[3].history.map(row=>row.content),['精确重试 A','完成回复 2'])
      assert.deepEqual(errors,[])
      await p.close()
    }finally{engine.kill()}
  }}finally{await browser.close()}
})

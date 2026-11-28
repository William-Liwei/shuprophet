const test = require('node:test'), assert = require('node:assert/strict')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
let pw
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { pw = require(id); break } catch {} }
const chrome = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].find(x => x && fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const mimes={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'}
const oldSource = { id: 'structure-archive', kind: 'discover', status: 'completed', config: { dataset_id: 'alpha', window: 48, columns: ['x'] }, result: { train_windows: 58, holdout_windows: 12 } }
const oldRun = { id: 'generation-archive', kind: 'generate', status: 'completed', config: { discovery_id: oldSource.id, count: 8, target: null }, result: { columns: ['x'], evaluation: { wasserstein_mean: 0 } } }
const alpha = { id: 'alpha', name: '能源样本甲', source: 'demo' }, beta = { id: 'beta', name: '设备样本乙', source: 'demo' }, fresh={id:'new',name:'新空间丙',source:'demo'}
const queued = { id:'current-queue', kind:'discover', status:'queued', config:{ dataset_id:'beta' } }
// The exact-ID lookup is not part of the recent endpoint. Saturate that window
// with newer terminal records to catch eviction before review/export.
const recent=Array.from({length:150},(_,i)=>({
  id:'recent-'+i,kind:'discover',status:i%2?'failed':'completed',created:'2026-11-28T09:00:00Z',
  config:{dataset_id:'beta'},
}))
const zip=Buffer.from([80,75,5,6,...Array(18).fill(0)])
test('desktop and touch: exact historical lineage, safe download, assistant context isolation and workspace access change', {
 skip: !pw || !chrome || !fs.existsSync(path.join(dist,'index.html')), timeout: 60000,
}, async () => {
 let requests=[], badZip=false
 const server=http.createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost'),route=url.pathname
  if (route.startsWith('/api/studio/')) {
   const endpoint=route.slice('/api/studio'.length),token=req.headers['x-studio-token']
   const send=(code, body)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body))
   if(!['workspace-one','workspace-two'].includes(token)) return send(401,{error:'需要令牌'})
   if(endpoint==='/capabilities')return send(200,{engine:token==='workspace-one'?'basic':undefined,assistant:{configured:true}})
   if(endpoint==='/datasets')return send(200,{datasets:token==='workspace-one'?[alpha,beta]:[fresh],demos:[]})
   if(endpoint==='/jobs')return send(200,{jobs:token==='workspace-one'?[queued,...recent]:[]})
   if(endpoint==='/assistant'){
    let raw='';for await(const part of req)raw+=part
    const body=JSON.parse(raw);requests.push(body)
    await new Promise(r=>setTimeout(r,450))
    return send(200,{message:'只属于 '+body.dataset_id,answer_source:'llm',evidence:[{id:'e1',label:'实验'}],actions:[{to:'/experiments',label:'实验记录'}]})
   }
   if(token==='workspace-one'){
    if(endpoint==='/jobs/'+oldRun.id)return send(200,oldRun)
    if(endpoint==='/jobs/'+oldSource.id)return send(200,{job:oldSource})
    if(endpoint==='/jobs/'+oldRun.id+'/export')return res.writeHead(200,{'Content-Type':'application/zip'}).end(badZip?Buffer.from('<html>offline</html>'):zip)
   }
   return send(404,{error:'No fixture'})
  }
  const file=path.resolve(dist,route.startsWith('/assets/')||route==='/logo.png'?'.'+route:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file))return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':mimes[path.extname(file)]||'application/octet-stream'})
  fs.createReadStream(file).pipe(res)
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try { for(const mobile of [false,true]){
  badZip=false;requests=[]
  const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1400,height:950}}), errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000)
  await p.addInitScript(()=>{if(!sessionStorage.getItem('fixture-loaded')){sessionStorage.setItem('fixture-loaded','1');sessionStorage.setItem('studio-access-token','workspace-one')}})
  await p.goto(origin+'/experiments?job='+oldRun.id)
  const brand=p.locator(mobile ? '.s-mobile-brand img' : '.s-brand img')
  await brand.waitFor()
  await p.waitForFunction(selector => document.querySelector(selector)?.naturalWidth === 1328, mobile ? '.s-mobile-brand img' : '.s-brand img')
  assert.equal(new URL(await brand.getAttribute('src'), origin).pathname, '/logo.png')
  assert.equal(new URL(await p.locator('link[rel=icon]').getAttribute('href'), origin).pathname, '/logo.png')
  assert.ok(await p.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth))
  const detail=p.getByRole('region',{name:'实验详情'})
  await detail.getByRole('button',{name:'查看质量报告'}).waitFor()
  await detail.getByText(alpha.name,{exact:true}).waitFor()
  assert.equal(await detail.getByRole('link',{name:/structure-archive/}).count(),1)
  await p.getByLabel('实验类型').selectOption('generate')
  assert.match(await p.getByRole('region',{name:'实验索引'}).innerText(),/1 条匹配/)
  await detail.getByRole('button',{name:'查看质量报告'}).click()
  await p.waitForURL(new RegExp('/evaluate\\?job='+oldRun.id))
  await p.getByText('58 / 12',{exact:true}).waitFor()
  const button=p.getByRole('button',{name:'导出数据与报告'})
  const [download]=await Promise.all([p.waitForEvent('download'),button.click()])
  assert.equal(download.suggestedFilename(),'shuprophet-'+oldRun.id+'.zip')
  badZip=true;await button.click();await p.getByRole('alert').getByText('引擎没有返回有效的 ZIP 数据包。请稍后重试。').waitFor()
  await p.goto(origin+'/assistant');const selector=p.getByRole('combobox',{name:'当前数据集',exact:true}), text=p.getByLabel('向鼠先知助手提问')
  await p.getByText('LLM 对话已配置').waitFor();await selector.selectOption('alpha')
  await text.fill('仅在能源样本提问')
  await text.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true})))
  assert.equal(requests.length,0)
  const thinking=p.waitForResponse(r=>r.url().endsWith('/api/studio/assistant'))
  await p.getByRole('button',{name:'发送',exact:true}).click();await selector.selectOption('beta')
  await thinking
  assert.equal(requests[0].dataset_id,'alpha')
  assert.equal(await p.getByText('只属于 alpha',{exact:true}).count(),0)
  await selector.selectOption('alpha');await p.getByText('只属于 alpha',{exact:true}).waitFor()
  const menu=p.getByRole('button',{name:'展开导航'})
  if(mobile){
   await menu.click()
   const drawer=p.getByRole('dialog',{name:'工作区导航'})
   const close=drawer.getByRole('button',{name:'关闭导航'})
   const last=drawer.getByRole('link',{name:'连接与帮助'})
   assert.equal(await drawer.getAttribute('aria-modal'),'true')
   assert.equal(await p.locator('.s-body').evaluate(el=>el.inert),true)
   assert.equal(await p.evaluate(()=>document.body.style.overflow),'hidden')
   await close.focus();await p.keyboard.press('Shift+Tab')
   assert.equal(await last.evaluate(el=>document.activeElement===el),true)
   await p.keyboard.press('Tab')
   assert.equal(await close.evaluate(el=>document.activeElement===el),true)
   await p.keyboard.press('Escape');assert.equal(await menu.getAttribute('aria-expanded'),'false')
   assert.equal(await menu.evaluate(el=>document.activeElement===el),true)
   await menu.click()
  }
  await p.getByText('鼠先知引擎-基础版',{exact:true}).waitFor()
  await p.getByRole('button',{name:'连接设置'}).click()
  const tokenInput=p.getByPlaceholder('输入访问令牌')
  await tokenInput.fill('unsaved-test-value')
  await p.getByRole('button',{name:'显示令牌'}).click()
  assert.equal(await tokenInput.getAttribute('type'),'text')
  await p.getByRole('button',{name:'取消',exact:true}).click()
  await p.getByRole('dialog',{name:'工作区连接'}).waitFor({state:'hidden'})
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('studio-access-token')),'workspace-one')
  if(mobile) await menu.click()
  await p.getByRole('button',{name:'连接设置'}).click()
  assert.equal(await tokenInput.inputValue(),'workspace-one')
  assert.equal(await tokenInput.getAttribute('type'),'password')
  await tokenInput.fill('wrong-fixture-value')
  await p.getByRole('button',{name:'保存并连接'}).click()
  await p.getByText('此工作区未接受这个令牌。请确认令牌和目标工作区。',{exact:true}).waitFor()
  await tokenInput.fill('workspace-two')
  await p.getByRole('button',{name:'保存并连接'}).click()
  await selector.getByRole('option',{name:fresh.name}).waitFor({state:'attached'})
  assert.equal(await p.getByText('只属于 alpha',{exact:true}).count(),0)
  assert.equal(await p.getByText('鼠先知引擎-私有版',{exact:true}).count(),0)
  assert.match(await p.locator('.s-local-state').textContent(), /引擎已连接/)
  await p.getByRole('dialog',{name:'工作区连接'}).waitFor({state:'hidden'})
  if (mobile && await menu.isVisible()) await menu.click()
  await p.getByRole('navigation',{name:'主要导航'}).getByRole('link',{name:/实验记录/}).click()
  await p.getByPlaceholder('粘贴实验编号').fill(oldRun.id)
  await p.getByRole('button',{name:'打开记录'}).click()
  await p.getByText('没有找到此实验，或当前工作区无法访问。',{exact:true}).waitFor()
  assert.equal(await p.getByRole('button',{name:'下载本次数据包'}).count(),0)
  assert.deepEqual(errors,[])
  await p.close()
 }} finally { await browser.close();await new Promise(r=>server.close(r)) }
})

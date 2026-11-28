// Production build first. Set SHUPROPHET_CHROMIUM if outside the cloud fixture.
const test = require('node:test'), assert = require('node:assert/strict')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
let engine
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { engine = require(id); break } catch {} }
const browserPath = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].filter(Boolean).find(x => fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' }
const source = { id: 'original-structure', kind: 'discover', status: 'completed', config: { dataset_id: 'series', columns: ['temp'] } }
const version = '鼠先知引擎-基础版'
const job = (id, config, metric, extra = {}) => ({ id, kind: 'generate', status: 'completed', engine: version,
 config: { dataset_id: 'series', discovery_id: source.id, target: null, count: 96, seed: 0, strength: .08, ...config },
 result: { columns: ['temp'], evaluation: { wasserstein_mean: metric } }, ...extra })
const latest = job('unrelated-newest', { discovery_id: 'unrelated-source' }, 7)
const a = job('archive-base', {}, 0)
const b = job('recent-mode-zero', { target: 0 }, .125)
const denied = job('restricted-record', {}, 400)
const deferred = job('slow-archive', {}, .9)
const dataset = { id: 'series', name: '比较样例数据' }

test('exact archived pairs, incompatible/404 refusal, stale response guard, sharing and swap in desktop and mobile', {
 skip: !engine || !browserPath || !fs.existsSync(path.join(dist, 'index.html')), timeout: 40000,
}, async () => {
 const gets = []
 let deferredAccepted
 const deferredRequested = new Promise(resolve => { deferredAccepted = resolve })
 const server = http.createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname
  if (route.startsWith('/api/studio/')) {
   const api = route.slice('/api/studio'.length)
   const key = api.replace(/^\/jobs\//, '')
   gets.push(api)
   if (key === 'slow-archive') {
    deferredAccepted()
    await new Promise(resolve => setTimeout(resolve, 750))
   }
   const payload = ({ '/datasets': { datasets: [dataset] }, '/jobs': { jobs: [latest, b] }, '/capabilities': { engine: 'basic' } })[api]
    ?? [a, b, source, latest, deferred].find(row => row.id === key)
   res.writeHead(payload ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload || { error: 'Not found' }))
   return
  }
  const file = path.resolve(dist, route.startsWith('/assets/') || route === '/logo.png' ? '.' + route : 'index.html')
  if (!file.startsWith(dist+'/') || !fs.existsSync(file)) { res.writeHead(404).end(); return }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
 const origin = 'http://127.0.0.1:'+server.address().port
 const runtime = await engine.chromium.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await runtime.newPage({ permissions: ['clipboard-read','clipboard-write'] }), errors = []
  page.on('pageerror', e => errors.push(e.message))
  const panel = page.getByRole('region', { name: '生成实验对照' })
  await page.goto(origin + '/experiments?job='+a.id)
  const detail = page.getByRole('region', { name: '实验详情' })
  await detail.getByRole('button', { name: '设为对照基线 A' }).click()
  assert.equal(await panel.getByLabel('基线实验 A').inputValue(), a.id)
  await page.waitForFunction(id => Array.from(document.querySelectorAll('#comparison-same-source option')).some(item=>item.value===id), b.id)
  assert.deepEqual(await panel.locator('#comparison-same-source option').evaluateAll(rows => rows.map(el=>el.value)), [b.id])
  await panel.getByLabel('对照实验 B').fill(b.id)
  await panel.getByRole('button', { name: '查看对照' }).click()
  await panel.getByText('仅一项已记录的设置不同：覆盖目标。需要重复试跑，不能据此判定收益。').waitFor()
  const metrics = panel.getByRole('table', { name: '报告指标' })
  const first = metrics.getByRole('row').filter({ hasText: 'Wasserstein' })
  assert.deepEqual(await first.getByRole('cell').allTextContents(), ['0','0.125','+0.125'])
  assert.equal(await panel.getByRole('link', {name:'查看 A 的质量报告'}).getAttribute('href'), '/evaluate?job='+a.id)
  assert.equal(await panel.getByRole('link', {name:'查看 B 的质量报告'}).getAttribute('href'), '/evaluate?job='+b.id)
  assert.ok(gets.includes('/jobs/'+a.id)); assert.ok(gets.includes('/jobs/'+source.id))
  assert.deepEqual(await metrics.getByRole('row').filter({ hasText: '时间依赖差异' }).getByRole('cell').allTextContents(), ['未提供','未提供','不计算'])
  await panel.getByRole('button', { name: '复制对照链接' }).click()
  await panel.getByText('对照链接已复制；收件人仍需当前工作区权限。').waitFor()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  assert.equal(clipboard, origin+'/experiments?compareA='+a.id+'&compareB='+b.id)
  await panel.getByText('保存对照证据',{exact:true}).click()
  const [reportJson]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'下载对照 JSON'}).click()])
  const saved=JSON.parse(fs.readFileSync(await reportJson.path(),'utf8'))
  assert.deepEqual([saved.left,saved.right,saved.discovery_id],[a.id,b.id,source.id])
  assert.deepEqual(saved.metrics.find(row=>row.key==='wasserstein_mean'),{key:'wasserstein_mean',a:0,b:.125,delta:.125})
  assert.deepEqual(saved.metrics.find(row=>row.key==='acf_mae'),{key:'acf_mae',a:null,b:null,delta:null})
  const [reportHtml]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'下载离线对照报告'}).click()])
  const offline=fs.readFileSync(await reportHtml.path(),'utf8')
  assert.match(offline, /archive-base/);assert.match(offline, /original-structure/);assert.doesNotMatch(offline, /<script|https?:|unrelated-newest/)
  await panel.getByText('查看要复制的内容',{exact:true}).click()
  const pre=await panel.getByLabel('对照摘要预览').inputValue()
  await panel.getByRole('button',{name:'复制对照摘要'}).click()
  await panel.getByText('可复制摘要已保存到剪贴板。').waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),pre)
  await panel.getByRole('button', { name: '交换 A / B' }).click()
  await first.getByRole('cell', { name: '-0.125', exact: true }).waitFor()

  await panel.getByLabel('对照实验 B').fill(denied.id)
  await panel.getByRole('button', { name: '查看对照' }).click()
  await panel.getByText('找不到链接中的实验，或当前工作区无权限；不会用其他记录代替。').waitFor()
  assert.equal(await panel.getByRole('table').count(), 0)
  assert.equal(await panel.getByText('保存对照证据',{exact:true}).count(), 0)
  await panel.getByLabel('对照实验 B').fill(latest.id)
  await panel.getByRole('button', { name: '查看对照' }).click()
  await panel.getByText('两次实验不来自同一结构实验，不能把不同留出基准的指标直接对照。').waitFor()
  assert.equal(await panel.getByRole('table').count(), 0)
  await panel.getByLabel('对照实验 B').fill(deferred.id)
  await panel.getByRole('button', { name: '查看对照' }).click()
  await deferredRequested
  await panel.getByLabel('对照实验 B').fill(a.id)
  await panel.getByRole('button', { name: '查看对照' }).click()
  await first.getByRole('cell', { name: '-0.125', exact: true }).waitFor()
  await new Promise(resolve => setTimeout(resolve, 800))
  assert.deepEqual(await first.getByRole('cell').allTextContents(), ['0.125','0','-0.125'])
  assert.deepEqual(errors, [])

  const mobile = await runtime.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
  const mobilePanel = mobile.getByRole('region', { name: '生成实验对照' })
  await mobile.goto(clipboard)
  await mobilePanel.getByRole('table', { name: '生成配方' }).waitFor()
  assert.equal(await mobilePanel.getByLabel('基线实验 A').inputValue(), a.id)
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
  await mobilePanel.getByRole('link', { name: '关闭对照' }).click()
  await mobile.getByRole('button', { name: '对照生成实验' }).waitFor()
 } finally { await runtime.close(); await new Promise(resolve => server.close(resolve)) }
})

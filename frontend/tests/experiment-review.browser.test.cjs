// With a production frontend build: SHUPROPHET_CHROMIUM=/path/to/chromium node --test tests/experiment-review.browser.test.cjs
const test = require('node:test'), assert = require('node:assert/strict')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
let engine
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { engine = require(id); break } catch {} }
const browserPath = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].filter(Boolean).find(x => fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }
const data = [{ id: 'data-1', name: '公开接口测试数据', source: 'demo' }]
const job = (id, kind, config, result, extra = {}) => ({ id, kind, config: { dataset_id: 'data-1', ...config }, result, status: 'completed', created: '2025-08-01T12:00:00Z', ...extra })
const d1 = job('structure-original', 'discover', { window: 24, columns: ['temperature'] }, { train_windows: 54, holdout_windows: 12, clusters: [{ id: 0, name: '源模式', share: .1 }] })
const d2 = job('structure-recent', 'discover', { window: 32, columns: ['temperature'] }, { train_windows: 30, holdout_windows: 4, clusters: [{ id: 0, name: '最新模式', share: .8 }] })
const evidence = {
 columns: ['temperature'], preview: { real: [[[0], [2]]], synthetic: [[[1], [null]]] }, sampling: {},
 evaluation: { wasserstein_mean: 0, spectral_js_distance: 'corrupt', utility: null,
   histograms: [{ centers: [0, 1], real: [0, 1], synthetic: [.25, .75] }], acf: { real: [[0], [null]], synthetic: [[0], [1]] } },
}
const old = job('generation-old', 'generate', { discovery_id: d1.id, count: 24, target: 0 }, evidence)
const recent = job('generation-latest', 'generate', { discovery_id: d2.id, count: 56, target: null }, { columns: [], evaluation: { wasserstein_mean: 2.5 } })
test('production browser keeps source-bound recipe and report/export exact, and exposes keyboard chart values', {
 skip: !engine || !browserPath || !fs.existsSync(path.join(dist, 'index.html')), timeout: 30000,
}, async () => {
 const exports = [], submitted = []
 const server = http.createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname
  if (route.startsWith('/api/studio/')) {
   const api = route.slice('/api/studio'.length)
   if (api.endsWith('/export')) {
    exports.push(api);res.writeHead(200, { 'Content-Type': 'application/zip' }).end(Buffer.from([80, 75, 5, 6, ...Array(18).fill(0)]));return
   }
   if (api === '/generate') {
    let body = '';for await (const piece of req) body += piece;submitted.push(JSON.parse(body))
    res.writeHead(202, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...old, id: 'generation-new', status: 'queued' }));return
   }
   const payload = { '/datasets': { datasets: data, demos: [] }, '/jobs': { jobs: [recent, old, d2, d1] }, '/capabilities': {} }[api]
   res.writeHead(payload ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload || { error: 'No fixture' }));return
  }
  const file = path.resolve(dist, route.startsWith('/assets/') ? '.' + route : 'index.html')
  if (!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
 const origin = 'http://127.0.0.1:'+server.address().port
 const runtime = await engine.chromium.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await runtime.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + '/generate?target=0')
  const choose = page.getByLabel('目标覆盖')
  await choose.waitFor()
  assert.equal(await choose.inputValue(),'0')
  await page.getByLabel('源结构实验').selectOption(d1.id)
  assert.equal(await choose.inputValue(), 'all')
  assert.match(await page.getByRole('status').filter({ hasText: '结构实验已更换' }).textContent(), /重新选择/)
  const count = page.getByLabel('生成窗口数'), submit = page.getByRole('button', { name: '生成并验证数据' })
  await count.fill('7');assert.equal(await submit.isDisabled(), true)
  await count.fill('24');await choose.selectOption('0')
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/studio/generate')), submit.click()])
  assert.equal(submitted[0].target,0);assert.equal(submitted[0].discovery_id,d1.id)
  await page.goto(origin + '/evaluate?job='+old.id)
  await page.getByText('这份报告比较了什么？').waitFor()
  assert.ok((await page.locator('main').innerText()).includes('54 / 12'))
  assert.match(await page.locator('.s-metric-grid article').first().innerText(), /\b0\b/)
  assert.match(await page.locator('.s-metric-grid article').nth(2).innerText(), /未提供/)
  const disclosure = page.getByText('查看数据表').first()
  await disclosure.focus();await page.keyboard.press('Enter')
  assert.match(await page.getByRole('table', { name: '数值分布：留出集与合成数据' }).innerText(), /0\.25/)
  const [download] = await Promise.all([page.waitForEvent('download'),
    page.getByRole('button', { name: '导出数据与报告' }).click()])
  assert.equal(download.suggestedFilename(), 'shuprophet-'+old.id+'.zip')
  assert.ok(exports.includes('/jobs/'+old.id+'/export'));assert.ok(!exports.includes('/jobs/'+recent.id+'/export'))
  await page.goto(origin + '/evaluate?job=not-listed')
  await page.getByText('找不到此生成实验').waitFor()
  assert.equal(await page.getByRole('button', { name: '导出数据与报告' }).count(),0)
  assert.deepEqual(errors,[])
 } finally { await runtime.close();await new Promise(resolve => server.close(resolve)) }
})

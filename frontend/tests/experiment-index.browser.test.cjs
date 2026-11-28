// Production build first. SHUPROPHET_CHROMIUM can override the local executable.
const test = require('node:test'), assert = require('node:assert/strict')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
let engine
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { engine = require(id); break } catch {} }
const browserPath = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].filter(Boolean).find(x => fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' }
const record = (id, kind, status, config, created) => ({ id, kind, status, config, created })
const source = record('structure-a', 'discover', 'completed', { dataset_id:'dataset-a' },'2025-01-01')
const recent = record('latest-1','generate','completed',{ discovery_id:source.id },'2025-09-01')
const old = record('oldest-2','generate','completed',{ discovery_id:source.id },'2025-02-01')
const running = record('live-3','generate','running',{ discovery_id:source.id },'2025-04-01')
const cross = record('cross-1','generate','completed',{ discovery_id:'structure-b', dataset_id:'dataset-b' },'2025-06-01')
const data = [{ id:'dataset-a',name:'北站 温度' },{ id:'dataset-b',name:'南站 电力' }]

test('real index composes keywords, exposes exact source scope and preserves independent sorting', {
 skip: !engine || !browserPath || !fs.existsSync(path.join(dist,'index.html')), timeout:25000,
}, async()=>{
 const server=http.createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname
  if(route.startsWith('/api/studio/')){
   const api=route.slice('/api/studio'.length)
   const body=({'/datasets':{datasets:data},'/capabilities':{},'/jobs':{jobs:[recent,old,running,cross,source]}})[api]
   res.writeHead(body?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(body||{error:'Not found'}));return
  }
  const file=path.resolve(dist,route.startsWith('/assets/')||route==='/logo.png'?'.'+route:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const chrome=await engine.chromium.launch({executablePath:browserPath,headless:true,args:['--no-sandbox']})
 try{
  const page=await chrome.newPage()
  const panel=page.getByRole('region',{name:'实验索引'}), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/experiments')
  await panel.getByText('已显示 5 / 5 条匹配记录').waitFor()
  const search=panel.getByRole('searchbox',{name:'搜索编号或数据集'})
  await search.fill('北站  ＯＬＤＥＳＴ-２')
  await panel.getByText('已显示 1 / 1 条匹配记录').waitFor()
  await panel.getByRole('link',{name:/oldest-2/}).click()
  const detail=page.getByRole('region',{name:'实验详情'})
  await detail.getByRole('button',{name:'查找同源生成记录'}).click()
  await page.waitForURL(origin+'/experiments?source='+source.id)
  await panel.getByText('已显示 3 / 3 条匹配记录').waitFor()
  assert.equal(await panel.getByRole('link',{name:/cross-1/}).count(),0)
  assert.equal(await panel.getByRole('link',{name:'structure-a',exact:true}).getAttribute('href'),'/experiments?source=structure-a&job=structure-a')
  const ids=()=>panel.locator('.s-experiment-list li > a > span:first-child small:first-of-type').allTextContents()
  assert.deepEqual(await ids(),[recent.id,running.id,old.id])
  await panel.getByLabel('排序').selectOption('oldest')
  assert.deepEqual(await ids(),[old.id,running.id,recent.id])
  await panel.getByLabel('排序').selectOption('active')
  assert.deepEqual(await ids(),[running.id,recent.id,old.id])
  await page.reload()
  await panel.getByText('已显示 3 / 3 条匹配记录').waitFor()
  await panel.getByRole('button',{name:'移除来源筛选'}).click()
  await panel.getByText('已显示 5 / 5 条匹配记录').waitFor()
  await search.fill('不存在')
  await panel.getByText('没有匹配的记录，试试清空筛选。').waitFor()
  await panel.getByRole('button',{name:'清空筛选'}).click()
  await panel.getByText('已显示 5 / 5 条匹配记录').waitFor()
  assert.deepEqual(errors,[])
 }finally{await chrome.close();await new Promise(resolve=>server.close(resolve))}
})

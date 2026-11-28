const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
let playwright
for(const candidate of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']) {try{playwright=require(candidate);break}catch{}}
const executablePath=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'}
const origin='https://shu-fixture.example.test'
test('actual shell keeps browser-offline and engine state separate, serializes retry, and copies only the safe report',{
 skip:!playwright||!executablePath||!fs.existsSync(path.join(dist,'index.html')),timeout:35000,
},async()=>{
 const browser=await playwright.chromium.launch({executablePath,args:['--no-sandbox']})
 try{
  const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']})
  const p=await context.newPage(), errors=[]
  let calls=0, backend='basic'
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>sessionStorage.setItem('studio-access-token','fixture-private-token'))
  await p.route(origin+'/**',async route=>{
   const pathname=new URL(route.request().url()).pathname
   if(pathname.startsWith('/api/studio/')){
    calls++
    await new Promise(r=>setTimeout(r,130))
    const body=pathname.endsWith('/capabilities')?{engine:backend}:pathname.endsWith('/datasets')?{datasets:[{id:'fixture-detached',name:'fixture-private-csv'}],demos:[]}:{jobs:[]}
    return route.fulfill({json:body})
   }
   const name=pathname.startsWith('/assets/')||pathname==='/logo.png'?pathname.slice(1):'index.html'
   const file=path.resolve(dist,name)
   if(!file.startsWith(dist+'/')||!fs.existsSync(file)) return route.fulfill({status:404,body:''})
   await route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'})
  })
  await p.goto(origin+'/help')
  await p.getByRole('heading',{name:'鼠先知引擎-基础版已连接'}).waitFor()
  assert.equal(calls,3)
  await p.evaluate(()=>window.dispatchEvent(new Event('offline')))
  await p.getByRole('heading',{name:'浏览器报告离线'}).waitFor()
  assert.equal(await p.getByRole('button',{name:'刷新工作区'}).isDisabled(),true)
  assert.equal(await p.getByRole('button',{name:'检查连接'}).isDisabled(),true)
  assert.equal(calls,3)
  await p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await p.getByRole('heading',{name:'浏览器恢复可联网状态'}).waitFor()
  assert.equal(calls,3)
  backend='unrecognized-fixture-value'
  await p.getByRole('button',{name:'重新检查工作区'}).click()
  assert.equal(await p.getByRole('button',{name:'刷新工作区'}).isDisabled(),true)
  await p.getByRole('heading',{name:'引擎已连接',exact:true}).waitFor()
  assert.equal(calls,6)
  await p.getByRole('button',{name:'复制连接报告'}).click()
  await p.getByText('已复制连接报告。',{exact:true}).waitFor()
  const report=await p.evaluate(()=>navigator.clipboard.readText())
  assert.match(report,/对?最近完成的连接检查（UTC）：\d{4}-\d{2}-\d{2}T/)
  assert.match(report,/访问方式：非回环地址/)
  assert.doesNotMatch(report,/fixture|https:|令牌/)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

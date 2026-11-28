const test=require('node:test'),assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
let engine
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{engine=require(id);break}catch{}}
const chromium=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].filter(Boolean).find(x=>fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}
const source={id:'nav-source',kind:'discover',status:'completed',config:{dataset_id:'data-a',window:24,columns:['甲通道','乙通道']},
 result:{train_windows:20,holdout_windows:4}}
const old={id:'report-to-pin',kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
 config:{dataset_id:'data-a',discovery_id:source.id,count:24,target:null},
 result:{columns:source.config.columns,evaluation:{
  histograms:[{centers:[0,1],real:[.25,.75],synthetic:[.5,.5]},{centers:[30,31],real:[.25,.75],synthetic:[.5,.5]}],
  acf:{real:[[1,null]],synthetic:[[1,1]]},privacy:{exact_duplicate_rate:0},
 }}}
const newer={...old,id:'new-unrelated',result:{columns:['别处变量'],evaluation:{utility:{augmented_mae:99}}}}

test('report navigation displays evidence statuses and deep links preserve exact job/variable plus keyboard focus', {
 skip:!engine||!chromium||!fs.existsSync(path.join(dist,'index.html')),timeout:28000,
},async()=>{
 const reads=[]
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname.startsWith('/api/studio/')){
   const api=pathname.slice('/api/studio'.length);reads.push(api)
   const content=({'/datasets':{datasets:[{id:'data-a',name:'实验 A'}]},'/capabilities':{engine:'basic'},
    '/jobs':{jobs:[newer,source]},['/jobs/'+old.id]:old})[api]
   res.writeHead(content?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(content||{error:'not found'}));return
  }
  const file=path.resolve(dist,pathname.startsWith('/assets/')||pathname==='/logo.png'?'.'+pathname:'index.html')
  if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await engine.chromium.launch({executablePath:chromium,headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:860},isMobile:true,hasTouch:true}),errors=[]
  page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/evaluate?job='+old.id)
  const nav=page.getByRole('navigation',{name:'质量报告证据导航'}),coordinate=nav.getByRole('link',{name:/分布与时间结构/})
  await coordinate.getByText('当前变量 2 / 3 类图有配对值').waitFor()
  await nav.getByText(/基础版未评估/).waitFor()
  await nav.getByText(/1 项复制诊断，不代表隐私评估/).waitFor()
  const choose=page.getByLabel('评估变量')
  await choose.selectOption('1')
  await page.waitForURL(origin+'/evaluate?job='+old.id+'&channel=1')
  assert.equal(await coordinate.getAttribute('href'),'/evaluate?job='+old.id+'&channel=1#quality-coordinates')
  await coordinate.getByText('当前变量 1 / 3 类图有配对值').waitFor()
  await coordinate.focus();await page.keyboard.press('Enter')
  const expected=origin+'/evaluate?job='+old.id+'&channel=1#quality-coordinates'
  await page.waitForURL(expected)
  await page.waitForFunction(()=>document.activeElement?.id==='quality-coordinates')
  assert.equal(await coordinate.getAttribute('aria-current'),'location')
  await page.reload()
  await page.waitForFunction(()=>document.activeElement?.id==='quality-coordinates')
  assert.equal(await choose.inputValue(),'1')
  const hist=page.getByRole('region',{name:'数值分布'})
  await hist.locator('summary').click()
  assert.deepEqual(await hist.getByRole('rowheader').allTextContents(),['30','31'])
  assert.ok(reads.filter(item=>item==='/jobs/'+old.id).length>=2)
  await page.getByRole('link',{name:'返回证据导航'}).click()
  await page.waitForFunction(()=>document.activeElement?.id==='quality-navigation')
  await page.goto(origin+'/evaluate?job='+old.id+'&channel=99#quality-coordinates')
  await page.getByText(/指定的变量未记录或无效/).waitFor()
  assert.equal(await choose.inputValue(),'0')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})

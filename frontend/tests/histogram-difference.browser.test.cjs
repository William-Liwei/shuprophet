const test=require('node:test'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
let pw
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
async function launch(){
  const main=['from pathlib import Path','from http.server import ThreadingHTTPServer','import basic_engine as e,sys',
    'e.D=Path(sys.argv[1])','with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True);server.serve_forever()'].join('\n')
  const child=spawn('python3',['-c',main,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','ignore']})
  try{
    const port=await new Promise((resolve,reject)=>{
      const t=setTimeout(()=>reject(Error('No local Basic port')),5000)
      child.once('error',e=>{clearTimeout(t);reject(e)})
      child.once('exit',code=>{clearTimeout(t);reject(Error('Basic exited '+code))})
      child.stdout.once('data',raw=>{clearTimeout(t);resolve(Number(raw.toString().trim()))})
    })
    assert.ok(Number.isInteger(port)&&port>0)
    return {child,base:'http://127.0.0.1:'+port}
  }catch(err){child.kill();throw err}
}
test('the measured Basic bins show correctly signed discrepancies and isolate direction by variable on mobile', {
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
 const {child,base}=await launch()
 let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  const page=await browser.newPage(pw.devices['iPhone 13']),errors=[]
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000)
  async function post(route,data,status){
    const response=await page.request.post(base+'/api/studio/'+route,{data})
    assert.equal(response.status(),status,await response.text())
    return response.json()
  }
  await post('datasets/demo',{demo:'energy'},200)
  const source=await post('discover',{dataset_id:'energy',window:24,stride:24},202)
  const job=await post('generate',{discovery_id:source.id,count:8,seed:123},202)
  const hist=job.result.evaluation.histograms[0]
  const sum=array=>array.reduce((a,b)=>a+b,0)
  const delta=hist.synthetic.map((n,i)=>n/sum(hist.synthetic)-hist.real[i]/sum(hist.real))
  const peak=delta.indexOf(Math.max(...delta)), minimum=delta.indexOf(Math.min(...delta))
  assert.notEqual(peak,minimum)
  const toShown=n=>Number((n*100).toFixed(2))
  await page.goto(base+'/evaluate?job='+job.id+'&channel=0#quality-coordinates')
  const section=page.getByRole('region',{name:'数值分布'})
  const open=section.getByText('定位分布差异',{exact:true})
  await open.focus();await page.keyboard.press('Enter')
  await section.getByText('分箱差异量：'+toShown(sum(delta.map(Math.abs))/2)+'%',{exact:true}).waitFor()
  const filter=section.getByLabel('差值筛选')
  const table=section.getByRole('table',{name:'分箱占比与差值（合成 − 留出）'})
  assert.equal(await table.getByRole('rowheader').count(),12)
  await filter.selectOption('gain')
  let first=table.getByRole('row').nth(1)
  assert.ok(Math.abs(Number(await first.getByRole('rowheader').textContent())-hist.centers[peak])<.002)
  assert.equal(await first.getByRole('cell').last().textContent(),'+'+toShown(delta[peak]))
  if(process.env.SHUPROPHET_DIFF_SCREENSHOT) await section.locator('.difference-panel').screenshot({path:process.env.SHUPROPHET_DIFF_SCREENSHOT})
  await filter.selectOption('loss')
  assert.ok(Math.abs(Number(await first.getByRole('rowheader').textContent())-hist.centers[minimum])<.002)
  assert.equal(await first.getByRole('cell').last().textContent(),'−'+toShown(Math.abs(delta[minimum])))
  await page.getByLabel('评估变量').selectOption('1')
  assert.equal(await filter.inputValue(),'all')
  assert.equal(await table.getByRole('rowheader').count(),12)
  assert.ok(!(await table.getByRole('rowheader').allTextContents()).some(label=>Number(label)>35))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  await page.route('**/api/studio/jobs',async route=>{
    const got=await route.fetch(), json=await got.json()
    const bad=json.jobs.find(row=>row.id===job.id)
    bad.result.evaluation.histograms[0].synthetic=Array(12).fill(.02)
    bad.result.evaluation.histograms[1].synthetic[3]=null
    await route.fulfill({response:got,json})
  })
  await page.goto(base+'/evaluate?job='+job.id+'&channel=0#quality-coordinates')
  await open.click()
  await section.getByText(/分箱总占比不是约 100%/).waitFor()
  assert.equal(await table.count(),0)
  await page.getByLabel('评估变量').selectOption('1')
  await section.getByText(/缺少 12 个完整的同位置分箱/).waitFor()
  assert.deepEqual(errors,[])
 }finally{await browser?.close();child.kill()}
})

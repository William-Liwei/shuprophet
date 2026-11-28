const test=require('node:test'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
let pw
for(const handle of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(handle);break}catch{}}
const executablePath=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
async function startFixture(){
 const script=[
  'from pathlib import Path','from http.server import ThreadingHTTPServer',
  'import basic_engine as engine, sys','engine.D=Path(sys.argv[1]);engine.ALLOW_UPLOAD=True',
  'with ThreadingHTTPServer(("127.0.0.1",0),engine.H) as srv:',
  ' print(srv.server_port,flush=True);srv.serve_forever()',
 ].join('\n')
 const child=spawn(process.env.SHUPROPHET_PYTHON||'python3',['-c',script,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','ignore']})
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(new Error('Basic fixture startup timed out'))},5000)
  const done=fn=>v=>{clearTimeout(timer);fn(v)}
  child.once('error',done(reject));child.once('exit',done(code=>reject(new Error('Basic fixture exited '+code))))
  child.stdout.once('data',done(bytes=>resolve(Number(bytes.toString().trim()))))
 })
 return {child,url:'http://127.0.0.1:'+port}
}
const prefs={kind:'shuprophet-workspace-preferences',version:1,settings:{density:'compact',motion:'reduce',shortcut:'none'},pins:['/experiments','/datasets']}
const file=value=>({name:'prefs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
test('desktop/iPhone: portable preference preview, sanitized missing-page recovery, and focus-safe history',{
 skip:!pw||!executablePath||!fs.existsSync(path.join(dist,'index.html')),timeout:80000,
},async()=>{
 const browser=await pw.chromium.launch({executablePath,args:['--no-sandbox']})
 try{for(const mobile of [false,true]){
  const {child,url}=await startFixture()
  try{
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}})
   const errors=[]
   p.on('pageerror',error=>errors.push(error.message))
   await p.addInitScript(()=>{sessionStorage.setItem('studio-access-token','fixture-token-never-export')})
   p.setDefaultTimeout(8000)
   await p.goto(url+'/help#workspace-preferences')
   await p.getByText('备份或迁移工作台偏好',{exact:true}).click()
   const chooser=p.getByLabel('选择偏好 JSON')
   await chooser.setInputFiles(file({...prefs,apiToken:'fixture-invalid-secret'}))
   await p.getByRole('alert').getByText(/不是鼠先知偏好文件/).waitFor()
   await chooser.setInputFiles(file(prefs))
   const preview=p.getByRole('region',{name:'导入预览'})
   await preview.getByText('实验记录 → 数据集',{exact:true}).waitFor()
   assert.equal(await preview.getByText('将更改',{exact:true}).count(),4)
   assert.equal(await p.locator('.studio-shell').getAttribute('data-density'),'comfortable')
   await preview.getByRole('button',{name:'取消导入'}).click()
   assert.equal(await p.locator('.studio-shell').getAttribute('data-density'),'comfortable')
   await chooser.setInputFiles(file(prefs))
   await preview.getByRole('button',{name:'应用这些偏好'}).click()
   await p.getByText('偏好已应用并保存到此浏览器。',{exact:true}).waitFor()
   assert.equal(await p.locator('.studio-shell').getAttribute('data-density'),'compact')
   assert.equal(await p.evaluate(()=>sessionStorage.getItem('studio-access-token')),'fixture-token-never-export')
   await chooser.setInputFiles(file(prefs))
   assert.equal(await preview.getByRole('button',{name:'应用这些偏好'}).isDisabled(),true)
   await preview.getByRole('button',{name:'取消导入'}).click()
   const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下载偏好 JSON'}).click()])
   const raw=fs.readFileSync(await download.path(),'utf8')
   assert.deepEqual(JSON.parse(raw),prefs)
   assert.doesNotMatch(raw,/fixture|token|https?:|\?/)
   await p.reload()
   await p.waitForFunction(()=>document.querySelector('.studio-shell')?.dataset.motion==='reduced')
   assert.equal(await p.locator('.studio-shell').getAttribute('data-density'),'compact')

   await p.goto(url+'/discvoer?job=private-query-never-display')
   await p.getByRole('heading',{name:'找不到这个工作台页面'}).waitFor()
   await p.waitForFunction(()=>document.activeElement.textContent==='找不到这个工作台页面')
   assert.equal(new URL(p.url()).pathname,'/discvoer')
   assert.doesNotMatch(await p.locator('main').innerText(),/private-query-never-display|discvoer/)
   assert.equal(await p.getByRole('list',{name:'可能匹配的页面'}).getByRole('link',{name:'结构发现'}).getAttribute('href'),'/discover')
   await p.getByRole('button',{name:'搜索工作区页面'}).click()
   const palette=p.getByRole('dialog',{name:'快捷导航'})
   await palette.getByRole('combobox',{name:'搜索工作区页面'}).fill('结构发现')
   await palette.getByRole('combobox',{name:'搜索工作区页面'}).press('Enter')
   await p.waitForURL('**/discover')
   await p.goto(url+'/agent')
   await p.waitForURL('**/assistant')

   await p.goto(url+'/help')
   await p.evaluate(()=>window.scrollTo({top:410,behavior:'instant'}))
   await p.waitForFunction(()=>window.scrollY>=400)
   if(mobile)await p.getByRole('button',{name:'展开导航'}).click()
   const dataLink=p.getByRole('navigation',{name:'主要导航'}).getByRole('link',{name:/数据集/})
   const savedViewport=await p.evaluate(()=>window.scrollY)
   await dataLink.press('Enter')
   await p.waitForURL('**/datasets')
   await p.waitForFunction(()=>document.activeElement.id==='main-content')
   assert.equal(await p.locator('main').getAttribute('aria-label'),'数据集')
   await p.goBack({waitUntil:'commit'})
   await p.waitForURL('**/help')
   try { await p.waitForFunction(y=>Math.abs(window.scrollY-y)<15,savedViewport) } catch(error) {
     throw new Error('history position lost '+JSON.stringify(await p.evaluate(()=>({y:window.scrollY,state:history.state})))+' expected='+savedViewport+' mobile='+mobile,{cause:error})
   }

   const response=await p.request.post(url+'/api/studio/datasets/demo',{data:{demo:'energy'}})
   assert.equal(response.status(),200)
   const discovered=await p.request.post(url+'/api/studio/discover',{data:{dataset_id:'energy',window:48,stride:48,seed:42,columns:['负载 kW','气温 °C']}})
   assert.equal(discovered.status(),202)
   const {id}=await discovered.json()
   for(let seed=0;seed<16;seed++) {
    const result=await p.request.post(url+'/api/studio/generate',{data:{discovery_id:id,count:8,seed}})
    assert.equal(result.status(),202)
   }
   await p.goto(url+'/experiments?source='+id)
   const removeSource=p.getByRole('button',{name:'移除来源筛选'})
   await removeSource.waitFor()
   await p.waitForFunction(()=>document.documentElement.scrollHeight>=innerHeight+220)
   await p.evaluate(()=>window.scrollTo({top:160,behavior:'instant'}))
   await p.waitForFunction(()=>window.scrollY>=150)
   await removeSource.press('Enter')
   await p.waitForURL('**/experiments')
   // Once the chip is removed, a nonzero view remains where the controls were.
   await p.waitForFunction(()=>window.scrollY>=100)
   assert.deepEqual(errors,[])
   await p.close()
  }finally{child.kill()}
 }}finally{await browser.close()}
})

const test=require('node:test'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
let pw
for(const handle of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(handle);break}catch{}}
const executablePath=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
async function startFixture(){
 const source=[
  'from pathlib import Path',
  'from http.server import ThreadingHTTPServer',
  'import basic_engine as engine, sys',
  'engine.D=Path(sys.argv[1]);engine.ALLOW_UPLOAD=True',
  'with ThreadingHTTPServer(("127.0.0.1",0),engine.H) as srv:',
  ' print(srv.server_port,flush=True);srv.serve_forever()',
 ].join('\n')
 const child=spawn(process.env.SHUPROPHET_PYTHON||'python3',['-c',source,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','ignore']})
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(new Error('Basic fixture startup timed out'))},5000)
  const done=fn=>value=>{clearTimeout(timer);fn(value)}
  child.once('error',done(reject))
  child.once('exit',done(code=>reject(new Error('Basic fixture exited '+code))))
  child.stdout.once('data',done(bytes=>resolve(Number(bytes.toString().trim()))))
 })
 return {child,url:'http://127.0.0.1:'+port}
}
const selectBy=(p,name)=>p.getByRole('combobox',{name:new RegExp(name)})
const status=(p,attr,value)=>p.waitForFunction(([k,v])=>document.querySelector('.studio-shell').getAttribute(k)===v,[attr,value])
test('actual desktop/iPhone Studio honors saved view and shortcut settings and opens exact contextual guides',{
 skip:!pw||!executablePath||!fs.existsSync(path.join(dist,'index.html')),timeout:60000,
},async()=>{
 const browser=await pw.chromium.launch({executablePath,args:['--no-sandbox']})
 try{for(const mobile of [false,true]){
  const {child,url}=await startFixture()
  try{
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}})
   const errors=[]
   p.on('pageerror',error=>errors.push(error.message))
   p.setDefaultTimeout(8000)
   const response=await p.request.post(url+'/api/studio/datasets/demo',{data:{demo:'energy'}})
   assert.equal(response.status(),200)
   await p.goto(url+'/datasets')
   const cell=p.locator('main .s-table td').first()
   await cell.waitFor()
   const spacing=await cell.evaluate(el=>parseInt(getComputedStyle(el).paddingTop))
   await p.goto(url+'/help#workspace-preferences')
   const pref=p.getByRole('region',{name:'工作台偏好'})
   await pref.waitFor()
   await selectBy(p,'桌面显示密度').selectOption('compact')
   await selectBy(p,'动画偏好').selectOption('reduce')
   await status(p,'data-density','compact')
   await status(p,'data-motion','reduced')
   await p.goto(url+'/datasets')
   await status(p,'data-density','compact')
   await p.locator('main [data-chart-motion=reduced]').first().waitFor()
   const compact=await cell.evaluate(el=>parseInt(getComputedStyle(el).paddingTop))
   if(mobile) assert.equal(compact,spacing)
   else assert.ok(compact<spacing,`compact desktop spacing unchanged: ${compact}/${spacing}`)
   await p.goto(url+'/help')
   let shortcut=selectBy(p,'快捷导航键'), jump=p.getByRole('button',{name:'快捷导航'})
   await shortcut.selectOption('alternate')
   assert.equal(await jump.getAttribute('aria-keyshortcuts'),'Alt+/')
   const palette=p.getByRole('dialog',{name:'快捷导航'})
   if(!mobile){
    await shortcut.focus()
    await p.keyboard.press('Alt+/')
    assert.equal(await palette.isVisible(),false,'editing must not trigger quick jump')
    await p.locator('main').focus()
    await p.keyboard.press('Control+k')
    assert.equal(await palette.isVisible(),false,'previous key must not trigger')
    await p.keyboard.press('Alt+/')
    await palette.waitFor()
    await palette.getByRole('combobox',{name:'搜索工作区页面'}).press('Escape')
    await palette.waitFor({state:'hidden'})
   }
   await shortcut.selectOption('none')
   assert.equal(await jump.getAttribute('aria-keyshortcuts'),null)
   await jump.click()
   await palette.waitFor()
   await palette.getByRole('combobox',{name:'搜索工作区页面'}).press('Escape')
   await palette.waitFor({state:'hidden'})
   await p.emulateMedia({reducedMotion:'reduce'})
   await p.getByRole('button',{name:'恢复界面默认'}).click()
   await status(p,'data-density','comfortable')
   await status(p,'data-motion','reduced')
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('shu-workspace-view-v1'))),{density:'comfortable',motion:'system',shortcut:'default'})
   await p.emulateMedia({reducedMotion:'no-preference'})
   await status(p,'data-motion','normal')

   await p.goto(url+'/evaluate?job=never-transfer-private-fixture')
   if(mobile) await p.getByRole('button',{name:'展开导航'}).click()
   await p.getByRole('link',{name:'查看本页帮助',exact:true}).click()
   await p.waitForURL('**/help#workflow-evaluate')
   assert.equal(new URL(p.url()).search,'')
   await p.getByRole('heading',{name:'验证差异，再决定是否复用'}).waitFor()
   await p.waitForFunction(()=>document.activeElement.id==='workflow-evaluate')
   await selectBy(p,'查看页面指南').selectOption('generate')
   await p.waitForURL('**/help#workflow-generate')
   await p.getByRole('heading',{name:'从指定结构实验生成候选'}).waitFor()
   await p.getByRole('link',{name:'返回数据生成'}).click()
   await p.waitForURL('**/generate')
   assert.deepEqual(errors,[])
   await p.close()
  }finally{child.kill()}
 }}finally{await browser.close()}
})

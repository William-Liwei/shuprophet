const test=require('node:test'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
let pw
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const dist=path.resolve(__dirname,'../dist')
async function launch(){
  const main=['from pathlib import Path','from http.server import ThreadingHTTPServer','import basic_engine as e,sys',
    'e.D=Path(sys.argv[1]);e.ALLOW_UPLOAD=True','with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True);server.serve_forever()'].join('\n')
  const child=spawn('python3',['-c',main,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','ignore']})
  try {
    const port=await new Promise((resolve,reject)=>{
      const t=setTimeout(()=>reject(new Error('No local Basic port')),5000)
      child.once('error',e=>{clearTimeout(t);reject(e)})
      child.once('exit',code=>{clearTimeout(t);reject(new Error('Basic exited '+code))})
      child.stdout.once('data',raw=>{clearTimeout(t);resolve(Number(raw.toString().trim()))})
    })
    assert.ok(Number.isInteger(port)&&port>0)
    return {child,base:'http://127.0.0.1:'+port}
  }catch(err){child.kill();throw err}
}
test('Basic discovery preflight shows what late rows are missed and prefill never submits on its own',{
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
  const {child,base}=await launch()
  let browser
  try{
    browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
    const page=await browser.newPage(pw.devices['iPhone 13'])
    page.setDefaultTimeout(12000)
    const payload='time,measurement\n'+Array.from({length:20000},(_,i)=>[i,(i<18000?50:125)+(i%24)/10].join(',')).join('\n')+'\n'
    const uploaded=await page.request.post(base+'/api/studio/datasets/upload',{multipart:{file:{name:'late-regime.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
    assert.equal(uploaded.status(),200)
    let submits=0
    page.on('request',req=>{ if(req.method()==='POST'&&req.url().endsWith('/discover')) submits++ })
    await page.goto(base+'/datasets')
    await page.getByRole('row').filter({hasText:'late-regime.csv'}).getByRole('button',{name:'探索',exact:false}).click()
    await page.waitForURL('**/discover')
    const stride=page.getByLabel('窗口步长'),area=page.getByRole('region',{name:'运行前：窗口覆盖范围'})
    await stride.fill('1')
    await area.getByText(/留出：分析 180 \/ 3953.*227 \/ 4000.*16001–16227/).waitFor()
    await area.getByRole('button',{name:'填入步长 89（不运行）'}).click()
    assert.equal(await stride.inputValue(),'89')
    assert.equal(submits,0)
    await area.getByText(/留出：分析 45 \/ 45.*2160 \/ 4000.*16001–19964/).waitFor()
    await area.getByText(/窗口之间会跳过部分数据行/).waitFor()
    assert.equal(await area.getByRole('button').count(),0)
    const response=page.waitForResponse(r=>r.url().endsWith('/discover')&&r.request().method()==='POST')
    await page.getByRole('button',{name:'发现数据结构'}).click()
    const res=await response; assert.equal(res.status(),202)
    const got=(await res.json()).result.selection.holdout
    assert.deepEqual(got,{available_windows:45,analyzed_windows:45,distinct_rows:2160,first_row:16001,last_row:19964})
    assert.equal(submits,1)
  }finally{await browser?.close();child.kill()}
})

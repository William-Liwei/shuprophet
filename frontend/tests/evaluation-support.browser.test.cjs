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
test('actual Basic report distinguishes cap, overlap, gaps, and constant-variable metrics on mobile', {
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
  const {child,base}=await launch()
  let browser
  try{
    browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
    const page=await browser.newPage(pw.devices['iPhone 13']),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(10000)
    const payload='time,变化量,恒定量\n'+Array.from({length:900},(_,i)=>[i,Math.sin(i*.7).toFixed(5),5].join(',')).join('\n')+'\n'
    const api=base+'/api/studio'
    const upload=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'sample-support.csv',mimeType:'text/csv',buffer:Buffer.from(payload)}}})
    assert.equal(upload.status(),200)
    const dataset=(await upload.json()).id
    async function run(window,stride){
      const find=await page.request.post(api+'/discover',{data:{dataset_id:dataset,window,stride,columns:['变化量','恒定量']}})
      assert.equal(find.status(),202);const source=await find.json()
      const sampled=await page.request.post(api+'/generate',{data:{discovery_id:source.id,count:8,seed:0}})
      assert.equal(sampled.status(),202);const result=await sampled.json()
      return {source,result}
    }
    const {source,result}=await run(12,2)
    assert.equal(source.result.train_windows,180)
    assert.equal(source.result.holdout_windows,85)
    await page.goto(base+'/evaluate?job='+result.id+'&channel=1')
    const nav=page.getByRole('navigation',{name:'质量报告证据导航'})
    await nav.getByRole('link',{name:/核对评估样本/}).click()
    await page.waitForFunction(()=>document.activeElement?.id==='quality-sample-support')
    assert.ok(page.url().endsWith('?job='+result.id+'&channel=1#quality-sample-support'))
    const support=page.getByRole('region',{name:'窗口数背后，有多少源数据？'})
    const train=support.getByRole('article',{name:'训练段'}),hold=support.getByRole('article',{name:'留出段'})
    await train.getByText('370 / 720 行参与').waitFor()
    await train.getByText('1,790',{exact:true}).waitFor()
    await train.getByText(/后续 175 个原本可切窗口/).waitFor()
    await hold.getByText('180 / 180 行参与').waitFor()
    await hold.getByText('840',{exact:true}).waitFor()
    await support.getByText('查看各指标使用的样本与变量',{exact:true}).click()
    await support.getByText(/留出的 1,020 行次与合成的 96 行次/).waitFor()
    const cols=support.getByRole('list',{name:'各变量的指标证据'}).getByRole('listitem')
    assert.match(await cols.nth(0).innerText(),/变化量[\s\S]*标准化分布距离[\s\S]*已记录/)
    assert.match(await cols.nth(1).innerText(),/恒定量[\s\S]*标准化分布距离[\s\S]*无可用值[\s\S]*自相关曲线[\s\S]*缺少完整配对/)
    assert.equal(await cols.nth(1).getByText('缺少完整配对',{exact:true}).count(),2)
    await support.getByText(/未记录逐变量跳过数/).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
    if (process.env.SHUPROPHET_SUPPORT_SCREENSHOT) await support.screenshot({path:process.env.SHUPROPHET_SUPPORT_SCREENSHOT})
    await page.getByRole('link',{name:'返回证据导航'}).click()
    await page.waitForFunction(()=>document.activeElement?.id==='quality-navigation')
    const second=await run(8,16)
    await page.goto(base+'/evaluate?job='+second.result.id+'#quality-sample-support')
    await hold.getByText('88 / 180 行参与').waitFor()
    await hold.getByText('80 行',{exact:true}).waitFor()
    await hold.getByText('12 行',{exact:true}).waitFor()
    assert.deepEqual(errors,[])
  }finally{await browser?.close();child.kill()}
})

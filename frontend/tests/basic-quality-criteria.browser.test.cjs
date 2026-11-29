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
test('real Basic lets reviewers set report-only limits, preserves unknowns, and downloads metadata on desktop and iPhone',{
  skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:35000
},async()=>{
  const {child,base}=await launch()
  let browser
  try{
    browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
    const csv='time,measurement\n'+Array.from({length:160},(_,i)=>i+',1.7').join('\n')+'\n'
    for(const mobile of [false,true]){
      const page=await browser.newPage({...mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:960}},acceptDownloads:true})
      const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000)
      const api=base+'/api/studio'
      const upload=await page.request.post(api+'/datasets/upload',{multipart:{file:{name:'private-design.csv',mimeType:'text/csv',buffer:Buffer.from(csv)}}})
      assert.equal(upload.status(),200)
      const dataset=(await upload.json()).id
      const discovered=await page.request.post(api+'/discover',{data:{dataset_id:dataset,window:8,stride:8,columns:['measurement']}})
      assert.equal(discovered.status(),202)
      const discovery_id=(await discovered.json()).id
      const gen=async seed=>{
        const res=await page.request.post(api+'/generate',{data:{discovery_id,count:8,seed}})
        assert.equal(res.status(),202)
        return (await res.json()).id
      };
      const id=await gen(0), other=await gen(1)
      const requests=[];page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))requests.push(r.url())})
      await page.goto(base+'/evaluate?job='+id+'&shared=PRIVATE_QUERY_SENTINEL')
      const section=page.getByRole('region',{name:'用自己的条件核对报告'})
      await section.getByText('设定报告核对条件',{exact:true}).click()
      const download=section.getByRole('button',{name:'下载核对记录 JSON'})
      assert.equal(await download.isDisabled(),true)
      const a=section.getByRole('textbox',{name:/标准化分布距离/}), b=section.getByRole('textbox',{name:/训练模式覆盖率/}),
        c=section.getByRole('textbox',{name:/训练窗口精确重复率/})
      await a.fill('0'); await b.fill('100'); await c.fill('99.99')
      assert.equal(await section.locator('#criterion-wasserstein').innerText(),'证据缺失或不一致')
      assert.equal(await section.locator('#criterion-mode_coverage').innerText(),'在条件范围内')
      assert.equal(await section.locator('#criterion-exact_duplicate').innerText(),'超出条件范围')
      await c.fill('100.001')
      assert.equal(await c.getAttribute('aria-invalid'),'true')
      assert.equal(await download.isDisabled(),true)
      await c.fill('100')
      assert.equal(await section.locator('#criterion-exact_duplicate').innerText(),'在条件范围内')
      const [file]=await Promise.all([page.waitForEvent('download'),download.click()])
      assert.equal(file.suggestedFilename(),'shuprophet-criteria-'+id+'.json')
      const contents=fs.readFileSync(await file.path(),'utf8'),doc=JSON.parse(contents)
      assert.equal(doc.experiment_id,id)
      assert.deepEqual(doc.checks.map(x=>[x.metric,x.observed_value,x.result]),[
        ['wasserstein',null,'unresolved'],['mode_coverage',1,'within'],['exact_duplicate',1,'within']
      ])
      assert.doesNotMatch(contents,/private-design|PRIVATE_QUERY_SENTINEL|measurement|raw_holdout|1\.7/)
      await section.locator('.criteria-row').filter({hasText:'训练模式覆盖率'}).getByRole('link',{name:'查看证据'}).click()
      await page.waitForFunction(()=>document.activeElement?.id==='quality-coverage')
      assert.ok(page.url().endsWith('?job='+id+'&channel=0#quality-coverage'),page.url())
      assert.equal(await b.inputValue(),'100')
      if(process.env.SHUPROPHET_CRITERIA_SCREENSHOTS) await section.screenshot({path:path.join(process.env.SHUPROPHET_CRITERIA_SCREENSHOTS,mobile?'mobile.png':'desktop.png')})
      await page.getByLabel('生成实验').selectOption(other)
      await page.waitForURL(u=>u.pathname==='/evaluate' && u.searchParams.get('job')===other)
      await section.getByText('设定报告核对条件',{exact:true}).click()
      assert.equal(await c.inputValue(),'')
      assert.equal(await download.isDisabled(),true)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      assert.deepEqual(requests,[]);assert.deepEqual(errors,[])
      await page.close()
    }
  }finally{await browser?.close();child.kill()}
})

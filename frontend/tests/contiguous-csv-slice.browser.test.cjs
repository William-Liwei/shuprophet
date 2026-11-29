const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'),{createHash}=require('node:crypto')
const {chromium,devices}=require('playwright')
const root=path.resolve(__dirname,'../..')
async function launch(){
  const cp=spawn('python3',['scripts/start_local.py','--skip-setup','--basic','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']})
  let logs=''
  cp.stderr.on('data',bytes=>{logs+=bytes})
  return new Promise((resolve,reject)=>{
    const stop=setTimeout(()=>{cp.kill();reject(Error(logs || 'not listening'))},9000)
    cp.once('error',err=>{clearTimeout(stop);reject(err)})
    cp.once('exit',code=>{clearTimeout(stop);reject(Error('local server exited '+code+logs))})
    cp.stdout.on('data',bytes=>{const url=String(bytes).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url){clearTimeout(stop);resolve({cp,url})}})
  })
}
const file=(text)=>({name:'private-original.csv',mimeType:'text/csv',buffer:Buffer.from(text)})
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
async function obtain(page,action){
  const pending=page.waitForEvent('download');await action.click();const item=await pending
  return {item,bytes:await fs.readFile(await item.path())}
}
test('desktop/iPhone gap slice verifies original bytes, shows actual Basic boundary, and never writes until separate intake',{timeout:90000},async()=>{
  const browser=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const phone of [false,true]){
    const {cp,url}=await launch()
    const page=await browser.newPage(phone?devices['iPhone 13']:{viewport:{width:1440,height:950}})
    const errors=[],posts=[]
    page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/'))posts.push(req.url())})
    page.setDefaultTimeout(13000)
    const head='time,"振幅,mV\r\n电压"'
    const data=Array.from({length:100},(_,i)=>[(i<45?i:i+50)*10,i===48?'0048.500':i].join(','))
    const raw=head+'\r\n'+data.slice(0,45).join('\r\n')+'\r\n\r\n'+data.slice(45).join('\r\n')
    const listing=async()=>(await (await page.request.get(url+'/api/studio/datasets')).json()).datasets
    try{
      await page.goto(url+'/datasets')
      const intake=page.getByLabel('选择要导入的 CSV 文件')
      await intake.setInputFiles(file(raw))
      await page.getByRole('region',{name:'所选数据集预览'}).waitFor()
      const [original]=await listing(), baseline=posts.length
      await page.getByText('从原文件另存连续记录切片',{exact:true}).click()
      const reselect=page.getByLabel('重新选择原始 CSV 以核对切片')
      await reselect.setInputFiles(file(raw+'\r\n'))
      await page.getByText(/原文件字节指纹不一致/).waitFor()
      const make=page.getByRole('button',{name:'生成切片下载预览'})
      assert.equal(await make.count(),0)
      await reselect.setInputFiles(file(raw))
      const first=page.getByLabel('起始数据记录'),last=page.getByLabel('末尾数据记录')
      await last.fill('19')
      assert.equal(await make.isDisabled(),true)
      await page.getByLabel('实测较长间隔定位').selectOption('0')
      await page.getByRole('button',{name:'只取所选间隔后段'}).click()
      assert.equal(await first.inputValue(),'46');assert.equal(await last.inputValue(),'100')
      const preview=page.getByRole('region',{name:'连续切片范围与切分预览'})
      assert.match(await preview.innerText(),/原 CSV 第 49 至 103 行/)
      assert.match(await preview.innerText(),/训练 44 条，留出 11 条/)
      await make.click()
      const out=page.getByRole('button',{name:'下载连续切片 CSV'})
      const result=await obtain(page,out)
      const meta=await obtain(page,page.getByRole('button',{name:'下载切片来源凭证 JSON'}))
      assert.equal(result.item.suggestedFilename(),'shuprophet-contiguous-46-100.csv')
      const receipt=JSON.parse(meta.bytes)
      assert.equal(receipt.source_csv_sha256,original.source_csv_sha256)
      assert.equal(receipt.output_csv_sha256,sha(result.bytes))
      assert.equal(receipt.proposed_basic_split.last_train_source_line,92)
      assert.equal(receipt.proposed_basic_split.first_holdout_source_line,93)
      assert.ok(!meta.bytes.toString().includes('private-original.csv')&&!meta.bytes.toString().includes('0048.500'))
      assert.equal(result.bytes.toString(),head+'\r\n'+data.slice(45).join('\r\n')+'\r\n')
      assert.equal(posts.length,baseline)
      assert.deepEqual((await listing()).map(x=>x.id),[original.id])
      assert.equal(await page.evaluate(()=>localStorage.getItem('studio-dataset')),original.id)
      await first.fill('47');assert.equal(await out.count(),0)
      await intake.setInputFiles({...file(result.bytes),name:result.item.suggestedFilename()})
      await page.getByRole('region',{name:'所选数据集预览'}).getByRole('heading',{name:result.item.suggestedFilename(),exact:true}).waitFor()
      const derived=(await listing()).find(d=>d.id!==original.id)
      assert.equal(derived.rows,55)
      assert.equal(derived.source_csv_sha256,receipt.output_csv_sha256)
      assert.equal(derived.cadence.status,'regular')
      const d=await page.request.post(url+'/api/studio/discover',{data:{dataset_id:derived.id,window:8,stride:4,columns:derived.columns}})
      assert.equal(d.status(),202)
      assert.deepEqual((await d.json()).result.split,{order:'ascending',train_rows:44,holdout_rows:11})
      assert.deepEqual(errors,[])
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(phone?'iPhone':'desktop')+' exact SHA, measured gap boundary, copied bytes and actual 44/11 held-out split, explicit separate admission')
    }finally{await page.close();cp.kill()}
  }}finally{await browser.close()}
})

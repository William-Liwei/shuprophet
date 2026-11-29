const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process')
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
function file(name,offset){
  return {name,mimeType:'text/csv',buffer:Buffer.from('time,"保密,观测"\r\n'+Array.from({length:40},(_,i)=>
    '900000000000000000010000.'+String(i+offset).padStart(12,'0')+','+(10000+i)).join('\r\n'))}
}
test('actual Basic desktop/iPhone two-file exact overlap checks digests, insists on common source clock, and explains unmatched rows',{timeout:90000},async()=>{
  const browser=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const phone of [false,true]){
    const {cp,url}=await launch()
    const page=await browser.newPage(phone?devices['iPhone 13']:{viewport:{width:1440,height:950}}),posts=[],errors=[]
    page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/'))posts.push(req.url())})
    page.setDefaultTimeout(12500)
    const left=file('private-a.csv',0),right=file('private-b.csv',12)
    async function upload(file){
      const rx=await page.request.post(url+'/api/studio/datasets/upload',{multipart:{file}})
      assert.equal(rx.status(),200);return rx.json()
    }
    const [a,b]=[await upload(left),await upload(right)]
    try{
      await page.goto(url+'/datasets')
      await page.locator('[data-dataset-id="'+a.id+'"]').click()
      await page.getByText('核对两份原文件的同一时刻覆盖',{exact:true}).click()
      const bPicker=page.getByLabel('B 原始时间覆盖资产')
      await bPicker.selectOption(b.id)
      const sourceA=page.getByLabel('重新选择 A 原始 CSV'),sourceB=page.getByLabel('重新选择 B 原始 CSV')
      await sourceA.setInputFiles(left);await sourceB.setInputFiles(left)
      await page.getByText(/B：原文件字节指纹不一致/).waitFor()
      const region=page.getByRole('region',{name:'原文件时间覆盖结果'})
      assert.equal(await region.count(),0)
      await sourceB.setInputFiles(right)
      const confirm=page.getByLabel(/我确认这两份原始时间的时钟基准相同/)
      await confirm.waitFor()
      assert.equal(await region.count(),0)
      await confirm.check()
      await region.getByText('完全同时刻 28 对',{exact:true}).waitFor()
      assert.match(await region.innerText(),/首个匹配：A 第 14 行 \/ B 第 2 行/)
      await region.getByText('核对原 CSV 物理行号',{exact:true}).click()
      assert.equal(await region.getByRole('list',{name:'同时刻行号'}).getByRole('listitem').count(),8)
      const pending=page.waitForEvent('download')
      await region.getByRole('button',{name:'下载时间覆盖凭证 JSON'}).click()
      const raw=await fs.readFile(await (await pending).path(),'utf8'),receipt=JSON.parse(raw)
      assert.equal(receipt.source_a.source_csv_sha256,a.source_csv_sha256)
      assert.equal(receipt.source_b.source_csv_sha256,b.source_csv_sha256)
      assert.deepEqual(receipt.a,{total:40,beforeOther:12,withinOther:0,afterOther:0})
      assert.deepEqual(receipt.b,{total:40,beforeOther:0,withinOther:0,afterOther:12})
      assert.ok(!raw.includes('private-a.csv')&&!raw.includes('private-b.csv')&&!raw.includes('90000000000000')&&!raw.includes('保密,观测'))
      await confirm.uncheck();assert.equal(await region.count(),0)
      assert.equal(await page.evaluate(()=>localStorage.getItem('studio-dataset')),a.id)
      assert.deepEqual(posts,[]);assert.deepEqual(errors,[])
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(phone?'iPhone':'desktop')+' exact private overlap gate, 28 deliberate pair matches and minimized SHA receipt')
    }finally{await page.close();cp.kill()}
  }}finally{await browser.close()}
})

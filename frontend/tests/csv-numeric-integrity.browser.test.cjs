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
const row=(i,cells)=>'2025-01-01T00:00:'+String(i).padStart(2,'0')+'Z,'+cells
const content='time,"sensitive\r\nheader",B\r\n'+[
  row(0,',NaN'),row(1,'"1,25",−1'),row(2,'"1 000",0.1234567890123456789'),row(3,'1e-400,-0.0'),
  row(4,'1e308,NA'),row(5,'15'),...Array.from({length:26},(_,i)=>row(i+6,(i*2)+','+(i*4))),
].join('\r\n')
const file={name:'private-original.csv',mimeType:'text/csv',buffer:Buffer.from(content)}
test('desktop/iPhone native preflight rejection routes to an all-field nonmutating physical diagnostic and private receipt',{timeout:90000},async()=>{
  const b=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const phone of [false,true]){
    const {cp,url}=await launch(),p=await b.newPage(phone?devices['iPhone 13']:{viewport:{width:1440,height:950}})
    const posts=[],errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/'))posts.push(r.url())})
    p.setDefaultTimeout(13000)
    const listing=async()=>(await (await p.request.get(url+'/api/studio/datasets')).json()).datasets
    try{
      await p.goto(url+'/datasets')
      const ordinary=p.getByLabel('选择要导入的 CSV 文件')
      await p.getByText('逐列核对原始数值字段',{exact:true}).waitFor()
      await ordinary.setInputFiles(file)
      await p.getByText(/基础版要求数值列完整/).waitFor()
      const integrity=p.locator('details.numeric-integrity')
      const field=integrity.getByLabel('定位提示类别'),clock=integrity.getByLabel('此报告的非数值时间列')
      await field.waitFor();assert.equal(await clock.inputValue(),'1')
      assert.equal((await listing()).length,0);assert.equal(posts.length,1)
      assert.equal(new URL(posts[0]).pathname,'/api/studio/datasets/intake-preview')
      const positions=integrity.getByRole('region',{name:'原始 CSV 数值位置示例'})
      await field.selectOption('decimal-comma')
      await positions.getByText('原第 4 行、第 2 列',{exact:true}).waitFor()
      await field.selectOption('width')
      await positions.getByText('原第 8 行',{exact:true}).waitFor()
      await field.selectOption('roundtrip-loss')
      await positions.getByText('原第 5 行、第 3 列',{exact:true}).waitFor()
      await clock.selectOption('none'); await field.selectOption('unknown')
      await positions.getByText('原第 3 行、第 1 列',{exact:true}).waitFor()
      await clock.selectOption('1')
      const event=p.waitForEvent('download')
      await integrity.getByRole('button',{name:'下载数值核对凭证 JSON'}).click()
      const item=await event,raw=await fs.readFile(await item.path(),'utf8'),receipt=JSON.parse(raw)
      assert.equal(receipt.checked_fields,62);assert.equal(receipt.excluded_original_column,1)
      assert.equal(receipt.counts.unknown,1);assert.equal(receipt.counts.width,1)
      assert.equal(receipt.counts.nonfinite,1);assert.equal(receipt.counts['negative-zero'],1)
      assert.equal(receipt.counts.underflow,1);assert.equal(receipt.counts['roundtrip-loss'],1)
      assert.equal(receipt.source_csv_sha256,createHash('sha256').update(file.buffer).digest('hex'))
      assert.ok(!raw.includes('sensitive')&&!raw.includes('private-original')&&!raw.includes('1e-400')&&!raw.includes('0.123456789'))
      assert.equal(posts.length,1);assert.equal((await listing()).length,0)
      assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(phone?'iPhone':'desktop')+' real failed intake routes to verified local metadata-only diagnosis across all columns/physical records')
    }finally{await p.close();cp.kill()}
  }}finally{await b.close()}
})

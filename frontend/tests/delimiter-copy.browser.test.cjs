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
const file=(name,text)=>({name,mimeType:name.endsWith('.tsv')?'text/tab-separated-values':'text/csv',buffer:Buffer.from(text)})
test('Basic native desktop and iPhone visibly confirm a delimiter, preserve fields and keep conversion separate from upload',{timeout:90000},async()=>{
  const b=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const phone of [false,true]){
    const {cp,url}=await launch()
    const p=await b.newPage(phone?devices['iPhone 13']:{viewport:{width:1440,height:950}}),posts=[],errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/'))posts.push(new URL(req.url()).pathname)})
    p.setDefaultTimeout(14000)
    const listing=async()=>(await (await p.request.get(url+'/api/studio/datasets')).json()).datasets
    const heading='time\t"振幅,mV\r\n电压"\toffset'
    const values=Array.from({length:30},(_,i)=>[String(i),i===4?'0004.500':String(i),'-0.0'])
    const tsv=[heading,...values.map(r=>r.join('\t'))].join('\r\n')
    try{
      await p.goto(url+'/datasets')
      await p.getByText('将 TSV 或分号表格另存为 CSV',{exact:true}).waitFor()
      const picker=p.getByLabel('选择要导入的 CSV 文件')
      const tool=p.getByLabel('选择要转换的表格文件')
      const choice=p.getByLabel('明确选择原分隔符'),out=p.getByRole('button',{name:'下载转换后的 CSV 副本'})
      await picker.setInputFiles(file('现场.tsv',tsv))
      await p.getByText(/TSV 已交给本机/).waitFor()
      await choice.waitFor()
      assert.equal(await choice.inputValue(),'')
      assert.equal(await out.count(),0)
      assert.equal(posts.length,0);assert.equal((await listing()).length,0)
      await choice.selectOption('tab')
      const preview=p.getByRole('table',{name:/转换预览/})
      await preview.waitFor()
      assert.equal(await preview.locator('thead code').nth(1).innerText(),'振幅,mV\r\n电压')
      assert.equal(await preview.locator('tbody th').first().innerText(),'3')
      const queued=p.waitForEvent('download');await out.click();const item=await queued
      const rebuilt=await fs.readFile(await item.path(),'utf8')
      assert.equal(rebuilt,'time,"振幅,mV\r\n电压",offset\r\n'+values.map(r=>r.join(',')).join('\r\n')+'\r\n')
      assert.equal((await listing()).length,0);assert.equal(posts.length,0)
      await picker.setInputFiles(file(item.suggestedFilename(),rebuilt))
      await p.getByRole('region',{name:'所选数据集预览'}).waitFor()
      const [dataset]=await listing()
      assert.equal(dataset.rows,30)
      assert.equal(dataset.time_order,'ascending')
      assert.deepEqual(dataset.columns,['振幅,mV\r\n电压','offset'])
      assert.deepEqual(posts,['/api/studio/datasets/intake-preview','/api/studio/datasets/upload'])
      const ambiguous=['a;b\tc',...values.map(r=>r.join(';').replace(/;([^;]*)$/,'\t$1'))].join('\n')
      await tool.setInputFiles(file('混合.csv',ambiguous))
      await p.getByText(/多种分隔方式/).waitFor()
      assert.equal(await choice.inputValue(),'');assert.equal(await out.count(),0)
      await choice.selectOption('semicolon')
      await p.getByText(/小数逗号不会偷偷/).waitFor()
      const before=posts.length
      await picker.setInputFiles(file('欧洲.csv',['time;reading',...values.map(r=>r.slice(0,2).join(';'))].join('\n')))
      await p.getByText(/检测到制表符或分号/).waitFor()
      await choice.waitFor()
      assert.equal(await choice.inputValue(),'');assert.equal(posts.length,before)
      assert.equal((await listing()).length,1)
      assert.deepEqual(errors,[])
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(phone?'iPhone':'desktop')+' local separator review, exact multiline/quoted download, real separate CSV import, ambiguous and alternate-file routing')
    }finally{await p.close();cp.kill()}
  }}finally{await b.close()}
})

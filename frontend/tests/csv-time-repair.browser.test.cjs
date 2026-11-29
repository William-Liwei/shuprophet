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
const file=(name,text)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)})
test('real Basic desktop and iPhone repair rejected file order exactly, gate duplicate removal, then separately admit output',{timeout:95000},async()=>{
  const b=await chromium.launch({executablePath:'/tmp/chromium',args:['--no-sandbox']})
  try{for(const mobile of [false,true]){
    const {cp,url}=await launch()
    const p=await b.newPage(mobile?devices['iPhone 13']:{viewport:{width:1440,height:950}})
    const post=[],errors=[]
    p.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/'))post.push(new URL(req.url()).pathname)})
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(14000)
    const listing=async()=>(await (await p.request.get(url+'/api/studio/datasets')).json()).datasets
    const head='timestamp,"振幅,mV",offset'
    const rows=Array.from({length:32},(_,i)=>'900000000000000000010000.'+String(i).padStart(12,'0')+','+(i===5?'0005.100':i)+','+(-i))
    const raw=head+'\r\n'+[rows[1],rows[0],rows[1],...rows.slice(2)].join('\r\n')
    try{
      await p.goto(url+'/datasets')
      const picker=p.getByLabel('选择要导入的 CSV 文件'),copy=p.getByLabel('选择要修复的 CSV 副本来源')
      const button=p.getByRole('button',{name:'下载排序后的新 CSV'})
      await p.getByText('在浏览器制作时间排序副本',{exact:true}).waitFor()
      await picker.setInputFiles(file('来源.csv',raw))
      await p.getByText(/时间列必须从早到晚严格递增/).waitFor()
      await button.waitFor()
      assert.equal(await button.isDisabled(),true)
      assert.deepEqual(post,['/api/studio/datasets/intake-preview'])
      assert.equal((await listing()).length,0)
      assert.match(await p.getByRole('table',{name:/位置预览/}).innerText(),/同第 2 行/)
      await p.getByLabel('确认只去掉所有字段完全相同的重复记录').check()
      const incoming=p.waitForEvent('download');await button.click();const download=await incoming
      const output=await fs.readFile(await download.path(),'utf8')
      assert.equal(download.suggestedFilename(),'来源-time-sorted.csv')
      assert.equal(output,head+'\r\n'+rows.join('\r\n')+'\r\n')
      assert.equal((await listing()).length,0)
      assert.equal(post.length,1)
      await picker.setInputFiles(file(download.suggestedFilename(),output))
      await p.getByRole('region',{name:'所选数据集预览'}).waitFor()
      const [admitted]=await listing()
      assert.equal(admitted.time_order,'ascending')
      assert.equal(admitted.rows,32)
      assert.equal(admitted.cadence.typical,'0.000000000001')
      assert.deepEqual(admitted.columns,['振幅,mV','offset'])
      assert.deepEqual(post,['/api/studio/datasets/intake-preview','/api/studio/datasets/intake-preview','/api/studio/datasets/upload'])
      const conflict=rows[4].split(',');conflict[1]='11'
      await copy.setInputFiles(file('冲突.csv',raw+'\r\n'+conflict.join(',')))
      await p.getByText(/同一时刻有不同字段/).waitFor()
      assert.equal(await button.count(),0)
      assert.equal((await listing()).length,1)
      assert.equal(post.length,3)
      assert.deepEqual(errors,[])
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
      console.log('PASS '+(mobile?'iPhone':'desktop')+' native repair flow, exact CSV fields and decimal timestamps, conflict protection, no upload until ordinary admission')
    }finally{await p.close();cp.kill()}
  }}finally{await b.close()}
})

const test=require('node:test'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {pathToFileURL}=require('node:url')
let pw
for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x))
const scripts=path.resolve(__dirname,'../../scripts')
test('actual replay CLI report renders safely offline and filters exact case states on desktop and iPhone',{
 skip:!pw||!chrome,timeout:45000
},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shuprophet-actual-batch-'))
 let browser
 try{
  const gen=spawnSync('python3',['-c',[
    'import sys, pathlib, subprocess',
    'sys.path.insert(0,str(pathlib.Path.cwd()/"tests"))',
    'from test_replay_basic_batch import fixture',
    'cases,src,wrong=fixture(sys.argv[1])',
    'out=pathlib.Path(sys.argv[1])/"report.html"',
    'p=subprocess.run([sys.executable,"replay_basic_batch.py",*map(str,cases),"--source-csv",str(wrong),"--format","html","--output",str(out)])',
    'assert p.returncode==2 and out.is_file()',
  ].join('\n'),tmp],{cwd:scripts,encoding:'utf8',timeout:20000})
  assert.equal(gen.status,0,gen.stderr)
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  for(const touch of [false,true]){
   const page=await browser.newPage(touch?pw.devices['iPhone 13']:{viewport:{width:1400,height:930}})
   const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
   await page.goto(pathToFileURL(path.join(tmp,'report.html')).href)
   await page.getByText('显示 6 / 6 份归档。',{exact:true}).waitFor()
   const filter=page.getByRole('combobox',{name:'筛选结果'})
   await filter.selectOption('missing-source')
   await page.getByText('显示 1 / 6 份归档。',{exact:true}).waitFor()
   const missing=page.locator('article:visible')
   await missing.getByText('查看核对依据',{exact:true}).click()
   await missing.getByText(/文件|名称相同/).last().waitFor()
   assert.equal(await missing.getByText('需要的原始 CSV 指纹',{exact:true}).isVisible(),true)
   await filter.selectOption('matched')
   await page.getByText('显示 2 / 6 份归档。',{exact:true}).waitFor()
   await page.getByRole('heading',{name:'归档 2'}).locator('..').getByText('查看核对依据',{exact:true}).click()
   await page.getByText('与第 1 份 ZIP 字节一致；未重复执行。',{exact:true}).waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await page.close()
  }
 }finally{await browser?.close();fs.rmSync(tmp,{recursive:true,force:true})}
})

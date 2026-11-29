const test=require('node:test'),A=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),crypto=require('node:crypto');
let pw;for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const root=path.resolve(__dirname,'../..'),dist=path.join(root,'frontend/dist');
async function launch(){
 const child=spawn('python3',['scripts/start_local.py','--skip-setup','--basic','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']});
 const base=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{child.kill();reject(Error('engine port timeout'))},10000);
  const done=(fn,v)=>{clearTimeout(timeout);fn(v)};
  child.once('error',e=>done(reject,e));child.once('exit',c=>done(reject,Error('engine exited '+c)));
  let buffer='';
  child.stdout.on('data',p=>{buffer+=p.toString();const m=buffer.match(/http:\/\/127\.0\.0\.1:\d+/);if(m)done(resolve,m[0]);});
 });
 return {child,base};
}
function verifyZip(zip,dest){
 const checked=spawnSync('python3',['scripts/verify_basic_export.py',zip],{cwd:root,encoding:'utf8'});
 A.equal(checked.status,0,checked.stderr);
 const result=spawnSync('python3',['-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert sorted(z.namelist()) == ["manifest.json","report.html","report.json","synthetic.csv"]; z.extractall(sys.argv[2])',zip,dest],{encoding:'utf8'});
 A.equal(result.status,0,result.stderr);
}
test('real report ZIP opens offline on desktop and iPhone with accessible chapters, digest, companions and print evidence',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:65000,
},async()=>{
 const {child,base}=await launch(), api=base+'/api/studio',dest=fs.mkdtempSync(path.join(os.tmpdir(),'shu-offline-pages-'));
 let b;
 try{
  b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
  const online=await b.newPage();online.setDefaultTimeout(14000);
  const demo=await online.request.post(api+'/datasets/demo',{data:{demo:'energy'}});A.ok(demo.ok());
  const discovery=await online.request.post(api+'/discover',{data:{dataset_id:(await demo.json()).id,window:48,stride:48}});A.equal(discovery.status(),202);
  const generation=await online.request.post(api+'/generate',{data:{discovery_id:(await discovery.json()).id,count:16,seed:21}});A.equal(generation.status(),202);
  const job=await generation.json();
  await online.goto(base+'/evaluate?job='+job.id);
  const download=online.waitForEvent('download');
  await online.getByRole('button',{name:'导出数据与报告',exact:true}).click();
  verifyZip(await (await download).path(),dest);
  await online.close();
  const read=name=>fs.readFileSync(path.join(dest,name));
  const manifest=JSON.parse(read('manifest.json'));const saved=JSON.parse(read('report.json'));
  A.equal(saved.id,job.id);A.equal('real' in saved.result.preview,false);A.equal(manifest.raw_holdout_preview_included,false);
  A.equal(manifest.sha256['report.html'],crypto.createHash('sha256').update(read('report.html')).digest('hex'));
  const link=pathToFileURL(path.join(dest,'report.html')).href;
  for(const phone of [false,true]){
   const ctx=await b.newContext({...phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}},javaScriptEnabled:false});
   const attempts=[];await ctx.route(/^https?:\/\//,async r=>{attempts.push(r.request().url());await r.abort();});
   const p=await ctx.newPage();p.setDefaultTimeout(9500);
   await p.goto(link);
   A.equal(await p.locator('script').count(),0);
   await p.getByText(/不会包含原始留出|不包含原始留出/).waitFor();
   await p.keyboard.press('Tab');A.equal(await p.locator(':focus').innerText(),'跳到证据目录');
   await p.keyboard.press('Enter');await p.waitForURL(/#evidence-index$/);
   const index=p.getByRole('navigation',{name:'证据目录'});
   A.ok((await index.getByRole('link').count())>=10);
   await index.getByRole('link',{name:'样本覆盖与切分'}).press('Enter');
   await p.waitForURL(/#window-selection$/);
   const coverage=p.locator('#window-selection');
   A.match(await coverage.innerText(),/第 1383–1718 行/);
   A.equal(await coverage.getByRole('columnheader').count(),2);
   await coverage.getByRole('link',{name:/返回证据目录/}).press('Enter');
   await p.waitForURL(/#evidence-index$/);
   await index.getByRole('link',{name:'归档文件与来源'}).press('Enter');
   A.equal(await p.locator('#source-matrix-hash').innerText(),manifest.source_sha256);
   A.match(await p.locator('#package-files').innerText(),/不会自动验证归档/);
   A.equal(await p.locator('#package-files a[href="./report.json"]').count(),1);
   A.equal(await p.locator('#package-files a[href="./synthetic.csv"]').count(),1);
   await p.getByRole('link',{name:'manifest.json',exact:true}).press('Enter');
   await p.waitForURL(/\/manifest\.json$/);
   A.match(await p.locator('body').innerText(),new RegExp(job.id));
   await p.goto(link);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   if(!phone){
    const pdf=await p.pdf({preferCSSPageSize:true,printBackground:false,path:path.join(dest,'report.pdf')});
    A.ok(pdf.length>7000);
    const extracted=spawnSync('pdftotext',[path.join(dest,'report.pdf'),'-'],{encoding:'utf8'});
    if(!extracted.error){
     A.equal(extracted.status,0,extracted.stderr);
     A.match(extracted.stdout,/MAE \/ RMSE/);
     A.match(extracted.stdout,/manifest\.json/);
     A.doesNotMatch(extracted.stdout,/返回证据目录/);
    }
   }
   A.deepEqual(attempts,[]);
   await ctx.close();
  }
 }finally{await b?.close();child.kill();if(!process.env.SHU_KEEP_REPORT_FIXTURE)fs.rmSync(dest,{recursive:true,force:true});else console.log('REPORT_FIXTURE '+dest);}
});

const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
let pw;for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const dist=path.resolve(__dirname,'../dist');
const all=Array.from({length:55},(_,i)=>({
 id:'private-job-'+String(i).padStart(2,'0'),created:new Date(Date.UTC(2026,2,1,0,0,i)).toISOString(),
 status:'completed',kind:i%2?'discover':'generate',config:{dataset_id:i<40?'hidden-dataset':'unrelated'},
}));
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'};
test('real long index pages with keyboard, reopens only safe scopes and exports reviewed all-page counts on phone and desktop',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:50000,
},async()=>{
 let writes=0;
 const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost').pathname;
  if(u.startsWith('/api/studio/')){
   if(req.method!=='GET')writes++;
   const v=({'/api/studio/jobs':{jobs:all},'/api/studio/capabilities':{engine:'basic'},'/api/studio/datasets':{datasets:[{id:'hidden-dataset',name:'hidden-name'},{id:'unrelated',name:'未筛选'}]}})[u];
   return res.writeHead(v?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(v??{}));
  }
  const file=path.resolve(dist,u.startsWith('/assets/')||u==='/logo.png'?'.'+u:'index.html');
  if(!file.startsWith(dist+'/')||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 const b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const phone of [false,true]){
   const p=await b.newPage(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:920}}),errors=[];
   p.setDefaultTimeout(9500);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/experiments?token=secret-sentinel');
   const idx=p.getByRole('region',{name:'实验索引'});const rows=idx.locator('.s-experiment-list > li');
   await idx.getByText(/已显示 20 \/ 55.*第 1–20 条/).waitFor();
   await idx.getByRole('button',{name:'末页'}).press('Enter');
   await idx.getByText(/已显示 15 \/ 55.*第 41–55 条/).waitFor();
   A.equal(await p.locator(':focus').getAttribute('aria-label'),'本页实验记录');
   A.equal(await rows.count(),15);
   A.match(await rows.last().innerText(),/private-job-00/);
   await idx.getByLabel('每页数量').selectOption('10');
   A.equal(await rows.count(),10);
   await idx.getByRole('button',{name:'下一页'}).click();
   await idx.getByText(/第 11–20 条/).waitFor();
   await idx.getByLabel('搜索编号或数据集').fill('hidden-name');
   await idx.getByText(/已显示 10 \/ 40.*第 1–10 条/).waitFor();
   await idx.getByLabel('实验类型').selectOption('generate');
   await idx.getByLabel(/^状态/).selectOption('completed');
   await idx.getByLabel(/^排序/).selectOption('oldest');
   await idx.getByText('分享筛选口径或汇总',{exact:true}).press('Enter');
   const href=await idx.getByLabel('可分享的列表链接').inputValue();
   const url=new URL(href);
   A.deepEqual(Object.fromEntries(url.searchParams),{
    indexView:'1',indexKind:'generate',indexStatus:'completed',indexSort:'oldest',indexSize:'10',
   });
   const review=idx.getByRole('button',{name:'预览匿名计数'});
   await review.click();
   await idx.getByText(/当前筛选的全部 20 条（跨页）/).waitFor();
   const [dl]=await Promise.all([p.waitForEvent('download'),idx.getByRole('button',{name:'下载已审阅计数 JSON'}).click()]);
   const raw=fs.readFileSync(await dl.path(),'utf8'),record=JSON.parse(raw);
   A.equal(record.records,20);
   A.deepEqual(record.groups.find(x=>x.kind==='generate').by_status,{queued:0,running:0,completed:20,failed:0,other:0});
   A.doesNotMatch(raw,/hidden-name|hidden-dataset|private-job|secret-sentinel/);
   await idx.getByLabel('搜索编号或数据集').fill('');
   A.equal(await idx.getByRole('button',{name:'下载已审阅计数 JSON'}).count(),0);
   await p.goto(href);
   await idx.getByText(/已显示 10 \/ 28.*第 1–10 条/).waitFor();
   A.equal(await idx.getByLabel('搜索编号或数据集').inputValue(),'');
   A.equal(await idx.getByLabel(/^排序/).inputValue(),'oldest');
   A.match(await rows.first().innerText(),/private-job-00/);
   await p.goto(base+'/experiments?indexView=1&indexKind=generate&indexKind=discover&indexStatus=%3Cbad%3E&indexSize=999');
   await idx.getByText(/已显示 20 \/ 55.*第 1–20 条/).waitFor();
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);await p.close();
  }
  A.equal(writes,0);
 }finally{await b.close();await new Promise(r=>srv.close(r));}
});

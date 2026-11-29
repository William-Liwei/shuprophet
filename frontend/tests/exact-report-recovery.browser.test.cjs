const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
let pw;for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const dist=path.resolve(__dirname,'../dist');
const source={id:'expected-source',kind:'discover',status:'completed',config:{dataset_id:'expected-data',window:16,stride:16,columns:['x','y']},result:{train_windows:29,holdout_windows:7}};
const job=(id,seed,extra={})=>({id,kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
 config:{dataset_id:'expected-data',discovery_id:source.id,count:16,seed,strength:.08,target:null},result:{columns:['x','y'],evaluation:{wasserstein_mean:seed}},...extra});
const recent=job('recent-visible',999),old=job('old-exact-run',5),wait=job('waiting-run',6,{status:'running',result:null});
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'};
test('explicit report and optional source retries are independently bounded to original on desktop and iPhone',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:55000,
},async()=>{
 let oldReads=0,sourceReads=0,writes=0,jobReads=[];
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p.startsWith('/api/studio/')){
   if(req.method!=='GET')writes++;
   const fail=(status)=>res.writeHead(status,{'Content-Type':'application/json'}).end('{"error":"opaque"}');
   if(p.includes('/jobs/'))jobReads.push(p.split('/').at(-1));
   if(p.endsWith('/jobs/'+old.id)&&++oldReads===1)return fail(503);
   if(p.endsWith('/jobs/'+source.id)&&++sourceReads===1)return fail(503);
   if(p.endsWith('/jobs/restricted'))return fail(403);
   if(p.endsWith('/jobs/reauth'))return fail(401);
   const value=({'/api/studio/capabilities':{engine:'basic'},'/api/studio/datasets':{datasets:[{id:'expected-data',name:'原数据'},{id:'other-data',name:'保持活动'}]},
     '/api/studio/jobs':{jobs:[recent,wait]},['/api/studio/jobs/'+old.id]:old,['/api/studio/jobs/'+source.id]:source,
     ['/api/studio/jobs/'+wait.id]:job(wait.id,6),'/api/studio/jobs/wrong-kind':{...source,id:'wrong-kind'}})[p];
   return value?res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(value)):fail(404);
  }
  const file=path.resolve(dist,p.startsWith('/assets/')||p==='/logo.png'?'.'+p:'index.html');
  if(!file.startsWith(dist+'/')||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const mobile of [false,true]){
   oldReads=0;sourceReads=0;jobReads=[];
   const p=await browser.newPage(mobile?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}}),errors=[];
   p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>localStorage.setItem('studio-dataset','other-data'));
   const suffix='?job='+old.id+'&channel=1#quality-coordinates';
   await p.goto(base+'/evaluate'+suffix);
   await p.getByRole('heading',{name:'暂时无法读取这份报告'}).waitFor();
   A.equal(await p.getByRole('button',{name:'导出数据与报告'}).count(),0);
   A.deepEqual(jobReads,[old.id]);
   await p.getByRole('button',{name:'重试读取此报告'}).press('Enter');
   await p.getByText('这份报告比较了什么？',{exact:true}).waitFor();
   await p.getByText(/暂时无法读取原结构记录/).waitFor();
   A.equal(await p.getByRole('button',{name:'导出数据与报告'}).count(),1);
   A.equal(await p.getByLabel(/^评估变量/).inputValue(),'1');
   A.equal(p.url(),base+'/evaluate'+suffix);
   await p.getByRole('button',{name:'重新核对原结构'}).click();
   await p.getByText('29 / 7',{exact:true}).waitFor();
   A.deepEqual(jobReads,[old.id,old.id,source.id,source.id]);
   await p.goto(base+'/evaluate?job=restricted');
   await p.getByRole('heading',{name:'当前工作区不能读取此实验'}).waitFor();
   A.equal(await p.getByRole('button',{name:'导出数据与报告'}).count(),0);
   await p.goto(base+'/evaluate?job=reauth');
   await p.getByRole('heading',{name:'实验报告需要访问权限'}).waitFor();
   A.equal(await p.evaluate(()=>localStorage.getItem('studio-dataset')),'other-data');
   await p.goto(base+'/evaluate?job=wrong-kind');
   await p.getByRole('heading',{name:'此链接不是生成实验'}).waitFor();
   A.equal(await p.getByRole('link',{name:'查看此实验记录'}).getAttribute('href'),'/experiments?job=wrong-kind');
   await p.goto(base+'/evaluate?job='+wait.id);
   await p.getByRole('heading',{name:'这份生成报告尚未就绪'}).waitFor();
   await p.getByRole('button',{name:'重试读取此报告'}).click();
   await p.getByRole('navigation',{name:'质量报告证据导航'}).waitFor();
   const beforeInvalid=jobReads.length;
   await p.goto(base+'/evaluate?job=one&job=two');
   await p.getByRole('heading',{name:'实验记录链接无效'}).waitFor();
   A.equal(jobReads.length,beforeInvalid);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);await p.close();
  }
  A.equal(writes,0);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
let pw;for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const dist=path.resolve(__dirname,'../dist');
const seedJob=(id,seed,metric,ratio,utility,extra={})=>({
 id,kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
 config:{dataset_id:'read-data',discovery_id:'read-source',target:null,count:24,seed,strength:.06},
 result:{columns:['sample'],method:'basic-resample-noise-v1',evaluation:{wasserstein_mean:metric,coverage:{ratio},utility:{augmented_mae:utility}}},...extra,
});
const source={id:'read-source',kind:'discover',status:'completed',config:{dataset_id:'read-data',columns:['sample']}};
const left=seedJob('read-left',0,1.23456789123e-11,1/3,4),right=seedJob('read-right',21,.125,2/3,1);
const unmatched=seedJob('read-incompatible',0,0,0,0,{engine:'Legacy other'});
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'};
test('comparison reading uses actual mobile card and keyboard table, precision disclosure and screen-only filters',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:50000,
},async()=>{
 let writes=0;
 const data={'/api/studio/datasets':{datasets:[{id:'read-data',name:'样本'}]},'/api/studio/capabilities':{engine:'basic'},'/api/studio/jobs':{jobs:[left,right,source,unmatched]}};
 const srv=http.createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  if(route.startsWith('/api/studio/')){
   if(req.method!=='GET')writes++;
   const payload=data[route];
   return res.writeHead(payload?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(payload??{}));
  }
  const file=path.resolve(dist,route.startsWith('/assets/')||route==='/logo.png'?'.'+route:'index.html');
  if(!file.startsWith(dist+'/')||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 const b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const phone of [false,true]){
   const p=await b.newPage(phone?pw.devices['iPhone 13']:{viewport:{width:1280,height:900}}),errors=[];
   p.setDefaultTimeout(9500);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/experiments?compareA='+left.id+'&compareB='+right.id);
   const box=p.getByRole('region',{name:'阅读对照数据'});await box.waitFor();
   const layout=box.getByRole('combobox',{name:'对照阅读布局'}), mt=box.getByRole('table',{name:'报告指标'});
   const primary=mt.getByRole('row').filter({hasText:'Wasserstein'});
   A.equal(await primary.evaluate(el=>getComputedStyle(el).display),phone?'grid':'table-row');
   if(phone){
    const label=primary.locator('[data-label="B − A"]');
    A.equal(await label.evaluate(el=>getComputedStyle(el,'::before').content),'"B − A"');
    await layout.selectOption('table');
    const scroller=box.getByRole('region',{name:'指标表格，可滚动'});
    await scroller.focus();await p.keyboard.press('ArrowRight');
    await p.waitForFunction(()=>document.activeElement.scrollLeft>0);
    A.equal(await primary.evaluate(el=>getComputedStyle(el).display),'table-row');
   }else{
    await layout.selectOption('cards');
    A.equal(await primary.evaluate(el=>getComputedStyle(el).display),'grid');
   }
   const expand=primary.getByRole('button',{name:/精确记录与口径/});
   await expand.press('Enter');
   const inside=box.locator('#compare-precision-wasserstein-mean');
   await inside.getByText('1.23456789123e-11',{exact:true}).waitFor();
   A.match(await inside.innerText(),/0\.12499999998765432/);
   A.equal(await expand.getAttribute('aria-expanded'),'true');
   const metricOnly=box.getByLabel('只看能计算差值的指标'), changed=box.getByLabel('只看配方不同项');
   await metricOnly.check();await changed.check();
   A.match(await box.getByRole('status').innerText(),/配方 1 \/ 4 项；指标 2 \/ 5/);
   A.equal(await box.getByRole('table',{name:'生成配方'}).getByRole('rowheader').count(),1);
   A.equal(await mt.getByRole('rowheader').count(),2);
   A.equal(await mt.getByText('混合训练预测误差',{exact:false}).count(),0);
   const save=p.getByText('保存对照证据',{exact:true});
   await save.press('Enter');
   const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下载对照 JSON'}).click()]);
   const snapshot=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
   A.equal(snapshot.metrics.length,5);
   A.equal(snapshot.metrics.find(x=>x.key==='wasserstein_mean').a,1.23456789123e-11);
   A.equal(snapshot.metrics.find(x=>x.key==='utility.augmented_mae').delta,null);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await p.goto(base+'/experiments?compareA='+left.id+'&compareB='+unmatched.id);
   await box.getByLabel('只看能计算差值的指标').check();
   const hidden=box.getByRole('button',{name:'显示全部指标'});
   await hidden.press('Enter');
   A.equal(await p.locator(':focus').getAttribute('type'),'checkbox');
   A.equal(await box.getByRole('table',{name:'报告指标'}).getByRole('rowheader').count(),5);
   A.deepEqual(errors,[]);
   await p.close();
  }
  A.equal(writes,0);
 }finally{await b.close();srv.close();}
});

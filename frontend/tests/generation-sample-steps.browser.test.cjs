const test=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let pw;for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const dist=path.resolve(__dirname,'../dist');
const data={id:'step-data',name:'不应进入 CSV 的标题'};
const source={id:'step-source',kind:'discover',status:'completed',config:{dataset_id:data.id,window:32,columns:['负荷','温度']},
 result:{clusters:[{id:0,count:11}],train_windows:21,holdout_windows:5}};
const run={id:'step-ready',kind:'generate',status:'completed',config:{dataset_id:data.id,discovery_id:source.id,count:24,seed:4,target:0,strength:.08},
 result:{columns:['负荷','温度'],preview:{real:[[[876543,312],[null,313],[0,314]]],
 synthetic:[[[40,2000],[null,2001],[43,2002]],[[50,3000],[55.1234567,3100],[58,3200]]]}}};
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.png':'image/png'};
test('sample locator highlights the real graph and downloads only a reviewed synthetic subrange on desktop and phone',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:50000,
},async()=>{
 let writes=0;
 const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost').pathname;
  if(u.startsWith('/api/studio/')){
   if(req.method!=='GET')writes++;
   const value=({'/api/studio/capabilities':{engine:'basic'},'/api/studio/datasets':{datasets:[data]},'/api/studio/jobs':{jobs:[run,source]}})[u];
   return res.writeHead(value?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(value??{}));
  }
  const file=path.resolve(dist,u.startsWith('/assets/')||u==='/logo.png'?'.'+u:'index.html');
  if(!file.startsWith(dist+'/')||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+srv.address().port;
 const b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const phone of [false,true]){
   const p=await b.newPage(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}}),errors=[];
   p.setDefaultTimeout(9500);
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/generate');
   const pane=p.getByRole('region',{name:'当前来源的生成记录'});
   const tools=pane.getByRole('region',{name:'逐步检查窗口样例'});
   await tools.getByText('逐步核对图中窗口',{exact:true}).press('Enter');
   await tools.getByRole('button',{name:'下一步'}).press('Enter');
   const view=tools.getByRole('table',{name:'当前步的所有可见窗口'});
   A.deepEqual(await view.getByRole('cell').allTextContents(),['未提供','未提供','55.1234567']);
   await p.waitForFunction(()=>[...document.querySelectorAll('[role="region"][aria-label="当前来源的生成记录"] canvas, section[aria-label="当前来源的生成记录"] canvas')].some(c=>{
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    for(let i=0;i<data.length;i+=4)if(data[i]===33&&data[i+1]===32&&data[i+2]===78&&data[i+3]===255)return true;
    return false;
   }));
   await tools.getByLabel('窗口内步数').fill('1');await tools.getByLabel('窗口内步数').press('Tab');
   A.deepEqual(await view.getByRole('cell').allTextContents(),['876543','40','50']);
   await pane.locator('.evidence-chart-table summary').click();
   const complete=pane.getByRole('table',{name:'留出窗口与合成窗口示例'});
   A.equal(await complete.getByRole('cell',{name:'876543',exact:true}).count(),1);
   await tools.getByText('审阅并导出合成窗口的步数区间',{exact:true}).press('Enter');
   await tools.getByLabel('导出起始步').fill('2');
   await tools.getByRole('button',{name:'预览合成 CSV'}).click();
   await tools.getByText(/2 个合成窗口，4 行（1 个缺值将留空）/).waitFor();
   const upload=tools.getByRole('button',{name:'下载已审阅的合成 CSV'});
   const [dl]=await Promise.all([p.waitForEvent('download'),upload.click()]);
   const csv=fs.readFileSync(await dl.path(),'utf8');
   A.equal(csv,'signal_slot,preview_window,step,value\n1,1,2,\n1,1,3,43\n1,2,2,55.1234567\n1,2,3,58\n');
   await pane.getByLabel('合成样本').selectOption('synthetic-2');
   A.equal(await upload.count(),0);
   A.deepEqual(await view.getByRole('cell').allTextContents(),['876543','50']);
   await pane.getByLabel('合成样本').selectOption('none');
   A.equal(await tools.getByText('审阅并导出合成窗口的步数区间').count(),0);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);await p.close();
  }
  A.equal(writes,0);
 }finally{await b.close();await new Promise(r=>srv.close(r));}
});

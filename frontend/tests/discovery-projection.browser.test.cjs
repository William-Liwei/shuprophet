const test=require('node:test'),A=require('node:assert/strict'),{spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
let pw;for(const id of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(id);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const dist=path.resolve(__dirname,'../dist');
async function launch(){
 const code=['from pathlib import Path','from http.server import ThreadingHTTPServer','import basic_engine as e,sys',
 'e.D=Path(sys.argv[1]);e.ALLOW_UPLOAD=True','with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
 ' print(server.server_port,flush=True);server.serve_forever()'].join('\n');
 const child=spawn('python3',['-c',code,dist],{cwd:path.resolve(__dirname,'../../scripts'),stdio:['ignore','pipe','pipe']});
 const port=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{child.kill();reject(Error('engine port timeout'))},9000);
  const done=(fn,v)=>{clearTimeout(timeout);fn(v)};
  child.once('error',e=>done(reject,e));child.once('exit',c=>done(reject,Error('engine exited '+c)));
  child.stdout.once('data',p=>done(resolve,Number(String(p).trim())));
 });
 return {child,base:'http://127.0.0.1:'+port};
}
test('real Basic discovery shows exact projection geometry and searches original rows without mutating runs',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:55000,
},async()=>{
 const {child,base}=await launch();let browser
 try{
  browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
  for(const phone of [false,true]){
   const page=await browser.newPage(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900}}),errors=[];
   page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
   const key=phone?'Projection handset':'Projection desktop';
   const raw='time,measurement,secondary\n'+Array.from({length:160},(_,i)=>[i,100+i,((-1)**i)*(phone?2:1)].join(',')).join('\n')+'\n';
   const uploaded=await page.request.post(base+'/api/studio/datasets/upload',{multipart:{file:{name:key+'.csv',mimeType:'text/csv',buffer:Buffer.from(raw)}}});
   A.equal(uploaded.status(),200);
   await page.goto(base+'/datasets');
   await page.getByRole('row').filter({hasText:key}).getByRole('button',{name:'探索',exact:false}).click();
   await page.waitForURL('**/discover');
   await page.getByLabel('窗口长度').fill('8');await page.getByLabel('窗口步长').fill('4');
   const created=page.waitForResponse(r=>r.url().endsWith('/discover')&&r.request().method()==='POST');
   await page.getByRole('button',{name:'发现数据结构'}).click();
   const response=await created;A.equal(response.status(),202);
   const job=await response.json();
   A.equal(job.result.projection_kind,'basic-first-signal-v1');
   A.deepEqual(job.result.points[1],{x:104,y:2.291,cluster:0,window_index:2,first_data_row:5,last_data_row:12});
   const box=page.locator('#discovery-projection'), inspector=box.locator('details');
   await box.getByText(/首个分析变量「measurement」/).waitFor();
   await inspector.locator('summary').press('Enter');
   await page.waitForFunction(()=>document.querySelector('#discovery-projection').dataset.projectionSelection==='1');
   await inspector.getByRole('button',{name:'下一点'}).click();
   A.match(await inspector.innerText(),/窗内首值：104 · 总体标准差：2\.291/);
   A.match(await inspector.innerText(),/训练窗口 2 · 原始数据第 5–12 行/);
   await page.waitForFunction(()=>document.querySelector('#discovery-projection').dataset.projectionSelection==='2');
   // Canvas pixels verify the actual chart highlights, not only the inspector's state tag.
   await page.waitForFunction(()=>[...document.querySelectorAll('#discovery-projection canvas')].some(canvas=>{
    const pix=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    for(let i=0;i<pix.length;i+=4)if(pix[i]===18&&pix[i+1]===33&&pix[i+2]===58&&pix[i+3]===255)return true;
    return false;
   }));
   const input=inspector.getByLabel('找覆盖这一数据行的点');
   await input.fill('7');await inspector.getByRole('button',{name:'定位数据行'}).click();
   A.match(await inspector.innerText(),/有 2 个点覆盖第 7 行，已定位第一个/);
   const jobsBefore=await (await page.request.get(base+'/api/studio/jobs')).json();
   await box.getByLabel('投影模式').selectOption('2');
   await inspector.locator('summary').press('Enter');
   await inspector.getByLabel('找覆盖这一数据行的点').fill('7');
   await inspector.getByRole('button',{name:'定位数据行'}).click();
   A.match(await inspector.innerText(),/没有覆盖第 7 行/);
   A.deepEqual(await (await page.request.get(base+'/api/studio/jobs')).json(),jobsBefore);
   A.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();child.kill()}
});

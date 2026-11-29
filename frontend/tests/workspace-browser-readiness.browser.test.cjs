const {test}=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
let pw;
for(const name of ['playwright','/opt/codex/cua_node/lib/node_modules/playwright']){try{pw=require(name);break}catch{}}
const chrome=[process.env.SHUPROPHET_CHROMIUM,'/tmp/chromium','/usr/lib/chromium/chromium'].find(x=>x&&fs.existsSync(x));
const root=path.resolve(__dirname,'../..'), dist=path.resolve(root,'frontend/dist');
async function server(){
 const proc=spawn(process.env.SHUPROPHET_PYTHON||'python3',['scripts/start_local.py','--skip-setup','--basic','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']});
 const url=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{proc.kill();reject(Error('No startup URL'))},9000);
  let buffer='';
  const fail=e=>{clearTimeout(timeout);reject(e)};
  proc.once('error',fail);
  proc.once('exit',c=>fail(Error('Engine exited '+c)));
  proc.stdout.on('data',buf=>{
   buffer+=String(buf);const m=buffer.match(/http:\/\/127\.0\.0\.1:\d+/);
   if(m){clearTimeout(timeout);resolve(m[0]);}
  });
 });
 return {url,proc}
}
test('workspace browser readiness measures real loopback storage, handles blocked cases and uses only safe local test assets',{
 skip:!pw||!chrome||!fs.existsSync(path.join(dist,'index.html')),timeout:50000,
},async()=>{
 const {url,proc}=await server(), b=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']});
 try{
  for(const phone of [false,true]){
   const ctx=await b.newContext(phone?pw.devices['iPhone 13']:{viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
   const p=await ctx.newPage(), errors=[], requests=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',req=>requests.push(req.url()));
   await p.addInitScript(phone=>{
    localStorage.setItem('fixture-user-pref','do not reveal');
    sessionStorage.setItem('fixture-active-context','do not reveal');
    window.readinessCalls=[];
    const set=Storage.prototype.setItem, get=Storage.prototype.getItem;
    Storage.prototype.setItem=function(key,value){
     if(!key.startsWith('shuprophet-browser-probe:'))return set.call(this,key,value);
     window.readinessCalls.push('write');
     if(phone && this===localStorage)throw new DOMException('quota','QuotaExceededError');
     return set.call(this,key,value);
    };
    Storage.prototype.getItem=function(key){
     if(phone&&this===sessionStorage&&key.startsWith('shuprophet-browser-probe:'))throw new DOMException('blocked','SecurityError');
     return get.call(this,key);
    };
    if(phone)Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new DOMException('blocked','NotAllowedError')),readText:()=>{throw Error('never read')}},configurable:true});
   },phone);
   await p.goto(url+'/help'+(phone?'#browser-readiness':''));
   await p.getByRole('heading',{name:'鼠先知引擎-基础版已连接'}).waitFor();
   const box=p.locator('#browser-readiness');
   if(!phone)await box.locator('summary').press('Enter');
   await box.getByRole('button',{name:'测试两种存储'}).waitFor();
   A.deepEqual(await p.evaluate(()=>window.readinessCalls),[]);
   A.equal(await box.locator('[data-storage-state=idle]').count(),2);
   const at=requests.length;
   await box.getByRole('button',{name:'测试两种存储'}).click();
   if(phone){
    A.equal(await box.locator('[data-storage-state=quota]').count(),1)
    A.equal(await box.locator('[data-storage-state=blocked-read]').count(),1)
   }else A.equal(await box.locator('[data-storage-state=ok]').count(),2)
   A.deepEqual(await p.evaluate(()=>[
    localStorage.getItem('fixture-user-pref'),sessionStorage.getItem('fixture-active-context'),
    [...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(k=>k.startsWith('shuprophet-browser-probe:')),
   ]),['do not reveal','do not reveal',[]]);
   A.doesNotMatch(await box.innerText(),/do not reveal/);
   await box.getByRole('button',{name:'复制测试句'}).click();
   await p.waitForFunction(()=>{const p=document.querySelector('#browser-copy-test-status');return p && !p.textContent.startsWith('正在')});
   if(phone){
    A.match(await p.locator('#browser-copy-test-status').innerText(),/未确认复制/);
    A.equal(await p.evaluate(()=>document.activeElement.selectionEnd===document.activeElement.value.length),true);
   }else{
    A.match(await p.locator('#browser-copy-test-status').innerText(),/确认已复制/);
    A.equal(await p.evaluate(()=>navigator.clipboard.readText()),'ShuProphet · 浏览器剪贴板测试');
   }
   const [dl]=await Promise.all([p.waitForEvent('download'),box.getByRole('button',{name:'下载测试文本'}).click()]);
   A.equal(dl.suggestedFilename(),'shuprophet-browser-download-test.txt');
   A.equal(fs.readFileSync(await dl.path(),'utf8'),'ShuProphet · 浏览器下载测试\n此文件不包含任何源数据或实验结果。\n');
   A.match(await p.locator('#browser-download-test-status').innerText(),/不能证明已存盘/);
   A.deepEqual(requests.slice(at),[]);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   A.deepEqual(errors,[]);
   await ctx.close();
  }
 }finally{await b.close();proc.kill()}
});

const test = require('node:test'), assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const fs = require('node:fs'), path = require('node:path')
let pw
for (const id of ['playwright', '/opt/codex/cua_node/lib/node_modules/playwright']) { try { pw = require(id); break } catch {} }
const chrome = [process.env.SHUPROPHET_CHROMIUM, '/tmp/chromium', '/usr/lib/chromium/chromium'].find(x => x && fs.existsSync(x))
const dist = path.resolve(__dirname, '../dist')
async function launchBasic(local) {
  const script = [
    'from pathlib import Path',
    'from http.server import ThreadingHTTPServer',
    'import basic_engine as e, sys',
    'e.D=Path(sys.argv[1]); e.ALLOW_UPLOAD=sys.argv[2]=="local"',
    'with ThreadingHTTPServer(("127.0.0.1",0),e.H) as server:',
    ' print(server.server_port,flush=True); server.serve_forever()',
  ].join('\n')
  const engine = spawn(process.env.SHUPROPHET_PYTHON || 'python3', ['-c',script,dist,local?'local':'demo-only'], {
    cwd: path.resolve(__dirname,'../../scripts'), stdio:['ignore','pipe','ignore'],
  })
  const port = await new Promise((resolve, reject)=>{
    const deadline=setTimeout(()=>{engine.kill();reject(new Error('No local engine port'))},5000)
    engine.once('error',err=>{clearTimeout(deadline);reject(err)})
    engine.once('exit',code=>{clearTimeout(deadline);reject(new Error('Local engine exited '+code))})
    engine.stdout.once('data',raw=>{clearTimeout(deadline);resolve(Number(raw.toString().trim()))})
  })
  assert.equal(Number.isInteger(port),true)
  return { engine, base:'http://127.0.0.1:'+port }
}
const options = { skip: !pw || !chrome || !fs.existsSync(path.join(dist,'index.html')), timeout: 65000 }
const jobPath = id => '/api/studio/jobs/'+id
const file = { name:'lifecycle.csv', mimeType:'text/csv', buffer:Buffer.from('value\n'+Array.from({length:80},(_,i)=>i).join('\n')+'\n') }
const commands = (page,base) => ({
 post:(name,data,options={})=>page.request.post(base+'/api/studio/'+name,{data,...options}),
 index:async()=> (await page.request.get(base+'/api/studio/jobs')).json(),
 getJob:id=>page.request.get(base+jobPath(id)),
})
async function successful(response,expected=202) {
  assert.equal(response.status(),expected,await response.text())
  return response.json()
}
test('real loopback Basic: 60 slots, exact previews, dependency races, archive-before-remove, stale refresh and recovery', options, async ()=>{
  const {engine,base}=await launchBasic(true)
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try {
    const p=await browser.newPage({ ...pw.devices['iPhone 13'], acceptDownloads:true })
    const failures=[]
    p.on('pageerror',e=>failures.push(e.message))
    p.setDefaultTimeout(12000)
    const {post, index, getJob}=commands(p,base)
    const upload=await p.request.post(base+'/api/studio/datasets/upload',{multipart:{file}})
    const dataset=await successful(upload,200)
    const demo=await successful(await post('datasets/demo',{demo:'energy'}),200)
    const analyze=(id=dataset.id)=>post('discover',{dataset_id:id,window:8,stride:4})
    const generate=id=>post('generate',{discovery_id:id,count:8,seed:0})
    const blocked=await successful(await analyze())
    const gen=await successful(await generate(blocked.id))
    const race=await successful(await analyze())
    const spare=await successful(await analyze(demo.id))
    const preview=(id,options)=>post('jobs/removal-preview',{job_id:id},options)
    const remove=(id,token,confirm=true,options)=>post('jobs/remove',{job_id:id,token,confirm},options)
    const valid=await successful(await preview(race.id),200)
    assert.equal((await successful(await preview(blocked.id),200)).token,null)
    const hostile={headers:{origin:'http://different.invalid','sec-fetch-site':'cross-site'}}
    assert.equal((await preview(race.id,hostile)).status(),403)
    assert.equal((await remove(race.id,valid.token,true,hostile)).status(),403)
    assert.equal((await remove(race.id,valid.token,false)).status(),400)
    assert.equal((await remove(spare.id,valid.token)).status(),409)
    assert.equal((await post('jobs/remove',{job_id:[race.id,spare.id],token:valid.token,confirm:true})).status(),400)
    const dependent=await successful(await generate(race.id))
    const raceResult=await remove(race.id,valid.token)
    assert.equal(raceResult.status(),409)
    assert.deepEqual((await raceResult.json()).dependents,[dependent.id])
    for (let i=5;i<60;i++) await successful(await analyze(demo.id))
    assert.deepEqual((await index()).quota,{used:60,limit:60,scope:'basic-process',individual_removal:true})
    const full=await analyze()
    assert.equal(full.status(),429)
    assert.match((await full.json()).error,/已用满 60/)
    await p.goto(base+'/experiments?job='+blocked.id)
    const meter=p.getByLabel('基础版实验名额',{exact:true})
    await meter.getByText(/已用 60 \/ 60/).waitFor()
    await meter.getByText(/剩余 0 个.*暂停提交/).waitFor()
    await p.getByRole('button',{name:'预览移除这条记录'}).click()
    const dialog=p.getByRole('dialog',{name:'移除本机实验记录'})
    await dialog.getByRole('link',{name:gen.id+' →'}).waitFor()
    assert.equal(await dialog.getByRole('button',{name:'确认移除这条记录'}).count(),0)
    await dialog.getByRole('link',{name:gen.id+' →'}).click()
    await p.getByRole('button',{name:'预览移除这条记录'}).click()
    await dialog.getByText(gen.id,{exact:true}).waitFor()
    await dialog.getByText('lifecycle.csv',{exact:true}).waitFor()
    await dialog.getByText(dataset.id,{exact:true}).waitFor()
    await p.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.equal((await getJob(gen.id)).status(),200)
    await p.getByRole('button',{name:'预览移除这条记录'}).click()
    const [download]=await Promise.all([p.waitForEvent('download'),dialog.getByRole('button',{name:'先下载本次数据包'}).click()])
    assert.equal(download.suggestedFilename(),'shuprophet-'+gen.id+'.zip')
    assert.equal(fs.readFileSync(await download.path()).subarray(0,2).toString(),'PK')
    await dialog.getByText(/已请求下载 ZIP/).waitFor()
    assert.equal((await getJob(gen.id)).status(),200)
    let resolveSnapshot, release
    const snapshotStarted=new Promise(resolve=>{resolveSnapshot=resolve})
    const held=new Promise(resolve=>{release=resolve})
    await p.route('**/api/studio/jobs',async route=>{
      const old=await route.fetch()
      resolveSnapshot()
      await held
      await route.fulfill({response:old}).catch(()=>{})
    },{times:1})
    // The modal makes background buttons unreachable by design; request a stale
    // list before reopening the dialog rather than bypassing its focus trap.
    await dialog.getByRole('button',{name:'取消',exact:true}).click()
    await p.getByRole('button',{name:'刷新工作区'}).click()
    await snapshotStarted
    await p.getByRole('button',{name:'预览移除这条记录'}).click()
    await dialog.getByRole('button',{name:'确认移除这条记录'}).click()
    await p.getByText(new RegExp('已移除 '+gen.id)).waitFor()
    release()
    await meter.getByText(/已用 59 \/ 60/).waitFor()
    assert.equal((await getJob(gen.id)).status(),404)
    assert.equal((await p.request.get(base+jobPath(gen.id)+'/export')).status(),404)
    assert.equal((await getJob(blocked.id)).status(),200)
    assert.equal((await index()).jobs.length,59)
    await p.getByLabel('打开旧实验').fill(gen.id)
    await p.getByRole('button',{name:'打开记录',exact:true}).click()
    await p.getByText('此实验已从本机工作台移除，原链接不再可用。').waitFor()
    assert.equal(await p.getByRole('button',{name:'下载本次数据包'}).count(),0)
    const reopened=await successful(await preview(blocked.id),200)
    assert.ok(reopened.token)
    const replacement=await successful(await analyze())
    assert.equal((await index()).quota.used,60)
    assert.equal((await getJob(replacement.id)).status(),200)
    assert.equal((await getJob(race.id)).status(),200)
    const datasets=(await (await p.request.get(base+'/api/studio/datasets')).json()).datasets
    assert.equal(datasets.find(item=>item.id===dataset.id).removable,false)
    await p.getByLabel('打开旧实验').fill(spare.id)
    await p.getByRole('button',{name:'打开记录',exact:true}).click()
    await p.getByRole('button',{name:'查看结构实验'}).waitFor()
    const secondClient=await browser.newPage()
    try {
      const remote=commands(secondClient,base)
      const remotePreview=await successful(await remote.post('jobs/removal-preview',{job_id:spare.id}),200)
      await successful(await remote.post('jobs/remove',{job_id:spare.id,token:remotePreview.token,confirm:true}),200)
    } finally {await secondClient.close()}
    await p.getByRole('button',{name:'刷新工作区'}).click()
    await p.getByText('此实验已从本机工作台移除，原链接不再可用。').waitFor()
    assert.equal(await p.getByRole('button',{name:'查看结构实验'}).count(),0)
    await meter.getByText(/已用 59 \/ 60/).waitFor()
    assert.deepEqual(failures,[])
  } finally {await browser.close();engine.kill()}
})
test('demo-only Basic has actual counts but no admin actions; loopback permits a single example record', options, async ()=>{
  const browser=await pw.chromium.launch({executablePath:chrome,args:['--no-sandbox']})
  try { for (const local of [false,true]) {
    const {engine,base}=await launchBasic(local)
    try {
      const p=await browser.newPage({viewport:{width:1280,height:800}})
      const {post,getJob}=commands(p,base)
      const demo=await successful(await post('datasets/demo',{demo:'energy'}),200)
      const job=await successful(await post('discover',{dataset_id:demo.id,window:8,stride:4}))
      await p.goto(base+'/experiments?job='+job.id)
      await p.getByLabel('基础版实验名额',{exact:true}).getByText(/已用 1 \/ 60/).waitFor()
      if (!local) {
        await p.getByText(/当前试玩仅支持读取实验记录/).waitFor()
        assert.equal(await p.getByRole('button',{name:'预览移除这条记录'}).count(),0)
        assert.equal((await post('jobs/removal-preview',{job_id:job.id})).status(),403)
        assert.equal((await post('jobs/remove',{job_id:job.id,token:'a'.repeat(64),confirm:true})).status(),403)
        assert.equal((await getJob(job.id)).status(),200)
      } else {
        await p.getByRole('button',{name:'预览移除这条记录'}).click()
        const dialog=p.getByRole('dialog',{name:'移除本机实验记录'})
        const [recipe]=await Promise.all([p.waitForEvent('download'),dialog.getByRole('button',{name:'先保存配方 JSON'}).click()])
        assert.equal(recipe.suggestedFilename(),'shuprophet-'+job.id+'-recipe.json')
        assert.equal(JSON.parse(fs.readFileSync(await recipe.path())).experiment_id,job.id)
        await dialog.getByRole('button',{name:'确认移除这条记录'}).click()
        await p.getByText(new RegExp('已移除 '+job.id)).waitFor()
        assert.equal((await getJob(job.id)).status(),404)
      }
      await p.close()
    } finally {engine.kill()}
  }} finally {await browser.close()}
})

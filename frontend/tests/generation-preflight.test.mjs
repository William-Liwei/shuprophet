import assert from 'node:assert/strict'
import test from 'node:test'
import { generationModes,generationPreflight,generationWork } from '../src/utils/generationPreflight.mjs'
const basic={engine:'basic'}
const source={id:'long-two',kind:'discover',status:'completed',config:{dataset_id:'d',window:256,columns:['load','temp']},
 result:{clusters:[{id:0,count:5},{id:1,count:0},{id:3,count:12},{id:2}]}}

test('Basic blocks unavailable recorded modes but never treats missing counts as zero',()=>{
 const modes=generationModes(source,basic)
 assert.deepEqual(modes.map(mode=>[mode.id,mode.count,mode.unavailable]),[[0,5,false],[1,0,true],[3,12,true],[2,null,false]])
 assert.equal(generationModes(source,{engine:'private'})[2].unavailable,false)
 const base={count:10,seed:0,strength:.08,target:'1'}
 assert.match(generationPreflight(source,'d',base,basic).error,/没有可用训练窗口/)
 assert.equal(generationPreflight(source,'d',{...base,target:'0'},basic).payload.target,0)
})

test('Basic cap counts every variable and clamps maximum quoted windows, without changing the input',()=>{
 const form={count:293,seed:0,strength:.08,target:'all'}
 const check=generationPreflight(source,'d',form,basic)
 assert.deepEqual(check.work,{steps:75008,values:150016,ceiling:150000,maxWindows:292,exceeded:true})
 assert.equal(check.payload,undefined);assert.equal(form.count,293)
 const accepted=generationPreflight(source,'d',{...form,count:check.work.maxWindows},basic)
 assert.equal(accepted.payload.count,292);assert.equal(accepted.work.values,149504)
 const one={...source,config:{...source.config,columns:['load']}}
 assert.equal(generationWork(one,512,basic).maxWindows,512)
})

test('private and unreported deployments do not inherit Basic limits; empty and noninteger drafts are not estimated',()=>{
 assert.equal(generationPreflight(source,'d',{count:512,seed:0,strength:.08,target:'all'},{engine:'private'}).payload.count,512)
 assert.equal(generationWork(source,512,{}).ceiling,null)
 assert.equal(generationWork(source,'',basic).values,null)
 assert.equal(generationWork(source,12.5,basic).values,null)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { exactGenerationReplay } from '../src/utils/experimentReplay.mjs'

const caps = { engine:'basic', engine_label:'鼠先知引擎-基础版' }
const data = [{id:'origin'}]
const source = { id:'discovery-old',kind:'discover', status:'completed',config:{dataset_id:'origin',window:64,columns:['load']},
  result:{clusters:[{id:0,name:'低负荷',count:12},{id:1,name:'无样本',count:0}]} }
const original = { id:'run-old',kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
  config:{dataset_id:'origin',discovery_id:source.id,count:24,seed:0,strength:.08,target:0} }
test('the displayed source, mode 0 and original recorded settings are exact; only the seed can change',()=>{
  const selected=exactGenerationReplay(original,source,data,caps,9)
  assert.deepEqual(selected.payload,{discovery_id:source.id,count:24,seed:9,target:0,strength:.08})
  assert.equal(selected.targetLabel,'低负荷')
  assert.equal(exactGenerationReplay(original,source,data,caps,0).payload.seed,0)
  assert.equal(exactGenerationReplay({...original,config:{...original.config,target:null}},source,data,caps,0).payload.target,null)
})
test('replay refuses substitute source, missing dataset, conflicting engine and unavailable group',()=>{
  assert.match(exactGenerationReplay(original,{...source,id:'latest'},data,caps,9).error,/不会改用更新/)
  assert.match(exactGenerationReplay(original,{...source,kind:'generate'},data,caps,9).error,/不会改用更新/)
  assert.match(exactGenerationReplay(original,source,[],caps,9).error,/数据集/)
  assert.match(exactGenerationReplay(original,source,data,{engine:'private'},9).error,/引擎/)
  assert.match(exactGenerationReplay({...original,config:{...original.config,target:1}},source,data,caps,9).error,/没有可生成/)
})
test('missing original parameters and invalid replacement seed do not silently get defaults',()=>{
  const {target,...config}=original.config
  assert.match(exactGenerationReplay({...original,config},source,data,caps,9).error,/未完整保存/)
  assert.match(exactGenerationReplay(original,source,data,caps,-1).error,/随机种子/)
  assert.match(exactGenerationReplay(original,source,data,caps,1.2).error,/随机种子/)
})

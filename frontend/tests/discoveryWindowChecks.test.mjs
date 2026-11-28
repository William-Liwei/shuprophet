import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkDiscoveryConfig, discoveryPreset, discoveryWindowLimit } from '../src/utils/discoveryWindowChecks.mjs'

const dataset = { id:'energy', rows:93, columns:['load','temperature'] }
const inputs = {window:24, stride:12, seed:0, columns:['load']}
test('only transportable config is emitted and candidate window counts use the actual row count and stride',()=>{
  const r=checkDiscoveryConfig(dataset,inputs)
  assert.deepEqual(r, {ok:true,windows:6,config:{dataset_id:'energy',...inputs}})
  assert.equal(checkDiscoveryConfig({...dataset,rows:undefined},inputs).windows,null)
  assert.notEqual(r.config.columns,inputs.columns)
  assert.equal(discoveryWindowLimit(dataset),93)
  assert.equal(discoveryPreset(dataset).window,9)
})
test('too short, stale-column, fractional, blank or out-of-range configurations cannot submit',()=>{
  assert.match(checkDiscoveryConfig({...dataset,rows:7},inputs).error,/不足 8/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,window:94}).error,/8–93/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,stride:24.5}).error,/步长/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,seed:''}).error,/种子/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,columns:['removed']}).error,/不同数值变量/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,columns:['load','load']}).error,/不同数值变量/)
  assert.match(checkDiscoveryConfig(dataset,{...inputs,columns:[]}).error,/至少选择/)
})

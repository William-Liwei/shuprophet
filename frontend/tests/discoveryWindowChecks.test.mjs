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

test('Basic preflight uses the engine split and only presets two selected variables', async () => {
  const { discoveryRules } = await import('../src/utils/discoveryWindowChecks.mjs')
  const basic = discoveryRules({ engine: 'basic' })
  const d = { id:'csv', rows:120, columns:['x','y','z'] }
  const preset = discoveryPreset(d, basic)
  assert.deepEqual(preset.columns,['x','y'])
  assert.deepEqual(checkDiscoveryConfig(d,preset,basic).split,{train:8,holdout:2})
  assert.match(checkDiscoveryConfig(d,{...preset,columns:d.columns},basic).error,/1–2/)
  const tooShort = {...d,rows:24}
  assert.match(checkDiscoveryConfig(tooShort,discoveryPreset(tooShort,basic),basic).error,/可以预览.*不足/)
  const first = {...d,rows:36}
  assert.deepEqual(checkDiscoveryConfig(first,discoveryPreset(first,basic),basic).split,{train:3,holdout:1})
  assert.match(checkDiscoveryConfig(first,{window:8,stride:8,seed:0,columns:['x','x']},basic).error,/不同数值变量/)
  assert.deepEqual(checkDiscoveryConfig({...d,rows:20000},{ ...preset, stride:1 },basic).split,{train:180,holdout:180})
  assert.equal(discoveryRules({engine:'private'}), null)
})

test('Basic preflight exposes capped extents, offers an optional wider stride, and never recommends unplugged geometry',async()=>{
  const {discoveryRules}=await import('../src/utils/discoveryWindowChecks.mjs')
  const basic=discoveryRules({engine:'basic'})
  const long={...dataset,rows:20000}
  const cfg={...inputs,window:48,stride:1}
  const result=checkDiscoveryConfig(long,cfg,basic)
  assert.deepEqual(result.coverage.holdout,{available:3953,analyzed:180,start:16001,end:16227,distinct:227,rows:4000})
  assert.equal(result.coverage.suggestedStride,89)
  const wider=checkDiscoveryConfig(long,{...cfg,stride:89},basic)
  assert.deepEqual(wider.split,{train:180,holdout:45})
  assert.deepEqual(wider.coverage.holdout,{available:45,analyzed:45,start:16001,end:19964,distinct:2160,rows:4000})
  assert.equal(wider.coverage.suggestedStride,null)
  assert.match(checkDiscoveryConfig(long,{...cfg,stride:89}).error,/步长/)
  const smallLimit=discoveryRules({engine:'basic',discovery:{max_stride:48}})
  assert.equal(checkDiscoveryConfig(long,cfg,smallLimit).coverage.suggestedStride,null)
})

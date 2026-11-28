import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeDiscoveryJob, discoveryIsPending, recoveryConfig } from '../src/utils/discoveryHistoryControls.mjs'

test('history honors the explicitly selected job across all statuses and otherwise picks the ongoing run',()=>{
  const jobs=[{id:'f',status:'failed'},{id:'x',status:'queued'},{id:'y',status:'completed'}]
  assert.equal(activeDiscoveryJob(jobs,'f').id,'f')
  assert.equal(activeDiscoveryJob(jobs,'y').id,'y')
  assert.equal(activeDiscoveryJob(jobs,'missing').id,'x')
  assert.equal(activeDiscoveryJob([jobs[0]],'missing').id,'f')
  assert.equal(activeDiscoveryJob([],null),null)
  assert.equal(jobs.filter(discoveryIsPending).length,1)
})
test('a failed experiment can refill the original settings, with a clear fallback for stale columns',()=>{
  const d={id:'a',rows:120,columns:['x','y']},good={window:16,stride:8,seed:123,columns:['x']}
  assert.deepEqual(recoveryConfig(d,good),{values:good,usedPreset:false})
  assert.equal(recoveryConfig(d,{...good,columns:['removed']}).usedPreset,true)
  assert.deepEqual(recoveryConfig(d,{...good,columns:undefined}).values.columns,['x','y'])
})

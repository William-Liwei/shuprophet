import assert from 'node:assert/strict'
import test from 'node:test'
import { inProgress,pickSourceRun,scopedGenerationRuns } from '../src/utils/generationRunHistory.mjs'
const source={id:'source-a',kind:'discover',status:'completed',config:{dataset_id:'data-a'}}
const run=(id,date,{dataset='data-a',discovery='source-a',status='completed',kind='generate'}={})=>({
 id,created:date,kind,status,config:{dataset_id:dataset,discovery_id:discovery}
})
test('history only shows exact source-compatible records and includes old contracts omitting dataset id',()=>{
 const base=[run('recent','2026-11-01'),run('older','2025-11-01',{dataset:null}),run('other','2026-11-01',{discovery:'source-b'}),
  run('foreign','2026-11-01',{dataset:'data-b'}),run('wrong-kind','2026-11-01',{kind:'discover'}),run('../malformed','2026-11-01')]
 assert.deepEqual(scopedGenerationRuns(base,source).map(j=>j.id),['recent','older'])
 assert.deepEqual(scopedGenerationRuns(base,{...source,status:'running'}),[])
})
test('history picks an explicit selection or same-source submitted record without accepting a global mismatch',()=>{
 const one=run('one','2025-01-01'), two=run('two','2026-01-01',{status:'queued'}), sentinel=run('sentinel','bad')
 const runs=scopedGenerationRuns([one,two,sentinel],source)
 assert.deepEqual(runs,[two,one,sentinel])
 assert.equal(pickSourceRun(runs,'one','two'),one)
 assert.equal(pickSourceRun(runs,'conflict','foreign'),two)
 assert.equal(pickSourceRun([],null,'foreign'),null)
 assert.equal(inProgress(two),true);assert.equal(inProgress(one),false)
})

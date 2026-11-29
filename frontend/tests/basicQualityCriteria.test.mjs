import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BASIC_CRITERIA_METHOD, measuredCriteria, criterionValue, criteriaRecord, evaluateCriteria } from '../src/utils/basicQualityCriteria.mjs'

const evaluation={wasserstein_mean:0,acf_mae:.29000000000001,spectral_js_distance:.13,privacy:{exact_duplicate_rate:.29, raw:[11]},coverage:{
 train_counts:[6,4,0],holdout_counts:[2,0,1],synthetic_counts:[8,0,0],ratio:.5,generated_modes:1,training_modes:2}, preview:{real:[[12345]]}}
const counts={train:10,synthetic:8}
test('uses exact inclusive bounds, keeps zero, and rejects invalid input and numerical underflow',()=>{
 const rows=evaluateCriteria(evaluation,counts,{wasserstein:'0',acf:'0.29',spectral:'1.001',mode_coverage:'50',exact_duplicate:'29'})
 assert.deepEqual(rows.map(x=>x.state),['within','outside','invalid','within','within'])
 for(const bad of ['-0','0x1','2,5','Infinity','NaN','3e-4000','--1','9'.repeat(100)]) assert.equal(criterionValue(bad,null).state,'invalid')
 assert.equal(criterionValue('0e-4000',100).value,0)
 assert.equal(criterionValue('0.01e-2',100).value,0.0001)
 assert.equal(criterionValue('  ',100).state,'unset')
})
test('missing or conflicting counts stay unresolved instead of inventing a pass',()=>{
 assert.equal(measuredCriteria(evaluation,counts).mode_coverage,.5)
 for(const alternate of [{train:9,synthetic:8},{train:10,synthetic:9},{},null])
   assert.equal(measuredCriteria(evaluation,alternate).mode_coverage,null)
 const core=evaluation.coverage
 for(const conflict of [{ratio:.7},{ratio:"0.5"},{mode_ids:[4,5,6]},{training_modes:1},{generated_modes:2},{synthetic_counts:[0,0,0]},{synthetic_counts:[8,0]}]){
  const r={...evaluation,coverage:{...core,...conflict}}
  assert.equal(evaluateCriteria(r,counts,{mode_coverage:'0'}).find(x=>x.key==='mode_coverage').state,'unresolved')
 }
 assert.equal(measuredCriteria(null,null).acf,null)
 assert.equal(measuredCriteria({privacy:{exact_duplicate_rate:'0'}}).exact_duplicate,null)
})
test('portable note preserves null provenance without leaking observations or accepting unverified method and ID',()=>{
 const out=criteriaRecord('xyz',BASIC_CRITERIA_METHOD,{},counts,{acf:'1',mode_coverage:'80'})
 assert.equal(out.experiment_id,'xyz')
 assert.deepEqual(out.checks.map(x=>[x.metric,x.threshold,x.observed_value,x.result]),[['acf',1,null,'unresolved'],['mode_coverage',80,null,'unresolved']])
 const r=criteriaRecord('xyz',BASIC_CRITERIA_METHOD,evaluation,counts,{exact_duplicate:'29',private:'secret'})
 assert.deepEqual(r.checks[0],{metric:'exact_duplicate',comparison:'at_most',threshold:29,threshold_unit:'percent',observed_value:.29,observed_unit:'fraction',result:'within'})
 assert.doesNotMatch(JSON.stringify(r),/secret|raw|12345|preview/)
 assert.equal(criteriaRecord('a/b',BASIC_CRITERIA_METHOD,evaluation,counts,{acf:'0'}),null)
 assert.equal(criteriaRecord('xyz','private',evaluation,counts,{acf:'0'}),null)
 assert.equal(criteriaRecord('xyz',BASIC_CRITERIA_METHOD,evaluation,counts,{}),null)
 assert.equal(criteriaRecord('xyz',BASIC_CRITERIA_METHOD,evaluation,counts,{acf:'0',spectral:'20'}),null)
})

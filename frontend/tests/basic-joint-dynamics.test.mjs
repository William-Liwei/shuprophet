import test from 'node:test'
import A from 'node:assert/strict'
import {exactDynamics,transitionFile} from '../src/utils/basicJointDynamics.mjs'
const opts={columns:['x','y'],window:8,stride:8,train:3,holdout:2,synthetic:8}
const hash='a'.repeat(64)
const occupancy={method:'training-joint-tertile-occupancy-v1',status:'measured',source_sha256:hash,columns:opts.columns,
 window:8,stride:8,calibration_rows:24,holdout_distinct_rows:16,cuts:[[.5],[.5]],
 totals:{train:24,holdout:16,synthetic:64},matrices:{train:[[12,0],[0,12]],holdout:[[8,0],[0,8]],synthetic:[[32,0],[0,32]]},
 tv:{joint:0,marginal:[0,0]}}
const make=()=>({
 method:'training-joint-tertile-one-step-transition-v1',source_sha256:hash,status:'measured',min_origin:8,distinct_holdout_pairs:14,
 totals:{train:21,holdout:14,synthetic:56},
 matrices:{train:[[11,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,10]],holdout:[[0,0,0,8],[0,0,0,0],[0,0,0,0],[6,0,0,0]],
 synthetic:[[28,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,28]]},
 comparison:{origins:[{holdout:8,synthetic:28,tv:1},{holdout:0,synthetic:0,tv:null},{holdout:0,synthetic:0,tv:null},
  {holdout:6,synthetic:28,tv:null}],comparable_holdout_visits:8,weighted_tv:1},
 trace_identity:123,
})
test('comparable denominator excludes unsupported origins, and receipt keeps exact selected next states',()=>{
 const checked=exactDynamics(make(),occupancy,opts)
 A.equal(checked.comparison.comparable_holdout_visits,8)
 const file=transitionFile(checked,0,'result-1')
 A.deepEqual(file.selected.measures.holdout,{starts:8,stay:0,move:8,destinations:[0,0,0,8]})
 A.equal('matrices' in file,false);A.equal('trace_identity' in file,false)
})
test('do not infer from occupancy when transitional counts or scope disagree',()=>{
 A.equal(exactDynamics(null,occupancy,opts),null)
 const e=make();e.source_sha256='b'.repeat(64)
 A.equal(exactDynamics(e,occupancy,opts),null)
 const bad=make();bad.comparison.origins[3].tv=0
 A.equal(exactDynamics(bad,occupancy,opts),null)
})

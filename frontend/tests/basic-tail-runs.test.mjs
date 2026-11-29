import test from 'node:test'
import assert from 'node:assert/strict'
import {exactTailRuns,tailRunFile} from '../src/utils/basicTailRuns.mjs'
const recipe={columns:['x'],channel:0,window:8,stride:2,train:10,holdout:2,synthetic:8}
const base=()=>{
 const side=n=>({windows:n,point_visits:8*n,tail_visits:0,hit_windows:0,segments:0,starts_observed:0,boundary_segments:0,complete:0,
  bins:[0,0,0,0],median_complete:null,longest_complete:null,raw:['do not export']})
 return {method:'training-tail-excursions-v1',window:8,stride:2,source_sha256:'2'.repeat(64),
 calibration_rows:26,holdout_distinct_rows:10,variables:[{variable:'x',flat_training:false,rules:[['high90',9],['high95',10],['low10',2],['low05',1]]
  .map(([id,threshold])=>({id,threshold,holdout:side(2),synthetic:side(8)}))}]}
}
test('scoped tail evidence whitelist excludes raw observations and other rules',()=>{
 const verified=exactTailRuns(base(),recipe), out=tailRunFile(verified,'low10','safe-01')
 assert.equal(out.selected.id,'low10');assert.equal(out.selected.threshold,2)
 assert.equal(out.calibration_rows,26);assert.equal(out.holdout_distinct_rows,10)
 assert.equal('rules' in out,false);assert.equal('raw' in out.selected.synthetic,false)
 assert.equal(tailRunFile(verified,'toString','safe-01'),null)
})
test('missing, contradictory or prior-experiment evidence does not render as zero',()=>{
 assert.equal(exactTailRuns(null,recipe),null)
 assert.equal(exactTailRuns(base(),{...recipe,train:5}),null)
 const e=base();e.variables[0].rules[0].holdout.starts_observed=1
 assert.equal(exactTailRuns(e,recipe),null)
 const conflict=base();conflict.variables[0].rules[2].threshold=-5
 assert.equal(exactTailRuns(conflict,recipe),null)
})

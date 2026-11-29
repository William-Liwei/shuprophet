import test from 'node:test'
import A from 'node:assert/strict'
import {variation,exactJoint,jointFile} from '../src/utils/basicJointStates.mjs'
const opts={columns:['a','b'],window:8,stride:8,train:3,holdout:3,synthetic:8}
const make=()=>({
 method:'training-joint-tertile-occupancy-v1',status:'measured',window:8,stride:8,columns:['a','b'],source_sha256:'d'.repeat(64),
 calibration_rows:24,holdout_distinct_rows:24,cuts:[[1],[2]],totals:{train:24,holdout:24,synthetic:64},
 matrices:{train:[[12,0],[0,12]],holdout:[[0,12],[12,0]],synthetic:[[32,0],[0,32]]},tv:{joint:1,marginal:[0,0]},
 raw_rows:['not for download'],
})
test('input matrices reconcile and selected cell receipt omits unrelated data',()=>{
 const data=exactJoint(make(),opts)
 A.deepEqual(data.tv,{joint:1,marginal:[0,0]})
 const out=jointFile(data,0,1,'exact-1')
 A.deepEqual(out.selected.counts,{train:0,holdout:12,synthetic:0})
 A.equal(out.selected.difference,-.5);A.equal('raw_rows' in out,false)
 A.equal(jointFile(data,3,0,'exact-1'),null)
})
test('invalid evidence is not substituted by a marginal estimate',()=>{
 const e=make();e.matrices.holdout[0][0]++
 A.equal(exactJoint(e,opts),null)
 const bad=make();bad.tv.joint=.5
 A.equal(exactJoint(bad,opts),null);A.equal(exactJoint(null,opts),null)
 A.deepEqual(variation([[1,0],[0,0]],[[0,0],[0,1]]),{joint:1,marginal:[1,1]})
})

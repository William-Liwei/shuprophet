import assert from 'node:assert/strict'
import test from 'node:test'
import { coverageDiagnostic } from '../src/utils/coverageDiagnostic.mjs'
test('known Basic target 0 maps to the first exact group with per-side denominator',()=>{
 const report={train_counts:[10,0,20],holdout_counts:[3,1,1],synthetic_counts:[2,0,6],ratio:.5}
 const result=coverageDiagnostic(report,{basic:true,target:0,train:30,holdout:5,synthetic:8,clusters:[{id:0,name:'低起点'}]})
 assert.deepEqual(result.totals,{train:30,holdout:5,synthetic:8})
 assert.equal(result.targetRow.id,0);assert.equal(result.targetRow.label,'模式 ID 0 · 低起点')
 assert.equal(result.targetRow.cells.synthetic.share,.25)
 assert.deepEqual(result.computed,{eligible:2,seen:2,share:1})
 assert.ok(result.notices.some(note=>note.includes('整体覆盖率')&&note.includes('不一致')))
 assert.ok(result.rows[1].novel)
})
test('partial or zero group support does not fabricate shared denominators',()=>{
 const result=coverageDiagnostic({train_counts:[0,0,0],holdout_counts:[3,null,1],synthetic_counts:[0,0,0]},
   {basic:true,target:0,train:2})
 assert.deepEqual(result.totals,{train:0,holdout:null,synthetic:0})
 assert.deepEqual(result.targetRow.cells.synthetic,{count:0,share:null})
 assert.deepEqual(result.targetRow.cells.holdout,{count:3,share:null})
 assert.equal(result.computed,null)
 assert.ok(result.notices.some(note=>note.includes('与实验元数据')))
})
test('unknown or contradictory mode position data is not treated as a target ID',()=>{
 const evidence={train_counts:[20,10],holdout_counts:[12,3],synthetic_counts:[1,7]}
 const candidates=[evidence,{...evidence,mode_ids:[10,10]}]
 for(const candidate of candidates) {
  const result=coverageDiagnostic(candidate,{target:0,clusters:[{id:0,name:'不能猜顺序'},{id:1,name:'未知'}]})
  assert.equal(result.mapping,false);assert.equal(result.targetRow,null);assert.equal(result.rows[0].label,'报告位置 1')
 }
 const exact=coverageDiagnostic({...evidence,mode_ids:[4,0]},{target:0})
 assert.equal(exact.targetRow.key,'row-1')
})

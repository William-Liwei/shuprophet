import test from 'node:test'
import A from 'node:assert/strict'
import {blockGeometry,exactBlockStress,stressFile} from '../src/utils/basicBlockStress.mjs'
const opts={columns:['signal'],channel:0,window:8,stride:4,split:{train_rows:384,holdout_rows:96},holdout:23,synthetic:8}
const make=()=>{
 const level={synthetic:10,holdout_means:[0,0,0,40],gap:0,dropped:[10-40/3,10-40/3,10-40/3,10],range:[10-40/3,10],raw:[9]}
 const step={synthetic:0,holdout_means:[0,0,0,0],gap:0,dropped:[0,0,0,0],range:[0,0]}
 return {method:'fixed-holdout-quarter-leave-block-out-v1',source_sha256:'a'.repeat(64),window:8,stride:4,
 selected_holdout:23,synthetic_windows:8,min_windows:2,min_periods:3,...blockGeometry(384,96,8,4,23),
 variables:[{variable:'signal',level,step}]}
}
test('scope checks nonoverlap and selected-period evidence, never copies raw points',()=>{
 const e=exactBlockStress(make(),opts),scope=stressFile(e,'level',3,'safe-01')
 A.deepEqual(e.excluded,{boundary:3,overlap:8})
 A.equal(scope.selected.summary.dropped[3],10)
 A.equal('raw' in scope.selected.summary,false)
 A.equal('measures' in scope,false)
})
test('cross-period or inconsistent sensitivity records are refused',()=>{
 const a=make();a.blocks[3].used++
 A.equal(exactBlockStress(a,opts),null)
 const b=make();b.variables[0].level.range=[-40,10]
 A.equal(exactBlockStress(b,opts),null)
 A.equal(exactBlockStress(null,opts),null)
})

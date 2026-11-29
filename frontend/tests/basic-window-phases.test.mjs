import test from 'node:test'
import A from 'node:assert/strict'
import {exactWindowPhases,windowPhaseFile} from '../src/utils/basicWindowPhases.mjs'
const make=()=>{
 const side=(windows,width)=>({windows,point_visits:windows*width,negative:0,flat:windows,positive:0,median:0,
   q1:windows<4?null:0,q3:windows<4?null:0})
 return {method:'within-window-baseline-phase-v1',window:8,stride:1,columns:['temperature'],source_sha256:'a'.repeat(64),
  phases:[['early',1,3],['middle',4,5],['late',6,7]].map(([id,first_step,last_step])=>{
   const w=last_step-first_step+1
   return {id,first_step,last_step,holdout_distinct_rows:w+2,variables:[{holdout:side(3,w),synthetic:side(12,w)}]}
  })}
}
const config={window:8,stride:1,columns:['temperature'],channel:0,holdout:3,synthetic:12}
test('window evidence export keeps exact single phase and counts, uses same recipe',()=>{
 const data=make()
 data.phases[1].variables[0].holdout.raw_rows=['never export']
 const exact=exactWindowPhases(data,config),file=windowPhaseFile(exact,'middle','exact-01')
 A.equal(file.variable,'temperature');A.equal(file.phase.id,'middle')
 A.equal(file.phase.holdout.point_visits,6);A.equal(file.phase.holdout_distinct_rows,4)
 A.equal('phases' in file,false);A.equal('raw_rows' in file.phase.holdout,false);A.equal(windowPhaseFile(exact,'middle','../unsafe'),null)
})
test('a missing old phase record or contradictory counts yield no inferred values',()=>{
 const unsafe=make();unsafe.phases[1].holdout_distinct_rows++
 A.equal(exactWindowPhases(null,config),null)
 A.equal(exactWindowPhases(unsafe,config),null)
 A.equal(exactWindowPhases(make(),{...config,synthetic:120}),null)
 A.equal(exactWindowPhases(make(),{...config,channel:4}),null)
})

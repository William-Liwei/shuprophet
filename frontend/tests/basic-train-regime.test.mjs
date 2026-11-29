import test from 'node:test'
import A from 'node:assert/strict'
import {exactTrainRegime,regimeFile,trainHalves} from '../src/utils/basicTrainRegime.mjs'
const opts={columns:['temperature'],window:8,stride:2,train:13,split:{train_rows:32,order:'ascending'}}
const make=()=>{
 const [early,late]=trainHalves(32,8,2,13)
 return {method:'actual-training-midpoint-v1',status:'measured',source_sha256:'a'.repeat(64),columns:opts.columns,
   order:'ascending',window:8,stride:2,train_rows:32,train_windows:13,minimum:8,early,late,variables:[
    {variable:'temperature',early_p10:1,early_p90:9,early_median:5,early_iqr:4,late_median:13,late_iqr:4,
      late_below:0,late_above:16,median_shift_iqr:2,raw:[99]}]}
}
test('overlap-aware evidence cannot substitute the midpoint of the analyzed prefix',()=>{
 const [early,late]=trainHalves(960,8,1,180)
 A.equal(early.last,187);A.equal(late.first,null)
 const bad=make();bad.late.first=9
 A.equal(exactTrainRegime(bad,opts),null);A.equal(exactTrainRegime(null,opts),null)
})
test('receipt includes only verified chosen summary and exact discovery ancestry',()=>{
 const checked=exactTrainRegime(make(),opts), r=regimeFile(checked,0,'gen-1','discover-3')
 A.equal(r.discovery,'discover-3');A.equal(r.selected.median_shift_iqr,2);A.equal('raw' in r.selected,false)
 A.equal('variables' in r,false)
 const broken=make();broken.variables[0].median_shift_iqr=99
 A.equal(exactTrainRegime(broken,opts),null)
})

import test from 'node:test'
import A from 'node:assert/strict'
import {exactEmpiricalW1,empiricalFile} from '../src/utils/basicEmpiricalW1.mjs'
const opt={columns:['rare','flat'],channel:1,window:8,stride:4,holdout:2,synthetic:8}
const make=()=>({
 method:'empirical-w1-cdf-linear-merge-v1',source_sha256:'a'.repeat(64),holdout_visits:16,synthetic_visits:64,
 distinct_holdout_rows:12,normalized_contributors:1,normalized_mean:.125,
 variables:[{variable:'rare',native:.25,native_below_float:false,holdout_sd:2,normalized:.125,
 normalization:'computed',holdout_below:0,holdout_above:1,synthetic_below:0,synthetic_above:0},
 {variable:'flat',native:5,native_below_float:false,holdout_sd:0,normalized:null,normalization:'constant-holdout',
 holdout_below:16,holdout_above:0,synthetic_below:0,synthetic_above:64,raw:[1234]}]
})
test('native flat shift remains meaningful and source extrema are not exported',()=>{
 const data=exactEmpiricalW1(make(),opt),f=empiricalFile(data,'valid-01')
 A.equal(f.selected.native,5);A.equal(f.selected.normalized,null)
 A.deepEqual(f.contributor_names,['rare']);A.equal('raw' in f.selected,false)
})
test('mismatching coverage, normalized value and earlier reports do not become zeros',()=>{
 const b=make();b.distinct_holdout_rows++
 A.equal(exactEmpiricalW1(b,opt),null)
 const q=make();q.normalized_contributors=2
 A.equal(exactEmpiricalW1(q,opt),null)
 A.equal(exactEmpiricalW1(null,opt),null)
})

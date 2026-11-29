import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluationSupport, splitGeometry } from '../src/utils/evaluationSupport.mjs'

test('capped Basic windows distinguish unique rows, repeated positions, and tails', () => {
  assert.deepEqual(splitGeometry(720,12,2), { rows:720, possible:355, windows:180, uniqueRows:370,
    extent:370, windowPositions:2160, repeatedPositions:1790, gapRows:0, tailRows:350, capSkippedWindows:175 })
  assert.deepEqual(splitGeometry(180,8,16), { rows:180, possible:11, windows:11, uniqueRows:88,
    extent:168, windowPositions:88, repeatedPositions:0, gapRows:80, tailRows:12, capSkippedWindows:0 })
  assert.equal(splitGeometry(7,8,1).uniqueRows,0)
  assert.equal(splitGeometry(180,0,16),null)
  assert.equal(splitGeometry(180,8,1.1),null)
})
const recipe={dataset_id:'csv-1',columns:['变动','常数'],window:8,stride:8}
const source={train:8,holdout:2,recipeConfig:recipe}
const matrix=(n,second=null)=>Array.from({length:n},()=>[0,second])
const hist = distance=>({centers:Array.from({length:12},(_,i)=>i),real:Array(12).fill(1/12),synthetic:Array(12).fill(1/12),wasserstein:distance})
const result={method:'basic-resample-noise-v1',columns:recipe.columns,split:{order:'ascending',train_rows:64,holdout_rows:16},
  sampling:{candidates:8,acceptance_rate:1},evaluation:{histograms:[hist(0),hist(null)],wasserstein_mean:0,
    acf_mae:0,acf:{real:matrix(7),synthetic:matrix(7)},spectral_js_distance:2,spectrum:{real:matrix(4),synthetic:matrix(4)}}}
test('known split and metric support keep zeros, constant-variable gaps and unknown synthetic support distinct', () => {
  const audit=evaluationSupport(result,source,{count:8})
  assert.equal(audit.status,'verified')
  assert.equal(audit.holdout.windowPositions,16)
  assert.deepEqual(audit.synthetic,{windows:8,windowPositions:64})
  assert.deepEqual(audit.columns.map(({name,index,...flags})=>flags),[
    {histogram:true,distance:true,acf:true,spectrum:true},{histogram:true,distance:false,acf:false,spectrum:false}])
  assert.deepEqual(audit.summaries,{distance:'recorded',acf:'recorded',spectrum:'inconsistent'})
  assert.equal(evaluationSupport(result,source,{count:9}).synthetic,null)
  assert.equal(evaluationSupport({...result,sampling:{}},source,{count:8}).synthetic,null)
})
test('old records, unknown methods and contradictions never inherit current dataset design', () => {
  for (const [record,lineage,state] of [
    [{...result,method:undefined},source,'unknown'],
    [{...result,split:{order:'ascending'}},source,'incomplete'],
    [{...result,split:{order:'ascending',train_rows:65,holdout_rows:15}},source,'conflicting'],
    [result,{...source,holdout:3},'conflicting'],
    [result,{...source,recipeConfig:{...recipe,columns:[...recipe.columns].reverse()}},'conflicting'],
    [{...result,discovery:{id:'wrong'}},source,'conflicting'],
    [result,{...source,embedded:{config:{...recipe,stride:16},train_windows:8,holdout_windows:2}},'conflicting'],
  ]) assert.deepEqual(evaluationSupport(record,lineage,{count:8}),{status:state})
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { basicSeedSensitivity, portableSeedSensitivity } from '../src/utils/basicSeedSensitivity.mjs'

const row=(id,seed,divergence=0)=>{
  const columns=['temperature_PRIVATE','pressure_PRIVATE']
  return { id, kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',
    config:{dataset_id:'csv-abc',discovery_id:'demo-upstream',count:8,seed,strength:.08,target:0},
    result:{ columns,method:'basic-resample-noise-v1',
      discovery:{id:'demo-upstream',config:{dataset_id:'csv-abc',columns,window:8,stride:8},train_windows:20,holdout_windows:5},
      split:{order:'ascending',train_rows:160,holdout_rows:40},sampling:{candidates:8,acceptance_rate:1},
      evaluation:{wasserstein_mean:divergence,acf_mae:null,spectral_js_distance:Infinity,coverage:{ratio:0}},
      preview:{real:[['private-data']],synthetic:[[37]]}, token:'secret-token' },
  }
}
test('only one fixed upstream and exact controlled recipe admit scale-comparable runs across changed seeds',()=>{
  const a=row('gen-a',0), b=row('gen-b',3,.4)
  const recipe=row('new-strength',6,.8);recipe.config.strength=.09
  const layout=row('different-order',7,1);layout.result.columns=[...layout.result.columns].reverse()
  const malformed=row('invented-split',9);malformed.result.split.train_rows=159
  const other=row('another-source',99,2);other.config.discovery_id=other.result.discovery.id='elsewhere'
  const mode=row('different-target',5);mode.config.target=null
  const legacy=row('legacy-engine',88);delete legacy.result.method
  const s=basicSeedSensitivity(a,[b,recipe,layout,malformed,other,mode,legacy])
  assert.equal(s.eligible,2)
  assert.equal(s.excluded,5)
  assert.deepEqual(s.seeds.map(x=>x.seed),[0,3])
  assert.deepEqual(s.summaries.map(({support,minimum,maximum,span,lowSeed,highSeed})=>[support,minimum,maximum,span,lowSeed,highSeed]),[
    [2,0,.4,.4,0,3],[0,null,null,null,null,null],[0,null,null,null,null,null],[2,0,0,0,0,0]])
  assert.equal(portableSeedSensitivity(legacy,[a,b]),null)
})
test('identical repeated seeds count once; incompatible repeated measurements retain exact links but are not averaged',()=>{
  const a=row('z-anchor',0,.2), same=row('a-repeat',0,.2), c=row('first-7',7,.7), d=row('second-7',7,.8), b=row('b-other',3,.4)
  const result=basicSeedSensitivity(a,[same,c,d,b,b])
  assert.equal(result.equalRepeats,1)
  assert.equal(result.conflicts,1)
  assert.deepEqual(result.seeds[0].records,['a-repeat','z-anchor'])
  assert.equal(result.seeds[0].representative,'z-anchor')
  assert.deepEqual(result.seeds[2],{seed:7,records:['first-7','second-7'],conflict:true,representative:null,values:null})
  assert.equal(result.summaries[0].maximum,.4)
  assert.equal(basicSeedSensitivity(a,[same,c,d]).summaries[0].span,null)
  assert.equal(portableSeedSensitivity(a,[same,c,d]),null)
})
test('portable study contains only approved fields and never serializes private variable labels or raw evidence',()=>{
  const a=row('gen-a',0,0), b=row('gen-b',1,.5)
  a.result.evaluation.acf_mae=0.25
  const report=portableSeedSensitivity(a,[b])
  assert.equal(report.fixed.column_count,2)
  assert.equal(report.fixed.target,0)
  assert.equal(report.summaries[1].span,null)
  assert.equal(report.summaries[1].support,1)
  assert.equal(report.seeds[1].values.acf_mae,null)
  const encoded=JSON.stringify(report)
  for(const forbidden of ['temperature_PRIVATE','pressure_PRIVATE','secret-token','private-data','preview','synthetic']) assert.ok(!encoded.includes(forbidden),encoded)
})

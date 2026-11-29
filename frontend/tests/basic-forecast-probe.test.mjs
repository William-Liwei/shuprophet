import {test} from 'node:test'
import assert from 'node:assert/strict'
import {basicForecastRows} from '../src/utils/basicForecastProbe.mjs'
const verified={protocol:'basic-one-step-linear-v1',horizon:1,min_pairs:16,variables:[{
  variable:'x',status:'measured',real_pairs:55,holdout_pairs:20,synthetic_pairs:20,
  metrics:{persistence:{mae:0,rmse:0},real:{mae:.2,rmse:.3},balanced:{mae:.15,rmse:.31},synthetic:null},
  balanced_vs_real:{lower:13,tied:2,higher:5},
}]}
test('exact Basic forecast evidence retains true zero, known paired counts, and unsupported models',()=>{
  const r=basicForecastRows(verified,0,true)
  assert.equal(r.rows[0].metric.mae,0)
  assert.equal(r.rows[2].metric,null)
  assert.deepEqual(r.paired,{lower:13,tied:2,higher:5})
  assert.equal(basicForecastRows(verified,0,false),null)
  assert.equal(basicForecastRows(verified,1,true),null)
  const v=structuredClone(verified);v.variables[0].balanced_vs_real.lower=999
  assert.equal(basicForecastRows(v,0,true).paired,null)
})

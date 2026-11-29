import test from 'node:test'
import assert from 'node:assert/strict'
import {exactNearCopy,nearCopyFile} from '../src/utils/basicNearCopy.mjs'
const opts={columns:['x'],window:8,stride:4,train:6,holdout:3,synthetic:70}
const make=()=>({
 method:'same-step-near-training-rms-v1',source_sha256:'a'.repeat(64),window:8,stride:4,train_windows:6,calibration_rows:28,
 columns:['x'],scaled_columns:['x'],unscaled_columns:[],thresholds:[.01,.05],ceiling:8,probe_limit:64,status:'measured',
 holdout:{available:3,probed:3,round_exact:1,within:[2,2],within_not_exact:[1,1],median_rms:.01,capped:1,median_censored:false,raw:[9]},
 synthetic:{available:70,probed:64,round_exact:0,within:[3,64],within_not_exact:[3,64],median_rms:.02,capped:0,median_censored:false},
 source_identity:'do not share',
})
test('receipt whitelists metrics and keeps exact all-probe denominators',()=>{
 const e=exactNearCopy(make(),opts), out=nearCopyFile(e,'result-123')
 assert.equal(out.synthetic.probed,64);assert.equal(out.synthetic.available,70)
 assert.deepEqual(out.holdout.within_not_exact,[1,1]);assert.equal('raw' in out.holdout,false)
 assert.equal('source_identity' in out,false);assert.equal(nearCopyFile(e,'../../x'),null)
})
test('bad measurement, unavailable scale and missing legacy data are not reported as zero',()=>{
 assert.equal(exactNearCopy(null,opts),null)
 const bad=make();bad.holdout.median_censored=true
 assert.equal(exactNearCopy(bad,opts),null)
 const old=make();old.status='no-training-scale';old.scaled_columns=[];old.unscaled_columns=['x']
 const out=exactNearCopy(old,opts)
 assert.equal(out.status,'no-training-scale');assert.equal('holdout' in out,false)
 assert.equal(nearCopyFile(out,'result-123'),null)
})

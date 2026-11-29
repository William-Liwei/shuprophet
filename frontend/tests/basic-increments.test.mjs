import test from 'node:test'
import A from 'node:assert/strict'
import {exactIncrements,incrementFile} from '../src/utils/basicIncrements.mjs'
const opts={columns:['x'],window:8,stride:3,channel:0,holdout:2,synthetic:8}
const make=()=>{
 const side=n=>({pairs:n,signed_p10:-2,signed_p50:0,signed_p90:2,absolute_p50:1,absolute_p90:3,observations:[10]})
 return {method:'same-window-horizon-increments-v1',source_sha256:'a'.repeat(64),window:8,stride:3,
  variables:[{variable:'x',horizons:[1,2,4].map(steps=>{
    const width=8-steps,a=side(2*width),b=side(8*width)
    return {steps,holdout_distinct_pairs:width+3,holdout:{raw:a,detrended:a},synthetic:{raw:b,detrended:b}}
  })}]}
}
test('only selected, exact horizon data and condition enter the downloaded evidence',()=>{
 const data=exactIncrements(make(),opts),file=incrementFile(data,4,'detrended','verified-01')
 A.equal(file.selected.mode,'detrended');A.equal(file.selected.holdout.pairs,8)
 A.equal(file.selected.holdout_distinct_pairs,7)
 A.equal('observations' in file.selected.holdout,false);A.equal('horizons' in file,false)
 A.equal(incrementFile(data,3,'detrended','verified-01'),null)
})
test('invalid or old evidence does not render unsupported estimates',()=>{
 A.equal(exactIncrements(null,opts),null);A.equal(exactIncrements(make(),{...opts,stride:1}),null)
 const data=make();data.variables[0].horizons[0].holdout.raw.signed_p90=-1
 A.equal(exactIncrements(data,opts),null)
})

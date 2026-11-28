import assert from 'node:assert/strict'
import test from 'node:test'
import { preciseCoordinateLabels,diagnosePairs,qualityCoordinates } from '../src/utils/qualityCoordinates.mjs'
test('histogram labels preserve adjacent tiny or large nearby bins, refusing ambiguous centers',()=>{
 const tiny=[.000006001,.000006002,.000006003]
 assert.deepEqual(preciseCoordinateLabels(tiny),tiny.map(String))
 const big=[1000000000000,1000000000000.001]
 assert.equal(new Set(preciseCoordinateLabels(big)).size,2)
 assert.equal(preciseCoordinateLabels([0,0,1]),null)
 assert.equal(preciseCoordinateLabels([1,0]),null)
})
test('chart values reject invalid fractions/correlation and count shared positions rather than fabricating zeros',()=>{
 const q=qualityCoordinates({histograms:[{centers:[0,1,2],real:[0,-.1,1.5],synthetic:[.2,.3,.4],wasserstein:0}],
  acf:{real:[[0],[1.2],[-.75]],synthetic:[[.1],[.2],[null]]}},0,{basic:true})
 assert.deepEqual(q.histogram.real,[0,null,null]);assert.equal(q.histogram.paired,1)
 assert.deepEqual(q.acf.real,[0,null,-.75]);assert.equal(q.acf.paired,1);assert.equal(q.wasserstein,0)
 assert.equal(diagnosePairs([0,null],[null,1],[1,2]).paired,0)
 assert.match(qualityCoordinates({histograms:[{centers:[1,1]}]},0).histogram.reason,/重复/)
})
test('only exact known Basic FFT coordinates receive cycles-per-sample, and never guessed Hz',()=>{
 const s={spectrum:{real:[[0],[.4],[.3],[.3]],synthetic:[[.1],[.2],[.3],[.4]]}}
 const known=qualityCoordinates(s,0,{basic:true,windowLength:8})
 assert.deepEqual(known.spectrum.labels,[.125,.25,.375,.5]);assert.equal(known.sampledFrequency,true)
 for(const opts of [{basic:false,windowLength:8},{basic:true,windowLength:16},{basic:true}]){
  const x=qualityCoordinates(s,0,opts)
  assert.deepEqual(x.spectrum.labels,[1,2,3,4]);assert.equal(x.sampledFrequency,false)
 }
})

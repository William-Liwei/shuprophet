import test from 'node:test'
import assert from 'node:assert/strict'
import { histogramDifference,deltaLabel } from '../src/utils/histogramDifference.mjs'
const pair=(real,synthetic)=>({paired:12,total:12,labels:['0','1e-8',...Array.from({length:10},(_,i)=>String(i+1))],
  real:[...real,...Array(12-real.length).fill(0)],synthetic:[...synthetic,...Array(12-synthetic.length).fill(0)]})
test('signed diagnostic locates the strongest opposing shifts and keeps center and direction orders separate',()=>{
  const audit=histogramDifference(pair([.3,.2,.5],[.4,.4,.2]))
  assert.equal(audit.status,'ready')
  assert.ok(Math.abs(audit.totalVariation-.3)<1e-12)
  assert.equal(audit.gain[0].label,'1e-8')
  assert.equal(audit.loss[0].label,'1')
  assert.deepEqual(audit.gain.map(x=>x.index),[1,0])
  assert.equal(audit.unchanged,9)
  assert.equal(deltaLabel(audit.gain[0].delta,{signed:true}),'+20')
  assert.equal(deltaLabel(audit.loss[0].delta,{signed:true}),'−30')
})
test('compares normalized rounding only for two complete aligned probability distributions',()=>{
  const audited=histogramDifference(pair([.33333,.33333,.33333],[.33333,.33333,.33333]))
  assert.equal(audited.totalVariation,0)
  assert.equal(audited.unchanged,12)
  assert.equal(histogramDifference(pair([.5,.5],[.5,.49])).status,'mass-conflict')
  assert.equal(histogramDifference(pair([.5,.5],[null,.5])).status,'incomplete')
  assert.equal(histogramDifference({...pair([1],[1]),paired:11}).status,'incomplete')
  assert.equal(histogramDifference({...pair([1],[1]),labels:Array(12).fill('1')}).status,'incomplete')
  assert.equal(deltaLabel(.00005,{signed:true}),'+<0.01')
  assert.equal(deltaLabel(-.00005,{signed:true}),'−<0.01')
})
test('disjoint measured bins yield the full possible distance, never stale previous direction',()=>{
  const audit=histogramDifference(pair([1],[0,1]))
  assert.equal(audit.totalVariation,1)
  assert.equal(audit.gain[0].label,'1e-8')
  assert.equal(audit.loss[0].label,'0')
})

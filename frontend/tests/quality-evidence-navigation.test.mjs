import assert from 'node:assert/strict'
import test from 'node:test'
import { exactEvidenceChannel,qualityEvidenceNavigation,qualityHash } from '../src/utils/qualityEvidenceNavigation.mjs'
test('section hashes and channel identifiers are exact and intentionally bounded',()=>{
 assert.equal(qualityHash('#quality-copying'),'quality-copying');assert.equal(qualityHash('#quality-navigation'),'quality-navigation')
 for(const value of ['#quality-copying.foo','#unknown','',null]) assert.equal(qualityHash(value),'')
 assert.equal(exactEvidenceChannel('0',[{index:0},{index:2}]),0)
 for(const value of [['0'],'1','+2','-1','0.0','02','9007199254740995',null]) assert.equal(exactEvidenceChannel(value,[{index:0},{index:2}]),null)
})
test('the navigator reports measured inputs, not quality grades or presence of broken arrays',()=>{
 const report={histograms:[{centers:[0,1],real:[0,1],synthetic:[.2,.8]}],acf:{real:[[0]],synthetic:[[null]]},
  utility:{trtr_mae:0},privacy:{exact_duplicate_rate:0,close_to_train_rate:-1},coverage:{train_counts:[2,0,1],holdout_counts:[1,0,1],
   synthetic_counts:[1,0,1],ratio:.5}}
 const entries=qualityEvidenceNavigation(report,0,{basic:true,windowLength:8})
 assert.match(entries[0].description,/1 \/ 3/)
 assert.match(entries[1].description,/冲突/)
 assert.match(entries[2].description,/1 项误差，协议未核实/)
 assert.match(entries[3].description,/1 项复制诊断，不代表隐私评估/)
 assert.match(qualityEvidenceNavigation(report,1,{basic:true})[0].description,/0 \/ 3/)
})

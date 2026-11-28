import assert from 'node:assert/strict'
import test from 'node:test'
import { generationPreviewChoices,displayedGenerationWindows } from '../src/utils/generationPreviewChoices.mjs'
const raw={real:[[[null,100]],[[3,103],null,[1,101]]],synthetic:[[[0,200],[null,210]],[[8,301]],[[NaN,400]]]}
test('valid on-screen windows retain original IDs, values/gaps and exact raw range by variable',()=>{
 const result=generationPreviewChoices(raw,0)
 assert.deepEqual(result.holdout,[{key:'holdout-2',position:2,data:[3,null,1],min:1,max:3,valid:2,steps:3}])
 assert.deepEqual(result.synthetic.map(row=>row.key),['synthetic-1','synthetic-2'])
 assert.deepEqual(result.synthetic[0].data,[0,null])
 const other=generationPreviewChoices(raw,1)
 assert.equal(other.holdout[0].key,'holdout-1');assert.equal(other.synthetic.at(-1).max,400)
})
test('window selectors do not change shared Y bounds, and missing or disabled windows stay absent',()=>{
 const pool=generationPreviewChoices(raw,0)
 assert.deepEqual(pool.domain,[-.32,8.32])
 assert.deepEqual(displayedGenerationWindows(pool,'holdout-2','synthetic-1').map(row=>row.key),['holdout-2','synthetic-1'])
 assert.deepEqual(displayedGenerationWindows(pool,'none','all').map(row=>row.key),['synthetic-1','synthetic-2'])
 assert.deepEqual(displayedGenerationWindows(pool,'none','none'),[])
 assert.deepEqual(generationPreviewChoices(raw,3),{holdout:[],synthetic:[],domain:null,count:0})
 assert.ok(generationPreviewChoices({synthetic:[[[0],[0]]]},0).domain.every(Number.isFinite))
})

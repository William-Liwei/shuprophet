import {test} from 'node:test'
import A from 'node:assert/strict'
import {sampleValuesAt,reviewSyntheticSlice} from '../src/utils/generationSampleSteps.mjs'
const rows=[{key:'r',source:'holdout',position:1,data:[876543,12,11]},
            {key:'s',source:'synthetic',position:4,data:[0,null,-0,2.123456789]},
            {key:'s2',source:'synthetic',position:7,data:[3,4]}]
test('step inspection preserves missing, zero and unequal windows without copying another sample',()=>{
 A.deepEqual(sampleValuesAt(rows,3).map(row=>row.value),[11,-0,null])
 A.deepEqual(sampleValuesAt(rows,0),[])
})
test('reviewed range export contains only actual visible synthetic values and blanks',()=>{
 const slice=reviewSyntheticSlice(rows,1,2,4)
 A.equal(slice.rowCount,6);A.equal(slice.missing,3)
 A.equal(slice.csv,'signal_slot,preview_window,step,value\n2,4,2,\n2,4,3,-0\n2,4,4,2.123456789\n2,7,2,4\n2,7,3,\n2,7,4,\n')
 A.equal(slice.examples.length,5)
 A.match(reviewSyntheticSlice(rows,1,0,2).error,/整数步/)
 A.match(reviewSyntheticSlice(rows.slice(0,1),1,1,2).error,/没有可导出/)
 A.match(reviewSyntheticSlice([{source:'synthetic',position:1,data:Array(6300).fill(0)}],0,1,6300).error,/过大/)
})

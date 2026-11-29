import test from 'node:test'
import assert from 'node:assert/strict'
import { openSliceSource, reviewCsvSlice, makeCsvSlice, digestBytes } from '../src/utils/contiguousCsvSlice.mjs'
const enc=text=>new TextEncoder().encode(text)
async function sample(){
  const data=Array.from({length:80},(_,i)=>[i<40?i:i+100,i===46?'00046.500':i,'-0.0'].join(','))
  const header='clock,"amplitude,mV\r\nchannel",neg'
  const raw=enc(header+'\r\n'+data.slice(0,40).join('\r\n')+'\r\n\r\n'+data.slice(40).join('\r\n'))
  const asset={source:'upload',source_csv_sha256:await digestBytes(raw),rows:80,source_schema:{version:1,time_column:1,header:'clock'},
    time_order:'ascending',cadence:{unit:'time_column_units',status:'irregular',typical:'1',intervals:79,outside_typical:1,
      inspection:{version:1,max_locations_per_direction:16,longer_count:1,shorter_count:0,other_intervals:0,
        frequency:[{interval:'1',count:78},{interval:'101',count:1}],
        locations:[{direction:'longer',from_csv_line:42,to_csv_line:44,interval:'101',deviation:'100'}]}}}
  return {raw,asset,data,header}
}
test('requires exact raw and manual column proof before physical record calculations',async()=>{
  const {raw,asset}=await sample()
  await assert.rejects(()=>openSliceSource(raw,{...asset,source_csv_sha256:'a'.repeat(64)}),/字节指纹不一致/)
  await assert.rejects(()=>openSliceSource(raw,{...asset,rows:78}),/记录数/)
  await assert.rejects(()=>openSliceSource(raw,{...asset,source_schema:{...asset.source_schema,header:'different'}}),/时间列/)
  const s=await openSliceSource(raw,asset)
  assert.deepEqual(s.gaps,[{before:40,after:41,from:42,to:44,interval:'101',unit:'time_column_units'}])
  assert.equal(reviewCsvSlice(s,0,50),null)
  assert.equal(reviewCsvSlice(s,56,50),null)
  assert.deepEqual(reviewCsvSlice(s,41,80),{first:41,last:80,count:40,train:32,holdout:8,firstLine:44,lastLine:83,trainEnd:75,holdoutStart:76,gaps:0})
  assert.equal(await makeCsvSlice(s,reviewCsvSlice(s,1,23)),null)
})
test('writes contiguous values and actual output SHA without raw data in the detached audit receipt',async()=>{
  const {raw,asset,data,header}=await sample(),source=await openSliceSource(raw,asset)
  const pair=await makeCsvSlice(source,reviewCsvSlice(source,41,80))
  assert.equal(pair.csv,header+'\r\n'+data.slice(40).join('\r\n')+'\r\n')
  assert.equal(pair.receipt.source_csv_sha256,asset.source_csv_sha256)
  assert.equal(pair.receipt.output_csv_sha256,await digestBytes(enc(pair.csv)))
  assert.equal(pair.receipt.manual_time_column,1)
  assert.equal(pair.receipt.proposed_basic_split.first_holdout_source_line,76)
  assert.ok(!JSON.stringify(pair.receipt).includes('00046.500'))
})

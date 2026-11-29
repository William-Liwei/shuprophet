import {test} from 'node:test'
import assert from 'node:assert/strict'
import {eligibleCsvCopy,verifiedCsvCopy} from '../src/utils/datasetCsvCopy.mjs'

const id='csv-000000000000', digest='0'.repeat(64)
test('CSV copy eligibility checks exact Basic-like identity, shape, and ownership',()=>{
  const row = {id, source_csv_sha256:digest, rows:24, columns:['负载'], source:'upload'}
  assert.equal(eligibleCsvCopy(row),true)
  for (const change of [{source:'demo'}, {id:'demo'}, {source_csv_sha256:'abc'}, {rows:23}, {columns:[]}])
    assert.equal(eligibleCsvCopy({...row,...change}),false)
})
test('download only permits exact selection, rows, byte size and CSV preview prefix',()=>{
  const cfg={dataset_id:id,source_csv_sha256:digest,indices:[1],labels:'names',row_index:false}
  const csv = '"负载, A"\r\n'+ '0.2\r\n'.repeat(24)
  const preview={...cfg,version:1,columns:['负载, A'],preview:[['0.2'],['0.2'],['0.2']], rows:24,bytes:Buffer.byteLength(csv),csv}
  assert.equal(verifiedCsvCopy(preview,cfg,24),preview)
  for(const change of [{rows:23},{indices:[0]},{bytes:csv.length},{columns:['secret']},
     {preview:[['1'],['2'],['3']]},{csv:csv.replace('0.2','0.1')},{labels:'aliases'}])
    assert.equal(verifiedCsvCopy({...preview,...change},cfg,24),null)
})

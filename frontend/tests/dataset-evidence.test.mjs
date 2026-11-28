import test from 'node:test'
import assert from 'node:assert/strict'
import { datasetEvidence } from '../src/utils/datasetEvidence.mjs'

test('source evidence uses distinct validated hashes and never copies observation fields',()=>{
  const source={id:'csv-12',name:'private.csv',columns:['POWER','TEMP'],rows:0,source_sha256:'A'.repeat(64),
    source_csv_sha256:'b'.repeat(64),preview:[[139847]],token:'never'}
  assert.deepEqual(datasetEvidence(source,'basic'),{
    schema:'shuprophet-source-evidence-v1',dataset_id:'csv-12',engine:'basic',fingerprint_scope:'numeric_matrix',
    source_sha256:'a'.repeat(64),source_csv_sha256:'b'.repeat(64),rows:0,columns:['POWER','TEMP'],
  })
})
test('unknown engines or unusable/partial fingerprints do not imply matrix scope',()=>{
  const dataset={id:'x',source_sha256:'untrusted',source_csv_sha256:'f'.repeat(64),rows:-1}
  assert.equal(datasetEvidence({id:'x',source_sha256:'x'},'basic'),null)
  const e=datasetEvidence(dataset,'other')
  assert.equal(e.engine,null)
  assert.equal(e.fingerprint_scope,'source_supplied_by_engine')
  assert.equal(e.source_sha256,null)
  assert.equal(e.rows,null)
})

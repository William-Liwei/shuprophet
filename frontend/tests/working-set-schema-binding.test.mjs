import test from 'node:test'
import assert from 'node:assert/strict'
import { workingIdentity } from '../src/utils/datasetWorkingSet.mjs'
import { previewWorkingSet, workingSetManifest } from '../src/utils/workingSetPortability.mjs'
const asset={id:'csv-aaaaaaaaaaaa',source:'upload',source_csv_sha256:'a'.repeat(64),source_binding_sha256:'b'.repeat(64),source_schema:{version:1,time_column:1,header:'clock'}}
test('portable raw matches cannot rebind an alternate temporal interpretation of the same file',()=>{
  const manifest=workingSetManifest([workingIdentity(asset)],[asset])
  const equivalent={...asset,id:'csv-bbbbbbbbbbbb'}
  const alternate={...equivalent,source_binding_sha256:'c'.repeat(64),source_schema:{version:1,time_column:2,header:'counter'}}
  const automatic={...equivalent};delete automatic.source_schema
  assert.equal(previewWorkingSet(manifest,[],[equivalent]).rows[0].state,'same-bytes')
  assert.equal(previewWorkingSet(manifest,[],[alternate]).rows[0].state,'missing')
  assert.equal(previewWorkingSet(manifest,[],[automatic]).rows[0].state,'missing')
  assert.equal(workingIdentity({...asset,source_binding_sha256:null}),null)
})

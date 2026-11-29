import test from 'node:test'
import assert from 'node:assert/strict'
import { workingSetManifest, parseWorkingSetManifest, previewWorkingSet } from '../src/utils/workingSetPortability.mjs'
const H=c=>c.repeat(64)
const a={id:'csv-aaaaaaaaaaaa',evidence:H('a'),source:'upload'},demo={id:'energy',evidence:H('b'),source:'demo'}
const same={id:'csv-bbbbbbbbbbbb',name:'renamed',source:'upload',source_csv_sha256:H('a'),source_sha256:H('f')}
const d={id:'energy',name:'a demo',source:'demo',source_sha256:H('b')}
const mark=(id,evidence)=>({id,evidence})
const manifest={kind:'shuprophet-data-shortlist',version:1,entries:[a,demo]}
test('portable shortlist contains only exact ordered evidence, rejects unrelated fields and duplicated identities',()=>{
  const artifact=workingSetManifest([mark(a.id,a.evidence),mark(demo.id,demo.evidence)],[d])
  assert.deepEqual(artifact,manifest)
  assert.deepEqual(parseWorkingSetManifest(JSON.stringify(artifact)).manifest,manifest)
  assert.match(parseWorkingSetManifest(JSON.stringify({...artifact,key:'not allowed'})).error,/不是支持/)
  assert.match(parseWorkingSetManifest(JSON.stringify({...artifact,entries:[a,{...a,id:'csv-cccccccccccc'}]})).error,/重复/)
})
test('readded upload by exact unique bytes gets new ID in order; stale exact original mark replaced without dropping others',()=>{
  const unrelated=mark('other',H('c')),current=[unrelated,mark(a.id,a.evidence)]
  const plan=previewWorkingSet(manifest,current,[d,same])
  assert.deepEqual(plan.rows.map(x=>x.state),['same-bytes','exact'])
  assert.deepEqual(plan.after,[mark(same.id,a.evidence),mark(d.id,demo.evidence),unrelated])
  assert.notEqual(plan.stamp,previewWorkingSet(manifest,current,[d]).stamp)
  assert.equal(previewWorkingSet(manifest,plan.after,[d,same]).same,true)
})
test('same ID conflicts, duplicate matches, matrix-only and full pins never silently substitute or truncate',()=>{
  const idConflict={...same,id:a.id,source_csv_sha256:H('c')}
  assert.equal(previewWorkingSet(manifest,[],[idConflict,same,d]).rows[0].state,'conflict')
  assert.equal(previewWorkingSet(manifest,[],[same,{...same,id:'csv-cccccccccccc'},d]).rows[0].state,'conflict')
  assert.equal(previewWorkingSet(manifest,[],[{...same,source_csv_sha256:H('d'),source_sha256:a.evidence},d]).rows[0].state,'missing')
  const pins=Array.from({length:8},(_,i)=>mark('existing-'+i,H('a')))
  const plan=previewWorkingSet(manifest,pins,[d,same])
  assert.equal(plan.over,true)
  assert.equal(plan.after.length,10)
})

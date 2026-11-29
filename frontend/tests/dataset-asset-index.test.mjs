import { test } from 'node:test'
import assert from 'node:assert/strict'
import { datasetAssetIndex as index } from '../src/utils/datasetAssetIndex.mjs'
const rows = [
  { id:'d1', source:'user_upload', name:'机组 10', created:'2026-06-30', rows:20, columns:['Wind_speed'], source_sha256:'ab1234'+'0'.repeat(58), source_csv_sha256:'ad9999'+'0'.repeat(58) },
  { id:'d2', source:'demo', name:'机组 2', created:'2026-06-29', rows:90, columns:['Power'] },
  { id:'d3', source:'other', name:'无日期', created:null, rows:null, columns:[] },
]
const ids = (filters) => index(rows,filters).map(row=>row.id)
test('asset finder normalizes name, column and both SHA-256 prefixes, and combines source filters',()=>{
  assert.deepEqual(ids({search:' ｗＩＮＤ  '}),['d1'])
  assert.deepEqual(ids({search:'２'}),['d2'])
  assert.deepEqual(ids({search:' AB1234 '}),['d1'])
  assert.deepEqual(ids({search:'AD9999',source:'upload'}),['d1'])
  assert.deepEqual(ids({search:'AD9999',source:'demo'}),[])
  assert.deepEqual(ids({search:'AD999'}),[])
  assert.deepEqual(ids({source:'other'}),['d3'])
})
test('asset sorting handles numeric names and unknown values without changing registry order',()=>{
  assert.deepEqual(ids({sort:'newest'}),['d1','d2','d3'])
  const byName=ids({sort:'name'})
  assert.ok(byName.indexOf('d2') < byName.indexOf('d1'))
  assert.deepEqual(ids({sort:'rows'}),['d2','d1','d3'])
  assert.deepEqual(rows.map(r=>r.id),['d1','d2','d3'])
})

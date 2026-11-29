import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readWorkingSet, workingIdentity, workingRows, WORKING_SET_LIMIT } from '../src/utils/datasetWorkingSet.mjs'
const hash = 'a'.repeat(64)
const data = (id,evidence=hash) => ({id,name:'same.csv',source:'upload',source_csv_sha256:evidence})
test('shortlist stores only bounded, exact, sanitized source identities',()=>{
  assert.equal(workingIdentity({id:'upload-1',source:'upload',source_sha256:hash}),null)
  assert.deepEqual(workingIdentity({id:'energy',source:'demo',source_sha256:hash}),{id:'energy',evidence:hash})
  assert.equal(workingIdentity(data('bad id')),null)
  const marks = Array.from({length:13},(_,n)=>({id:'data-'+n,evidence:hash,name:'secret.csv',token:'secret'}))
  const encoded=JSON.stringify([{id:'../../etc',evidence:hash},{id:'data-0',evidence:'bogus'},marks[0],...marks])
  const got=readWorkingSet(encoded)
  assert.equal(got.length,WORKING_SET_LIMIT)
  assert.deepEqual(got[0],{id:'data-0',evidence:hash})
  assert.deepEqual(readWorkingSet('[x'),[])
})
test('working set refuses ambiguous, same-name, or changed evidence',()=>{
  const a=data('a'), b=data('b'), wrong=data('a','b'.repeat(64))
  const marks=[workingIdentity(a),workingIdentity(b)]
  assert.deepEqual(workingRows(marks,[a,b]),[{id:'a',dataset:a},{id:'b',dataset:b}])
  assert.deepEqual(workingRows(marks,[a,wrong]),[{id:'a',dataset:null},{id:'b',dataset:null}])
  assert.deepEqual(workingRows(marks,[wrong,b]),[{id:'a',dataset:null},{id:'b',dataset:b}])
})

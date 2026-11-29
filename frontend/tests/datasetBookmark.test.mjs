import { test } from 'node:test'
import assert from 'node:assert/strict'
import { datasetBookmark, exactDatasetRoute } from '../src/utils/datasetBookmark.mjs'

test('bookmark links use only one exact known ID, never fall back to matching a name, and distinguish transient state',()=>{
  const a={id:'csv-1234567890ab',name:'same.csv'}, b={id:'csv-abcdef123456',name:'same.csv'}
  const ready={connected:true}
  assert.deepEqual(exactDatasetRoute(a.id),{path:'/datasets',query:{asset:a.id}})
  for(const bad of ['https://example.org','../../somewhere','hi?token=abc','a b',true,['energy','equipment']]) {
    assert.equal(exactDatasetRoute(bad),null)
    assert.equal(datasetBookmark(bad,[a,b],ready).state,'invalid')
  }
  assert.equal(datasetBookmark(undefined,[a,b],ready).state,'none')
  assert.equal(datasetBookmark(a.id,[a,b],{loading:true}).state,'checking')
  assert.equal(datasetBookmark(a.id,[a,b],{}).state,'offline')
  assert.equal(datasetBookmark(a.id,[b],ready).state,'missing')
  assert.equal(datasetBookmark(a.id,[a,a],ready).state,'ambiguous')
  assert.deepEqual(datasetBookmark(b.id,[a,b],ready).dataset,b)
})

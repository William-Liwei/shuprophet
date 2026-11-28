import test from 'node:test'
import assert from 'node:assert/strict'
import { BUNDLE_MAX_BYTES, comparePreferenceBundles, preferenceBundle, readPreferenceBundle } from '../src/utils/workspacePortable.mjs'

test('portable preferences include only the three public UI choices and ordered static routes',()=>{
 const bundle=preferenceBundle({density:'compact',motion:'reduce',shortcut:'none',token:'fixture-secret'},['/datasets','/help','/evaluate?job=not-allowed'])
 assert.deepEqual(bundle.settings,{density:'compact',motion:'reduce',shortcut:'none'})
 assert.deepEqual(bundle.pins,['/datasets','/help'])
 const raw=JSON.stringify(bundle)
 assert.doesNotMatch(raw,/fixture|job=|token/)
 assert.deepEqual(readPreferenceBundle('\uFEFF'+raw),{bundle})
 assert.deepEqual(comparePreferenceBundles(bundle,preferenceBundle({},['/help','/datasets'])),['density','motion','shortcut','pins'])
 assert.deepEqual(comparePreferenceBundles(bundle,bundle),[])
})
test('foreign, oversized, future, secret and invalid preference files never produce an import',()=>{
 const ok=preferenceBundle({},['/datasets'])
 for(const bad of [
  'notjson','x'.repeat(BUNDLE_MAX_BYTES+1),JSON.stringify({...ok,secret:'hidden'}),JSON.stringify({...ok,kind:'my-experiment'}),
  JSON.stringify({...ok,version:2}),JSON.stringify({...ok,pins:['/help#jump']}),
  JSON.stringify({...ok,pins:['/datasets','/datasets']}),JSON.stringify({...ok,settings:{...ok.settings,motion:'always'}}),
  JSON.stringify({...ok,settings:{...ok.settings,secret:'do-not-copy'}}),
 ]) assert.equal(typeof readPreferenceBundle(bad).error,'string')
})

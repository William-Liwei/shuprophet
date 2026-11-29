import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intakeReview } from '../src/utils/datasetIntakeReview.mjs'

const hex = char => char.repeat(64)
const c = {name:'new.csv',rows:40,columns:['x'],time_order:'absent',source_csv_sha256:hex('a'),source_sha256:hex('b')}
const x = {...c,id:'csv-000000abcdef',name:'existing.csv',match:'bytes',has_experiments:true}
const y = {...c,id:'csv-111111abcdef',name:'diff.csv',source_csv_sha256:hex('c'),match:'matrix',has_experiments:false}
const z = {...c,id:'csv-222222abcdef',source_csv_sha256:hex('d'),source_sha256:hex('e'),match:'name',has_experiments:false}
const packageFor = (...matches) => ({candidate:c,matches,quota:{used:3,limit:24}})
test('intake preview verifies three exact provenance classes without guessing or accepting duplicate IDs',()=>{
  assert.equal(intakeReview(packageFor(x,y,z)).matches.length,3)
  assert.equal(intakeReview(packageFor(x,{...y,id:x.id})),null)
  assert.equal(intakeReview(packageFor({...y,match:'bytes'})),null)
  assert.equal(intakeReview(packageFor({...z,name:'the-same-is-not-true.csv'})),null)
  assert.equal(intakeReview({...packageFor(x),quota:{used:0,limit:24}}),null)
  assert.equal(intakeReview({...packageFor(x),candidate:{...c,source_csv_sha256:'ab'}}),null)
})

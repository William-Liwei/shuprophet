import test from 'node:test'
import assert from 'node:assert/strict'
import { annotationIdentity, annotationFromInputs, matchingAnnotation, annotationMap, portableAnnotation, previewAnnotation, replaceAnnotation } from '../src/utils/experimentAnnotations.mjs'
const job={id:'demo-123456789abc',kind:'generate',status:'completed',created:'2026-11-28T20:00:00.123456+00:00',config:{dataset_id:'energy',discovery_id:'demo-123456789abb'}}
const id=annotationIdentity(job), value={tags:['基线','QA'],note:'两行\n仅自己可见'}
test('normalizes local tags while requiring exact record, source and owning process',()=>{
  assert.ok(id)
  assert.deepEqual(annotationFromInputs('基线，ｑａ, QA','两行\r\n仅自己可见'),value)
  assert.equal(annotationFromInputs('x,x2,x3,x4,x5,x6,x7','x'),null)
  assert.equal(annotationFromInputs('qa','\u202E'),null)
  const rows=replaceAnnotation([],id,value)
  assert.equal(matchingAnnotation(rows,{...job,config:{...job.config,discovery_id:'demo-123456789aaa'}}),null)
  assert.equal(matchingAnnotation(rows,{...job,status:'failed'}),null)
  assert.deepEqual(matchingAnnotation(rows,job),value)
  assert.deepEqual(annotationMap(JSON.stringify({process:'a',items:rows}),'b'),[])
  assert.deepEqual(annotationMap(JSON.stringify({process:'a',items:rows}),'a'),rows)
  assert.deepEqual(replaceAnnotation(rows,id,{tags:[],note:''}),[])
})
test('private note is opt-in, missing note preserves the local one, and imports reject unrelated identity or extra fields',()=>{
  const artifact=portableAnnotation(id,value)
  assert.equal(Object.hasOwn(artifact,'note'),false)
  assert.deepEqual(previewAnnotation(JSON.stringify(artifact),id,{note:'本机'}),{value:{tags:value.tags,note:'本机'},includesNote:false})
  assert.deepEqual(previewAnnotation(JSON.stringify(portableAnnotation(id,value,true)),id,null),{value,includesNote:true})
  assert.match(previewAnnotation(JSON.stringify(artifact),{...id,created:'2026-11-28T20:00:00Z'},null).error,/不属于/)
  assert.match(previewAnnotation(JSON.stringify({...artifact,token:'extra'}),id,null).error,/不是/)
  assert.match(previewAnnotation(JSON.stringify({...artifact,note:'a'.repeat(501)}),id,null).error,/超出/)
})

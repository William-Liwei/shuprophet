import {test} from 'node:test'
import A from 'node:assert/strict'
import {readQualityShelf,verifiedQualityPin,qualityPinLocation,qualityPinEqual} from '../src/utils/qualityShelf.mjs'
const job={id:'demo-123456abcdef',created:'2026-11-28T01:02:03+00:00',status:'completed',kind:'generate',
 config:{dataset_id:'energy',discovery_id:'demo-000000000001'},result:{method:'basic-resample-noise-v1',evaluation:{},columns:['private data','y'],tail_runs:{}}}
test('shelf refuses to guess changed channels, result identity, or unsupported chapters',()=>{
 const item=verifiedQualityPin(job,1,'quality-tail-runs')
 A.ok(item)
 A.equal(verifiedQualityPin(job,2,'quality-tail-runs'),null)
 A.equal(verifiedQualityPin(job,1,'quality-increments'),null)
 A.equal(qualityPinEqual(item,verifiedQualityPin({...job,created:'2026-11-28T05:20:00+00:00'},1,'quality-tail-runs')),false)
 A.deepEqual(qualityPinLocation(item),{path:'/evaluate',query:{job:job.id,channel:'1'},hash:'#quality-tail-runs'})
})
test('bookmarks are session scoped, strict in schema and deduplicated without storing labels or arbitrary links',()=>{
 const pin=verifiedQualityPin(job,0,'quality-copying')
 const malicious={...pin,path:'https://no',token:'private'}
 const raw=JSON.stringify({process:'p',items:[malicious,pin,{...pin,section:'https://no'},{...pin,channel:-1}]})
 A.deepEqual(readQualityShelf(raw,'p'),[pin])
 A.deepEqual(readQualityShelf(raw,'p2'),[])
 A.doesNotMatch(JSON.stringify(readQualityShelf(raw,'p')),/private data|https|token/)
})

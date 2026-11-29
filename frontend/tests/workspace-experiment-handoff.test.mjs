import test from 'node:test'
import assert from 'node:assert/strict'
import { eligibleHandoff, handoffRecord, handoffPacket, parseHandoffPacket, matchHandoffRecord } from '../src/utils/workspaceExperimentHandoff.mjs'
const source={id:'demo-aaaaaaaaaaaa',kind:'discover',status:'completed',created:'2025-10-12T01:00:01.12345+00:00',config:{dataset_id:'energy',window:16,stride:8,columns:['hidden-field-name']},result:{raw_values:[1,2]},token:'private'}
const done={id:'demo-bbbbbbbbbbbb',kind:'generate',status:'completed',created:'2025-10-12T02:00:01.12345+00:00',config:{dataset_id:'energy',discovery_id:source.id,count:8,seed:0,strength:.08,target:0},result:{raw:[5]}}
test('summaries omit private fields but authenticate the exact complete selected recipe',async()=>{
  const entries=[await handoffRecord(done),await handoffRecord(source)],raw=JSON.stringify(handoffPacket(entries))
  assert.ok(!raw.includes('hidden-field-name')&&!raw.includes('result')&&!raw.includes('token'))
  assert.equal(entries[0].parameters.seed,0);assert.equal(entries[0].parameters.target,0)
  const r=parseHandoffPacket(raw)
  assert.deepEqual(r.packet.entries,entries)
  assert.equal(await matchHandoffRecord(entries[1],source),'exact')
  assert.equal(await matchHandoffRecord(entries[1],{...source,config:{...source.config,columns:['different']}}),'changed')
  assert.equal(await matchHandoffRecord(entries[1],null),'missing')
  assert.equal(eligibleHandoff({...source,status:'failed'}),false)
})
test('restoration rejects invalid identity, cross-dataset dependencies, duplicates, extra fields and oversized packs',async()=>{
  const a=await handoffRecord(source),b=await handoffRecord(done),encode=x=>JSON.stringify(handoffPacket(x))
  assert.match(parseHandoffPacket(encode([a,a])).error,/重复/)
  assert.match(parseHandoffPacket(encode([{...a,report_url:'https://example.invalid'}])).error,/无效/)
  assert.match(parseHandoffPacket(encode([{...a,id:[a.id]}])).error,/无效/)
  assert.match(parseHandoffPacket(encode([a,{...b,dataset_id:'equipment'}])).error,/来源/)
  assert.match(parseHandoffPacket('x'.repeat(17000)).error,/太大/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeSchema, loadCandidateSchema, mapCandidateRoles, originalColumns, schemaReceipt } from '../src/utils/csvSchemaDrift.mjs'
test('exact names and relative order distinguish only insertion from swaps and find only unambiguous spelling hints',()=>{
  const reference=mapCandidateRoles(['time','Alpha','b','c'])
  const candidate=mapCandidateRoles(['time','c','b','alpha','new'])
  const view=analyzeSchema(reference,candidate)
  assert.deepEqual(view.onlyA.map(x=>x.name),['Alpha'])
  assert.deepEqual(view.onlyB.map(x=>x.name),['alpha','new'])
  assert.deepEqual(view.same.filter(x=>x.reordered).map(x=>x.a.name),['b','c'])
  assert.deepEqual(view.close.map(x=>[x.a.name,x.b.name]),[['Alpha','alpha']])
  assert.equal(analyzeSchema(reference,mapCandidateRoles(['time','New','Alpha','b','c'])).same.some(x=>x.reordered),false)
  const roles=analyzeSchema(reference,mapCandidateRoles(['time','c','b','alpha','new'],3))
  assert.deepEqual(roles.same.filter(x=>x.role_changed).map(x=>x.a.name),['time','b'])
  const rec=schemaReceipt({reference:{source_csv_sha256:'a'.repeat(64)},candidateSha:'b'.repeat(64),manualColumn:3,report:roles,validation:'passed'})
  assert.deepEqual(rec.possible_name_only_changes,[[2,4]])
  assert.ok(!JSON.stringify(rec).includes('Alpha'))
})
test('ambiguous auto roles and duplicate raw names never silently choose a field',async()=>{
  assert.equal(mapCandidateRoles(['time','datetime','x']),null)
  assert.equal(mapCandidateRoles(['time','datetime','x'],2)[1].role,'time')
  assert.equal(originalColumns([{index:2,name:'x',role:'numeric'}]),null)
  await assert.rejects(()=>loadCandidateSchema(new TextEncoder().encode('time,x,x\n1,2,3')),/重复/)
  const p=await loadCandidateSchema(new TextEncoder().encode('time,"Raw, header"\r\n1,2'))
  assert.equal(p.header[1],'Raw, header');assert.match(p.sha,/^[a-f0-9]{64}$/)
})

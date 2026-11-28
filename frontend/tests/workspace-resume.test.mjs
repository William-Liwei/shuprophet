import test from 'node:test'
import assert from 'node:assert/strict'
import { nextWorkspaceAction, recentDestination, recentRuns } from '../src/utils/workspaceResume.mjs'
const d = {id:'energy'}
const single = (id, kind, status, created, config={dataset_id:'energy'}) => ({id,kind,status,created,config})
const found = single('find-1','discover','completed','2026-01-01')
const generated = single('generate-1','generate','completed','2026-01-02',{discovery_id:'find-1'})
const other = single('other-1','generate','completed','2026-01-06',{dataset_id:'equipment'})
const pending = single('find-2','discover','running','2026-01-04')
const failed = single('generate-fail','generate','failed','2026-01-05')

test('resume selects only this dataset through either the explicit source or exact upstream job', () => {
  assert.equal(nextWorkspaceAction(undefined, [found]).path, '/datasets')
  assert.equal(nextWorkspaceAction(d, [other]).path, '/discover')
  assert.equal(nextWorkspaceAction(d, [found, other]).path, '/generate')
  assert.equal(nextWorkspaceAction(d, [found, other, generated]).job, generated)
  assert.equal(nextWorkspaceAction(d, [found, other, generated, failed]).job, failed)
  assert.equal(nextWorkspaceAction(d, [found, other, generated, failed, pending]).job, pending)
})

test('recent records sort by actual time, reject invalid identifiers and pin report destinations', () => {
  assert.deepEqual(recentRuns([pending, {...found,id:'invalid link'}, found, generated, other], 2), [other,pending])
  assert.deepEqual(recentDestination(generated,false),{path:'/evaluate',query:{job:'generate-1'}})
  assert.deepEqual(recentDestination(failed,true),{path:'/experiments',query:{job:'generate-fail'}})
  assert.deepEqual(recentDestination(found,false),{path:'/experiments',query:{job:'find-1'}})
  assert.deepEqual(recentDestination(found,true),{path:'/discover',select:true})
})

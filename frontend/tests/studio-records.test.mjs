import test from 'node:test'
import assert from 'node:assert/strict'
import { browserStore, datasetRecords, jobRecord, mergeJobs, rememberJob, refreshRememberedJobs, combineJobLists } from '../src/utils/studioRecords.mjs'

const job = (id, status, rest = {}) => ({ id, kind: 'discover', status, config: {}, ...rest })
test('stale lists cannot remove a queued submission or roll completed jobs back', () => {
  const completed = job('d1', 'completed', { result: { clusters: [] } })
  assert.deepEqual(mergeJobs([completed, job('d2', 'queued')], [job('d1', 'running')]), [completed, job('d2', 'queued')])
  assert.deepEqual(mergeJobs([job('d3', 'queued')], [job('d3', 'running')]), [job('d3', 'running')])
  assert.deepEqual(mergeJobs([completed], [job('d1', 'completed')]), [completed])
})
test('bad records and unavailable storage do not crash the workspace', () => {
  assert.deepEqual(datasetRecords([null, { id: 'A', name: 'Power' }, 10]), [{ id: 'A', name: 'Power' }])
  assert.equal(jobRecord({ id: 'broken', status: 'queued' }), null)
  assert.equal(browserStore('missingStorage', 'test'), '')
})

test('exact historical run and its source stay queryable outside the 150 recent records', () => {
  const numeric = i => job('recent-' + i, 'completed', { created: '2026-11-28' })
  const old = job('archive', 'completed', { created: '2025-01-01', result: { metric: 0 } })
  const source = job('archive-source', 'completed', { created: '2025-01-01' })
  const recent = Array.from({ length: 150 }, (_, i) => numeric(i))
  assert.equal(mergeJobs(recent, [old]).some(row => row.id === old.id), false)
  let cache = rememberJob(rememberJob(new Map(), old), source)
  cache = refreshRememberedJobs(cache, [job('archive', 'running')])
  assert.deepEqual(combineJobLists(recent, cache).slice(-2), [old, source])
  cache = rememberJob(cache, old, 2) // touch the older of the two entries
  cache = rememberJob(cache, job('another-archived-job', 'failed'), 2)
  assert.deepEqual([...cache.keys()], [old.id, 'another-archived-job'])
})

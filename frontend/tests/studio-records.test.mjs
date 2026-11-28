import test from 'node:test'
import assert from 'node:assert/strict'
import { browserStore, datasetRecords, jobRecord, mergeJobs } from '../src/utils/studioRecords.mjs'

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

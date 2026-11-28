import test from 'node:test'
import assert from 'node:assert/strict'
import { filterJobs, isJobId, jobDatasetId } from '../src/utils/studioLineage.mjs'

const d = { id: 'discovery-1', kind: 'discover', status: 'completed', config: { dataset_id: 'data-1' } }
const g = { id: 'generation-1', kind: 'generate', status: 'failed', config: { discovery_id: d.id } }
test('generation lineage falls back to its exact source without borrowing another dataset', () => {
  assert.equal(jobDatasetId(g, [d]), 'data-1')
  assert.equal(jobDatasetId(g, []), '')
  assert.equal(jobDatasetId({ ...g, config: { ...g.config, dataset_id: 'data-2' } }, [d]), 'data-2')
})
test('registry searches names, experiment identifiers and recorded source IDs', () => {
  const datasets = [{ id: 'data-1', name: '风速' }]
  assert.deepEqual(filterJobs([g, d], datasets, { query: '风速', status: 'failed' }), [g])
  assert.deepEqual(filterJobs([g, d], datasets, { query: 'DISCOVERY-1', kind: 'generate' }), [g])
  assert.deepEqual(filterJobs([g, d], datasets, { dataset: 'unknown' }), [])
  assert.equal(isJobId('historical-2026_run9'), true)
  assert.equal(isJobId('../x'), false)
})

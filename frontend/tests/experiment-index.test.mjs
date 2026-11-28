import assert from 'node:assert/strict'
import test from 'node:test'
import { indexExperiments } from '../src/utils/experimentIndex.mjs'

const data = [{ id: 'A', name: '台北 负载' }, { id: 'B', name: '设备 数据' }]
const records = [
  { id: 'source-1', kind: 'discover', status: 'completed', config: { dataset_id: 'A' }, created: '2025-01-01T00:00:00Z' },
  { id: 'old-01', kind: 'generate', status: 'completed', config: { discovery_id: 'source-1' }, created: '2025-03-02T00:00:00Z' },
  { id: 'later-02', kind: 'generate', status: 'completed', config: { discovery_id: 'source-1' }, created: '2025-05-01T00:00:00Z' },
  { id: 'running-03', kind: 'generate', status: 'running', config: { discovery_id: 'source-2', dataset_id: 'B' }, created: '2025-03-01T00:00:00Z' },
  { id: 'queued-04', kind: 'generate', status: 'queued', config: { discovery_id: 'source-1', dataset_id: 'A' }, created: '2025-02-01T00:00:00Z' },
  { id: 'unknown-date', kind: 'generate', status: 'completed', config: { discovery_id: 'source-1', dataset_id: 'A' }, created: 'bogus' },
]
const ids = options => indexExperiments(records, data, options).map(job => job.id)
test('AND keywords search across compatible case and fullwidth text, dataset and source independently', () => {
  assert.deepEqual(ids({ query: '台北   ＯＬＤ-０１' }), ['old-01'])
  assert.deepEqual(ids({ query: 'SOURCE-1  负载', status: 'queued', kind: 'generate' }), ['queued-04'])
  assert.deepEqual(ids({ query: '设备 OLD-01' }), [])
})
test('same source scopes generation only alongside dataset and status filters', () => {
  assert.deepEqual(ids({ source: 'source-1', status: 'completed' }), ['later-02','old-01','unknown-date'])
  assert.deepEqual(ids({ source: 'source-1', dataset: 'B' }), [])
  assert.deepEqual(ids({ source: 'source-1', kind: 'discover' }), [])
})
test('oldest and active prioritize the right runs; unknown dates never masquerade as earliest', () => {
  assert.deepEqual(ids({ sort: 'oldest' }), ['source-1','queued-04','running-03','old-01','later-02','unknown-date'])
  assert.deepEqual(ids({ sort: 'active' }), ['running-03','queued-04','later-02','old-01','source-1','unknown-date'])
  assert.deepEqual(records.slice(0, 3).map(j => j.id), ['source-1','old-01','later-02'])
})

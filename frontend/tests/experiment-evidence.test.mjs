import test from 'node:test'
import assert from 'node:assert/strict'
import { measure, displayCount, previewWindows, channelOf, columnsOf, compareChannel, coverageComparison, histogramChannel, relativeGain } from '../src/components/studio/experimentEvidence.mjs'
test('metric distinguishes valid zero from absent, corrupt, or out-of-range values', () => {
  for (const value of [null, undefined, '0', '', NaN, Infinity, -2, false, {}, 1.1]) assert.equal(measure(value, String, 0, 1), '未提供')
  assert.equal(measure(0, String, 0, 1), '0')
  assert.equal(displayCount(0, String), '0')
  assert.equal(displayCount(2.5, String), '未提供')
  assert.match(relativeGain({ trtr_mae: 0, augmentation_gain_percent: null }), /基线误差为零/)
  assert.equal(relativeGain({ trtr_mae: 3, augmentation_gain_percent: null }), '未提供相对变化')
  assert.match(relativeGain({ augmentation_gain_percent: 0 }), /未观察到误差变化/)
})
test('malformed curves and empty coverage do not synthesize zeros or shift channel alignment', () => {
  const cols = columnsOf({ columns: [null, 'wind'] })
  assert.equal(channelOf(cols, 0), 1)
  assert.deepEqual(compareChannel({ real: [[0, 0], [8, NaN]], synthetic: [[0, 1], [0, 2]] }, 1)?.real, [0, null])
  assert.equal(compareChannel({ real: [[0]], synthetic: [] }, 0), null)
  assert.equal(histogramChannel([{ centers: [0, 1], real: [0, 1], synthetic: [1] }], 0), null)
  assert.equal(coverageComparison({ train_counts: [5, 2], holdout_counts: [0, 0], synthetic_counts: [0, 1] }), null)
  assert.deepEqual(coverageComparison({ train_counts: [5, 2], holdout_counts: [0, 4], synthetic_counts: [9, 3] })?.real, [0, 100])
  assert.deepEqual(previewWindows({ real: [null], synthetic: [null, [[0, 0]]] }, 1), { holdout: undefined, synth: [{ index: 1, data: [0] }] })
})

import { generationProvenance } from '../src/components/studio/experimentEvidence.mjs'
test('generation provenance ignores newer source or matching IDs belonging to another dataset', () => {
  const job = { config: { dataset_id: 'dataset-1', discovery_id: 'older', target: 0 } }
  const original = { id: 'older', kind: 'discover', status: 'completed', config: { dataset_id: 'dataset-1' }, result: { train_windows: 54, holdout_windows: 12, clusters: [{ id: 0, name: '低负载' }] } }
  const newer = { ...original, id: 'latest', result: { train_windows: 31, holdout_windows: 4 } }
  const wrong = { ...original, config: { dataset_id: 'dataset-2' } }
  const lookup = generationProvenance(job, [newer, wrong, original], [{ id: 'dataset-2', name: 'new' }, { id: 'dataset-1', name: 'right' }])
  assert.equal(lookup.dataset.name, 'right')
  assert.equal(lookup.cluster.name, '低负载')
  assert.equal(lookup.holdout, 12)
  const missing = generationProvenance(job, [newer, wrong], [])
  assert.equal(missing.discovery, undefined)
  assert.equal(missing.holdout, undefined)
  assert.equal(missing.target, 0)
})

import { reviewSelection } from '../src/components/studio/experimentEvidence.mjs'
test('an explicit review link can resolve only its exact generation; a stale or malformed link never substitutes the current job', () => {
  const current = { kind: 'generate', id: 'current' }
  const historical = { kind: 'generate', id: 'historical' }
  const jobs = [current, historical, { kind: 'discover', id: 'not-generation' }]
  assert.equal(reviewSelection(undefined, jobs, current).job, current)
  assert.equal(reviewSelection('historical', jobs, current).job, historical)
  for (const key of ['missing', 'not-generation', null, ['historical', 'current']]) {
    assert.deepEqual(reviewSelection(key, jobs, current), { pinned: true, job: null })
  }
})

import { chartEvidenceTable } from '../src/components/studio/experimentEvidence.mjs'
test('accessible table carries all plotted values and does not replace gaps with zero', () => {
  const table = chartEvidenceTable({ xAxis: { data: ['0.25', '1.25', '2.25'] }, series: [
    { name: '源数据留出集', data: [0, null, .12] }, { name: '合成数据', data: [2, 4] },
  ] })
  assert.deepEqual(table.headers, ['源数据留出集', '合成数据'])
  assert.deepEqual(table.rows, [
    { label: '0.25', values: ['0', '2'] }, { label: '1.25', values: ['未提供', '4'] }, { label: '2.25', values: ['0.12', '未提供'] },
  ])
})

test('portable provenance is accepted only when both the generation and dataset reference match', () => {
  const generation = {
    config: { discovery_id: 'discover-abc', dataset_id: 'd1', target: null },
    result: { discovery: { id: 'discover-abc', config: { dataset_id: 'd1', columns: ['load', 'temp'], window: 64, stride: 32 }, train_windows: 172, holdout_windows: 43 } },
  }
  const portable = generationProvenance(generation, [], [])
  assert.equal(portable.recipeConfig.stride, 32)
  assert.equal(portable.train, 172)
  assert.equal(portable.holdout, 43)
  assert.equal(generationProvenance({ ...generation, config: { ...generation.config, dataset_id: 'other' } }, [], []).embedded, null)
  assert.equal(generationProvenance({ ...generation, config: { ...generation.config, discovery_id: 'other' } }, [], []).embedded, null)
})

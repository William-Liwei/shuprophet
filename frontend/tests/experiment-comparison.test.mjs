import assert from 'node:assert/strict'
import test from 'node:test'
import { comparisonCandidates, comparisonQuery, generationComparison } from '../src/utils/experimentComparison.mjs'

const source = { id: 'source-main', kind: 'discover', status: 'completed', config: { dataset_id: 'data', columns: ['load', 'temp'] } }
const job = (id, { config = {}, result = {}, ...extra } = {}) => ({
  id, kind: 'generate', status: 'completed', engine: '鼠先知引擎-基础版',
  config: { dataset_id: 'data', discovery_id: 'source-main', target: null, seed: 0, count: 96, strength: .08, ...config },
  result: { columns: ['load', 'temp'], evaluation: { wasserstein_mean: 0, coverage: { ratio: .5 }, utility: { augmented_mae: .42 } }, ...result },
  ...extra,
})

test('comparison links reject malformed and duplicate ID shapes and never infer a missing side', () => {
  assert.deepEqual(comparisonQuery({ job: 'current' }), { open: false, left: '', right: '', error: '' })
  assert.deepEqual(comparisonQuery({ compareA: 'old' }), { open: true, left: 'old', right: '', error: '' })
  assert.match(comparisonQuery({ compareA: 'a', compareB: 'a' }).error, /不同/)
  assert.match(comparisonQuery({ compareA: ['a','a'], compareB: 'b' }).error, /无效/)
  assert.match(comparisonQuery({ compareA: '../a', compareB: 'b' }).error, /无效/)
  assert.match(comparisonQuery({ compareA: null, compareB: 'b' }).error, /无效/)
})

test('a same-source comparison identifies one recorded change and valid differences without inventing missing metrics', () => {
  const a = job('original'), b = job('new', { config: { target: 0 },
    result: { evaluation: { wasserstein_mean: .125, acf_mae: -1, spectral_js_distance: 2, coverage: { ratio: .75 }, utility: { augmented_mae: .3 } } } })
  const result = generationComparison(a, b, source)
  assert.equal(result.deltas, true)
  assert.equal(result.completeControls, true)
  assert.deepEqual(result.changed.map(row => row.key), ['target'])
  const metrics = Object.fromEntries(result.metrics.map(row => [row.key, [row.a, row.b, row.delta]]))
  assert.deepEqual(metrics.wasserstein_mean, [0, .125, .125])
  assert.deepEqual(metrics['coverage.ratio'], [.5, .75, .25])
  assert.deepEqual(metrics.acf_mae, [null, null, null])
  assert.deepEqual(metrics.spectral_js_distance, [null, null, null])
  assert.deepEqual(metrics['utility.augmented_mae'], [.42, .3, null])
  assert.equal(generationComparison(b, a, source).metrics[0].delta, -.125)
})

test('different discovery IDs, conflicting dataset, incomplete runs and self-comparison are rejected', () => {
  assert.match(generationComparison(job('one'), job('two', { config: { discovery_id: 'other' } }), source).error, /同一结构/)
  assert.match(generationComparison(job('one'), job('two', { config: { dataset_id: 'other' } }), source).error, /数据集不一致/)
  assert.match(generationComparison(job('one'), job('two'), { ...source, config: { dataset_id: 'wrong' } }).error, /数据集不一致/)
  assert.match(generationComparison(job('one'), job('two', { status: 'running' }), source).error, /已完成/)
  assert.match(generationComparison(job('one'), job('one'), source).error, /不同/)
})

test('unversioned, changed column order and missing lineage are never presented as comparable deltas', () => {
  const a = job('a')
  for (const b of [
    job('b', { engine: '未记录' }),
    job('b', { result: { method: 'incompatible-v3' } }),
    job('b', { result: { columns: ['temp', 'load'] } }),
    job('b', { result: { columns: ['load'] } }),
  ]) {
    const result = generationComparison(a, b, source)
    assert.equal(result.deltas, false)
    assert.ok(result.reasons.length)
    assert.ok(result.metrics.every(row => row.delta === null))
  }
  const missing = job('b', { config: { dataset_id: null, strength: undefined } })
  assert.equal(generationComparison(a, missing, null).deltas, false)
  const recovered = generationComparison(a, missing, source)
  assert.equal(recovered.deltas, true)
  assert.equal(recovered.completeControls, false)
  assert.equal(recovered.changed.length, 0)
})

test('candidate picker lists only completed known same-source matches without replacing archived selections', () => {
  const anchor = job('anchor')
  const matching = job('match'), cross = job('cross', { config: { discovery_id: 'other' } }), pending = job('wait', { status: 'queued' })
  const malformed = job('../bad')
  assert.deepEqual(comparisonCandidates([anchor, matching, cross, pending, malformed], anchor), [matching])
  assert.deepEqual(comparisonCandidates([matching], null), [])
})

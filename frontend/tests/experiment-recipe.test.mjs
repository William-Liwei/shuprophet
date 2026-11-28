import test from 'node:test'
import assert from 'node:assert/strict'
import { generationRecipe, recipeTarget, validSource } from '../src/components/studio/experimentRecipe.mjs'
const job = { id: 'discovery-1', status: 'completed', config: { dataset_id: 'd1', window: 24, columns: ['power'] }, result: { clusters: [{ id: 0 }, { id: 3 }] } }
const form = { count: 48, seed: 0, strength: .08, target: '0' }
test('replays a valid target incl. zero only in the source experiment and dataset', () => {
  assert.deepEqual(generationRecipe(job, 'd1', form).payload, { discovery_id: 'discovery-1', count: 48, seed: 0, strength: .08, target: 0 })
  assert.ok(generationRecipe(job, 'd2', form).error)
  assert.ok(generationRecipe(job, 'd1', { ...form, target: '2' }).error)
  assert.equal(generationRecipe(job, 'd1', { ...form, target: 'all' }).payload.target, null)
  for (const value of ['', ' 0', ['0'], '00', '0x0', 'nonsense']) assert.equal(recipeTarget(value, job), null)
})
test('rejects bad controls and incomplete pinned discovery', () => {
  for (const change of [{ count: '' }, { count: 8.5 }, { seed: -1 }, { strength: NaN }, { strength: .4 }])
    assert.ok(generationRecipe(job, 'd1', { ...form, ...change }).error)
  assert.equal(validSource({ ...job, result: null }, 'd1'), false)
})

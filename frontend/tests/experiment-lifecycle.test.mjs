import test from 'node:test'
import assert from 'node:assert/strict'
import { basicJobQuota, exactRemovalPreview } from '../src/utils/experimentLifecycle.mjs'
const meter = { used: 0, limit: 60, scope: 'basic-process', individual_removal: true }
test('only a consistent full Basic process index makes counts authoritative', () => {
  assert.deepEqual(basicJobQuota(meter, []), { used: 0, limit: 60, remaining: 60, removable: true })
  for (const invalid of [{ limit: 0 }, { used: -1 }, { used: 61 }, { used: 2, scope: 'page' }, { individual_removal: 'true' }]) {
    assert.equal(basicJobQuota({ ...meter, ...invalid }), null)
  }
  assert.equal(basicJobQuota({ ...meter, used: 1 }, []), null)
  assert.equal(basicJobQuota({ ...meter, used: 2 }, [{ id: 'duplicate' }, { id: 'duplicate' }]), null)
  assert.equal(basicJobQuota({ ...meter, used: 1 }, [{ id: '<a>' }]), null)
  assert.equal(basicJobQuota({ ...meter, used: 60, individual_removal: false }).remaining, 0)
})
test('confirmation comes from a fresh exact preview, never a mismatched or protected record', () => {
  const id = 'demo-988888888888'
  const ready = { id, kind: 'discover', dataset_id: 'csv-1', dataset_name: 'staged', created: '2026-11-28T12:00:00Z', dependents: [], token: 'a'.repeat(64) }
  assert.equal(exactRemovalPreview(ready, id).token, ready.token)
  assert.equal(exactRemovalPreview(ready, 'different'), null)
  const protectedEntry = { ...ready, dependents: ['generated'], token: null }
  assert.deepEqual(exactRemovalPreview(protectedEntry, id).dependents, ['generated'])
  assert.equal(exactRemovalPreview({ ...protectedEntry, token: ready.token }, id), null)
  assert.equal(exactRemovalPreview({ ...ready, dependents: [id] }, id), null)
  assert.equal(exactRemovalPreview({ ...ready, created: 'unknown' }, id), null)
  assert.equal(exactRemovalPreview({ ...ready, token: null }, id), null)
})

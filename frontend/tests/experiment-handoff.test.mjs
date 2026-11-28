import assert from 'node:assert/strict'
import test from 'node:test'
import { exactExperimentInput, portableRecipe } from '../src/utils/experimentHandoff.mjs'

const here = 'https://studio.example'
const parse = text => exactExperimentInput(text, here, '/studio/experiments')
test('full experiment links only yield a single exact same-workspace index ID', () => {
  for (const text of ['example.old-1', ' example.old-1 ', '/studio/experiments?job=example.old-1', here + '/studio/experiments/?job=example.old-1&source=parent']) {
    assert.equal(parse(text), 'example.old-1')
  }
  for (const text of ['/studio/experiments?job=a&job=b', '/studio/experiments?compareA=a&compareB=b', '/experiments?job=a',
    '/studio/experiments?job=%2Fetc', 'https://other.example/studio/experiments?job=a',
    'https://secret:foo@studio.example/studio/experiments?job=a', '/studio/experiments?job=a%00', '//studio.example/studio/experiments?job=a',
  ]) assert.equal(parse(text), '', text)
})

test('portable recipe records identity and only validated, originally visible settings', () => {
  const recipe = portableRecipe({ id:'run-a', kind:'generate', status:'completed',
    config:{ dataset_id:'data-1', discovery_id:'source-1', count:96, seed:0, target:0, strength:.08, columns:['time', 'load'],
      model_key:'cannot-leave', window:{ secret:'not exported' }, stride:NaN },
    result:{ real:[1,2] }, internalPath:'/private/path' })
  assert.deepEqual(recipe, { format:'shuprophet-experiment-recipe-v1', experiment_id:'run-a', kind:'generate', status:'completed',
    config:{ dataset_id:'data-1', discovery_id:'source-1', columns:['time','load'], seed:0, count:96, target:0, strength:.08 } })
  assert.deepEqual(portableRecipe({ id:'valid', kind:'generate', status:'failed',
    config:{ target:null, columns:['possibly\u0000private'], discovery_id:'/no/path' } }).config, { target:null })
  assert.equal(portableRecipe({ id:'../bad', kind:'generate', status:'queued', config:{} }), null)
})

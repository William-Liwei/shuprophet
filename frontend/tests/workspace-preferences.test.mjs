import test from 'node:test'
import assert from 'node:assert/strict'
import { chartMotionOption, normalizePreferences, parsePreferences, reducedWorkspaceMotion } from '../src/utils/workspacePreferences.mjs'

test('appearance preferences are bounded to supported values and restore defaults safely', () => {
  const defaults={ density:'comfortable',motion:'system',shortcut:'default' }
  assert.deepEqual(parsePreferences('not JSON'),defaults)
  assert.deepEqual(parsePreferences(JSON.stringify({density:'compact',motion:'reduce',token:'do-not-save'})),{density:'compact',motion:'reduce',shortcut:'default'})
  assert.deepEqual(normalizePreferences({density:'anything',motion:'force'}),defaults)
  assert.deepEqual(parsePreferences(' '.repeat(3000)),defaults)
  assert.equal(reducedWorkspaceMotion(defaults,true),true)
  assert.equal(reducedWorkspaceMotion(defaults,false),false)
  assert.equal(reducedWorkspaceMotion({motion:'reduce'},false),true)
})
test('motion reduction affects chart, series and tooltip without mutating evidence or adding animations', () => {
  const value=[1,3,2]
  const option={animation:true,animationDuration:350,tooltip:{transitionDuration:.4},series:[{animation:true,data:value}]}
  const reduced=chartMotionOption(option,true)
  assert.equal(reduced.animation,false)
  assert.equal(reduced.series[0].animation,false)
  assert.equal(reduced.series[0].data,value)
  assert.equal(reduced.tooltip.transitionDuration,0)
  assert.equal(option.animation,true)
  assert.equal(option.series[0].animation,true)
  assert.equal(chartMotionOption(option,false),option)
})

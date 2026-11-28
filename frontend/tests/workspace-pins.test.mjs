import test from 'node:test'
import assert from 'node:assert/strict'
import { changePin, MAX_PINS, parsePins, pinnedDestinations } from '../src/utils/workspacePins.mjs'
test('pins accept only allowlisted page paths and bound saved order', () => {
  const malicious = ['/evaluate?job=secret', '/help#secret', 'https://test.invalid', '/evaluate','/evaluate','/help','/discover','/datasets','/experiments','/']
  const safe = ['/evaluate','/help','/discover','/datasets','/experiments']
  assert.deepEqual(parsePins(JSON.stringify(malicious)),safe)
  assert.deepEqual(parsePins('{invalid'),[])
  assert.equal(MAX_PINS,5)
  assert.deepEqual(pinnedDestinations(safe).map(x=>x.path),safe)
  assert.deepEqual(changePin(safe,'add','/'),safe)
  assert.deepEqual(changePin([],'add','/evaluate?job=secret'),[])
})
test('pins may be reordered, removed and added without mutating the old order', () => {
  const before = ['/evaluate','/experiments']
  assert.deepEqual(changePin(before,'up','/experiments'),['/experiments','/evaluate'])
  assert.deepEqual(changePin(before,'down','/evaluate'),['/experiments','/evaluate'])
  assert.deepEqual(changePin(before,'down','/experiments'),before)
  assert.deepEqual(changePin(before,'up','/unknown'),before)
  assert.deepEqual(changePin(before,'remove','/evaluate'),['/experiments'])
  assert.deepEqual(changePin(before,'add','/evaluate'),before)
  assert.deepEqual(changePin(before,'add','/help'),['/evaluate','/experiments','/help'])
  assert.deepEqual(before,['/evaluate','/experiments'])
})

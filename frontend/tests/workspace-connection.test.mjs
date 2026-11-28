import test from 'node:test'
import assert from 'node:assert/strict'
import { connectionPolicy, supportSummary, workspaceAddressScope, workspaceHealth } from '../src/utils/workspaceConnection.mjs'
const connected = { connected:true,capabilities:{engine:'basic'} }
test('offline browser signals are separate from the verified engine and loopback remains testable', () => {
  assert.equal(workspaceAddressScope('LOCALHOST'),'loopback')
  assert.equal(workspaceAddressScope('[::1]'),'loopback')
  assert.equal(workspaceAddressScope('localhost.example'),'other')
  assert.equal(workspaceHealth(connected,connectionPolicy('other',false,true)).code,'browser-offline')
  assert.equal(workspaceHealth(connected,connectionPolicy('loopback',false,true)).code,'needs-check')
  assert.equal(workspaceHealth(connected,connectionPolicy('loopback',false)).code,'basic')
  assert.equal(workspaceHealth(connected,connectionPolicy('other',true,true)).code,'needs-check')
  assert.equal(workspaceHealth({...connected,loading:true},connectionPolicy('other',true,true)).code,'checking')
})
test('support text uses only safe status labels, never provided private data or engine details', () => {
  const data = {connected:true,capabilities:{engine:'private-name-not-to-copy'},token:'secret-token',jobs:['job-private'],datasets:['private.csv'],url:'internal.example'}
  const s = supportSummary(data,connectionPolicy('other',true),Date.parse('2026-01-02T03:04:05Z'))
  assert.match(s,/最近完成的连接检查（UTC）：2026-01-02T03:04:05.000Z/)
  assert.match(s,/当前状态：引擎已连接/)
  assert.doesNotMatch(s,/private|secret|example/)
  assert.match(supportSummary(data,connectionPolicy('other',null),null),/本页尚无完成的连接检查/)
})

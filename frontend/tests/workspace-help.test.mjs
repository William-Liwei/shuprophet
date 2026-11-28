import test from 'node:test'
import assert from 'node:assert/strict'
import { START_COMMANDS, workspaceConnectionState } from '../src/utils/workspaceHelp.mjs'

test('connection help distinguishes pending, token, offline, Basic, Private and unknown drivers', () => {
  assert.equal(workspaceConnectionState({loading:true,authRequired:true}).code,'checking')
  assert.equal(workspaceConnectionState({authRequired:true}).code,'token')
  assert.equal(workspaceConnectionState({connected:false}).code,'offline')
  assert.equal(workspaceConnectionState({connected:true,capabilities:{engine:'basic'}}).code,'basic')
  assert.equal(workspaceConnectionState({connected:true,capabilities:{engine:'private'}}).code,'private')
  assert.equal(workspaceConnectionState({connected:true,capabilities:{engine:'legacy'}}).code,'connected')
  assert.match(START_COMMANDS.windows,/^py -3 /)
  assert.match(START_COMMANDS.alternate,/--port 8081$/)
})

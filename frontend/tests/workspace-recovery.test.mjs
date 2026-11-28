import test from 'node:test'
import assert from 'node:assert/strict'
import { likelyWorkspaceDestinations } from '../src/utils/workspaceRecovery.mjs'
test('suggests plausible corrections only from known site pages and never a supplied URL',()=>{
 assert.equal(likelyWorkspaceDestinations('/discvoer')[0].path,'/discover')
 assert.equal(likelyWorkspaceDestinations('/genrate/')[0].path,'/generate')
 for(const path of ['/aaa','/account/alice/token','/evaluate?job=fixture','https://example.test/discover','/unknown-fragment#allowed','/discover']) {
   assert.deepEqual(likelyWorkspaceDestinations(path),[],path)
 }
})

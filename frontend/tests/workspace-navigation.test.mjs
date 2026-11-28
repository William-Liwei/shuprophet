import test from 'node:test'
import assert from 'node:assert/strict'
import { findWorkspaceDestination, workspaceDestinations } from '../src/utils/workspaceNavigation.mjs'

test('jump search ranks titles above aliases and accepts fullwidth bilingual queries', () => {
  assert.deepEqual(findWorkspaceDestination(''),workspaceDestinations)
  assert.equal(findWorkspaceDestination('质量评估')[0].path,'/evaluate')
  assert.equal(findWorkspaceDestination('ＣＳＶ 上传')[0].path,'/datasets')
  assert.equal(findWorkspaceDestination('TOKEn 端口')[0].path,'/help')
  assert.equal(findWorkspaceDestination('zip')[0].path,'/evaluate')
  assert.equal(findWorkspaceDestination('历史')[0].path,'/experiments')
  assert.deepEqual(findWorkspaceDestination('not-a-destination'),[])
  assert.ok(workspaceDestinations.every(x=>x.path.startsWith('/')&&!x.path.includes('?')))
})

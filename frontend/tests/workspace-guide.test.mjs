import test from 'node:test'
import assert from 'node:assert/strict'
import { WORKFLOW_GUIDES, contextualHelpTarget, guideFromHash, guideHash } from '../src/utils/workspaceGuide.mjs'
test('every workbench route maps to one help hash with three meaningful checks and safe links',()=>{
  for(const guide of WORKFLOW_GUIDES){
    const target=contextualHelpTarget(guide.path)
    assert.equal(target.path,'/help')
    assert.equal(target.hash,guideHash(guide.id))
    assert.equal(guideFromHash(target.hash),guide)
    assert.equal(guide.steps.length,3)
    assert.ok(guideFromHash(contextualHelpTarget(guide.next).hash))
  }
  assert.equal(new Set(WORKFLOW_GUIDES.map(g=>g.id)).size,WORKFLOW_GUIDES.length)
  assert.equal(contextualHelpTarget('/evaluate?job=secret-not-to-copy'),null)
  assert.equal(contextualHelpTarget('/help'),null)
  assert.equal(guideFromHash('#workflow-__proto__'),null)
  assert.equal(guideHash('secret-not-a-public-id'),'')
})

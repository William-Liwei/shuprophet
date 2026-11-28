import test from 'node:test'
import assert from 'node:assert/strict'
import { assistantReply, assistantError } from '../src/utils/assistantReply.mjs'

test('keeps only useful structured references and valid in-studio destinations', () => {
  const input = { answer_source: 'llm', message: '见报告', truncated: true,
    evidence: [null, { id: 'Z', label: '保留' }, { id: 12, label: '错误' }],
    actions: [{ to: 'https://elsewhere.test', label: 'outside' }, { to: '/evaluate?job=g1', label: '查看' }, { to: '/admin', label: 'unsupported' }, { to: '//elsewhere.test', label: 'outside' }]
  }
  assert.deepEqual(assistantReply(input), { message: '见报告', truncated: true, evidence: [{ id: 'Z', label: '保留' }], actions: [{ to: '/evaluate?job=g1', label: '查看' }] })
  assert.equal(assistantReply({ message: 'fallback' }), null)
})
test('upstream timeout and model configuration failures are stated accurately', () => {
  assert.match(assistantError({ response: { data: { code: 'llm_not_configured' } } }), /还没有配置/)
  assert.match(assistantError({ code: 'ECONNABORTED' }), /超时/)
})

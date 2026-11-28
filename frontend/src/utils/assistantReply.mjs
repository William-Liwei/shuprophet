const pages = new Set(['/', '/datasets', '/discover', '/generate', '/evaluate', '/research', '/tools', '/experiments'])
const text = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : ''
function internalLink(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.length > 320 || value.includes('\\')) return ''
  try {
    const origin = 'https://studio.invalid'
    const url = new URL(value, origin)
    return url.origin === origin && pages.has(url.pathname) ? url.pathname + url.search : ''
  } catch { return '' }
}
export function assistantReply(value) {
  const message = text(value?.message, 6000)
  if (!message || value.answer_source !== 'llm') return null
  const evidence = (Array.isArray(value.evidence) ? value.evidence : []).slice(0, 12)
    .map(item => ({ id: text(item?.id, 100), label: text(item?.label, 140) }))
    .filter(item => item.id && item.label)
  const actions = (Array.isArray(value.actions) ? value.actions : []).slice(0, 8)
    .map(item => ({ to: internalLink(item?.to), label: text(item?.label, 100) }))
    .filter(item => item.to && item.label)
  return { message, evidence, actions, truncated: value.truncated === true }
}
export function assistantError(error) {
  const data = error?.response?.data
  if (data?.code === 'llm_not_configured') return '这个工作区还没有配置模型服务。数据实验不受影响。'
  if (data?.code === 'llm_timeout' || error?.code === 'ECONNABORTED') return '模型响应超时。原有对话仍在，可以稍后重试。'
  return text(data?.error, 280) || '没收到有效的模型回复，请稍后重试。'
}

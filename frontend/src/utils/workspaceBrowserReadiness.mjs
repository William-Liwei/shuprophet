// A bounded, opt-in read/write/removal roundtrip. Do not inspect existing app state.
export const READINESS_PROBE_KEY = 'shuprophet-browser-probe:'
export const CLIPBOARD_SAMPLE = 'ShuProphet · 浏览器剪贴板测试'
export const DOWNLOAD_NAME = 'shuprophet-browser-download-test.txt'
export const DOWNLOAD_SAMPLE = 'ShuProphet · 浏览器下载测试\n此文件不包含任何源数据或实验结果。\n'
const quota = e => ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(e?.name)
export function probeWorkspaceStorage(scope, kind, createNonce = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
}) {
  if (kind !== 'localStorage' && kind !== 'sessionStorage') return 'unavailable'
  let target, key
  try {
    target = scope[kind]
    if (!target) return 'unavailable'
    key = READINESS_PROBE_KEY + createNonce()
    // Never overwrite even an unrelated collision.
    if (target.getItem(key) !== null) return 'collision'
  } catch { return 'blocked-read' }
  const marker = 'test'
  try {
    target.setItem(key, marker)
  } catch (err) { return quota(err) ? 'quota' : 'blocked-write' }
  let result = 'not-retained'
  try {
    if (target.getItem(key) === marker) result = 'ok'
  } catch { result = 'verify-blocked' }
  try {
    // Always attempt to remove our fresh key, even if the readback above failed.
    target.removeItem(key)
    if (target.getItem(key) !== null) return 'cleanup'
  } catch { return 'cleanup' }
  return result
}

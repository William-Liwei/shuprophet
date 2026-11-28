import { workspaceConnectionState } from './workspaceHelp.mjs'

const scopes = { loopback: '本机回环地址', other: '非回环地址' }
export const workspaceAddressScope = hostname => ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(
  typeof hostname === 'string' ? hostname.toLowerCase() : '') ? 'loopback' : 'other'

export function connectionPolicy(scope, browserOnline, needsCheck = false) {
  const remoteOffline = scope !== 'loopback' && browserOnline === false
  return {
    remoteOffline,
    needsCheck: needsCheck && !remoteOffline,
    browserLabel: browserOnline === true ? '浏览器报告可联网'
      : browserOnline === false ? '浏览器报告离线' : '浏览器未报告状态',
    addressLabel: scopes[scope] || scopes.other,
  }
}

export function workspaceHealth(studio, policy) {
  if (policy.remoteOffline) return {
    code: 'browser-offline', title: '浏览器报告离线',
    detail: '这不是一次引擎故障诊断。保留此标签页，浏览器恢复可联网状态后再检查工作区。',
  }
  if (policy.needsCheck && !studio.loading) return {
    code: 'needs-check', title: '浏览器恢复可联网状态',
    detail: '工作区仍需重新检查。之前显示的计数和状态可能是旧信息。',
  }
  return workspaceConnectionState(studio)
}

export function supportSummary(studio, policy, checkedAt) {
  const time = Number.isFinite(checkedAt) && checkedAt > 0 ? new Date(checkedAt) : null
  const timestamp = time && Number.isFinite(time.getTime()) ? time.toISOString() : '本页尚无完成的连接检查'
  return [
    '鼠先知工作台连接诊断',
    '访问方式：' + policy.addressLabel,
    '浏览器信号：' + policy.browserLabel,
    '当前状态：' + workspaceHealth(studio, policy).title,
    '最近完成的连接检查（UTC）：' + timestamp,
  ].join('\n')
}

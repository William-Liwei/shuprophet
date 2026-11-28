import { normalizePreferences } from './workspacePreferences.mjs'
import { validPins } from './workspacePins.mjs'

export const BUNDLE_MAX_BYTES = 16 * 1024
const KIND = 'shuprophet-workspace-preferences'
const VERSION = 1
const expectedKeys = (value, keys) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)))

export function preferenceBundle(settings, pins) {
  return { kind: KIND, version: VERSION, settings: normalizePreferences(settings), pins: validPins(pins) }
}

export function readPreferenceBundle(raw) {
  if (typeof raw !== 'string' || raw.length > BUNDLE_MAX_BYTES) return { error: '偏好文件超过 16 KB。请选择工作台导出的 JSON。' }
  let value
  try { value = JSON.parse(raw.replace(/^\uFEFF/, '')) } catch { return { error: '无法读取 JSON。请选择完整的偏好文件。' } }
  if (!expectedKeys(value, ['kind','version','settings','pins']) || value.kind !== KIND) {
    return { error: '这不是鼠先知偏好文件，或包含了此格式之外的字段。未改动当前偏好。' }
  }
  if (value.version !== VERSION) return { error: '当前工作台不支持这个偏好文件版本。未改动当前偏好。' }
  if (!expectedKeys(value.settings, ['density','motion','shortcut']) || !Array.isArray(value.pins)) {
    return { error: '偏好字段缺失或格式不正确。未改动当前偏好。' }
  }
  const normalized = preferenceBundle(value.settings, value.pins)
  if (Object.keys(normalized.settings).some(key => normalized.settings[key] !== value.settings[key]) ||
      normalized.pins.length !== value.pins.length || normalized.pins.some((pin,i)=>pin!==value.pins[i])) {
    return { error: '文件包含不支持的界面值、重复页面或带实验参数的路径。未改动当前偏好。' }
  }
  return { bundle: normalized }
}

export function comparePreferenceBundles(before, after) {
  if (!before || !after) return []
  return Object.keys(after.settings).filter(key=>before.settings[key]!==after.settings[key])
    .concat(JSON.stringify(before.pins) === JSON.stringify(after.pins) ? [] : ['pins'])
}

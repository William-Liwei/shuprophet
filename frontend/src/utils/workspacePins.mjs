import { workspaceDestinations } from './workspaceNavigation.mjs'
export const PIN_KEY = 'shu-workspace-pins-v1'
export const MAX_PINS = 5
const byPath = new Map(workspaceDestinations.map(item => [item.path,item]))

export function validPins(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(path => typeof path === 'string' && byPath.has(path)))].slice(0,MAX_PINS)
}
export function parsePins(raw) {
  try { return validPins(JSON.parse(raw)) } catch { return [] }
}
export const pinnedDestinations = paths => validPins(paths).map(path => byPath.get(path))

export function changePin(paths, command, path) {
  const pins = validPins(paths)
  const index = pins.indexOf(path)
  if (command === 'clear') return []
  if (command === 'add' && byPath.has(path) && index < 0 && pins.length < MAX_PINS) return [...pins,path]
  if (command === 'remove' && index >= 0) return pins.filter(p => p !== path)
  const other = index + (command === 'up' ? -1 : command === 'down' ? 1 : 0)
  if (index >= 0 && other >= 0 && other < pins.length && index !== other) [pins[index],pins[other]]=[pins[other],pins[index]]
  return pins
}

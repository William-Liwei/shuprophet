import { generationModes, generationWork, isBasicGeneration } from './generationPreflight.mjs'

const wholeCount = value => Number.isSafeInteger(value) && value >= 0 ? value : null

export function generationGuidance(source, target, count, capabilities) {
  const basic = isBasicGeneration(capabilities)
  const mode = target === 'all' ? null : generationModes(source, capabilities).find(row => String(row.id) === target)
  const available = target === 'all' ? wholeCount(source?.result?.train_windows)
    : mode && !mode.unavailable ? mode.count : null
  const output = wholeCount(count)
  const max = generationWork(source, count, capabilities).maxWindows
  // A small, explicit trial changes only the count; the engine still has its
  // normal minimum. No assumption about how much coverage a preset will yield.
  const trial = max >= 8 ? Math.min(16,max) : null
  return { basic, available, trial, overPool: basic && available > 0 && output > available }
}

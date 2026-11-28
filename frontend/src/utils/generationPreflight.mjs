import { generationRecipe, sourceClusters } from '../components/studio/experimentRecipe.mjs'

const BASIC_NUMERIC_BUDGET = 150000
const MAX_WINDOWS = 512
export const isBasicGeneration = caps => caps?.engine === 'basic' || caps?.engine_label === '鼠先知引擎-基础版'

export function generationModes(source, capabilities) {
  return sourceClusters(source).map(cluster => {
    const count = Number.isSafeInteger(cluster.count) && cluster.count >= 0 ? cluster.count : null
    const unsupported = isBasicGeneration(capabilities) && cluster.id > 2
    return { ...cluster, count, unavailable: unsupported || count === 0,
      unavailableReason: unsupported ? '当前基础版不支持此模式编号' : count === 0 ? '没有可用训练窗口' : '' }
  })
}

export function generationWork(source, count, capabilities) {
  const length = source?.config?.window
  const columns = source?.config?.columns?.length
  const span = Number.isSafeInteger(length) && length > 0 && Number.isSafeInteger(columns) && columns > 0
    ? length * columns : null
  const steps = Number.isSafeInteger(count) && count > 0 && span > 0 && Number.isSafeInteger(count * span) ? count * length : null
  const values = steps === null ? null : steps * columns
  // This limit is specific to the published Basic backend. Do not claim it
  // applies to private or unreported engines.
  const ceiling = isBasicGeneration(capabilities) ? BASIC_NUMERIC_BUDGET : null
  const maxWindows = ceiling && span ? Math.min(MAX_WINDOWS, Math.floor(ceiling / span)) : MAX_WINDOWS
  return { steps, values, ceiling, maxWindows, exceeded: ceiling !== null && values !== null && values > ceiling }
}

export function generationPreflight(source, datasetId, controls, capabilities) {
  const work = generationWork(source, controls.count, capabilities)
  const target = controls.target
  const mode = generationModes(source, capabilities).find(row => String(row.id) === target)
  if (mode?.unavailable) return { work, reason: 'mode-unavailable', error: `模式 ID ${mode.id}不可生成：${mode.unavailableReason}。请选择其他目标。` }
  const recipe = generationRecipe(source, datasetId, controls)
  if (recipe.error) return { work, reason: 'recipe', error: recipe.error }
  if (work.exceeded) return { work, reason: 'work-limit', error: `当前配方最多生成 ${work.maxWindows} 个窗口。请减少窗口数或选择更短、变量更少的来源。` }
  return { ...recipe, work }
}

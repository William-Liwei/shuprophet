import { isJobId } from './studioLineage.mjs'

export const comparisonKeys = ['compare', 'compareA', 'compareB']
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : null
const nonnegativeInt = value => Number.isSafeInteger(value) && value >= 0
const nonempty = value => typeof value === 'string' && value.length > 0
const datasetOf = job => nonempty(job?.config?.dataset_id) ? job.config.dataset_id : ''
const completeGeneration = job => job?.kind === 'generate' && job.status === 'completed' && isJobId(job.id)

export function comparisonQuery(query = {}) {
  const open = comparisonKeys.some(key => Object.hasOwn(query, key))
  const left = query.compareA, right = query.compareB
  const malformed = (left !== undefined && !isJobId(left)) || (right !== undefined && !isJobId(right))
  const duplicate = !malformed && left !== undefined && left === right
  return { open, left: isJobId(left) ? left : '', right: isJobId(right) ? right : '',
    error: malformed ? '对照链接包含无效实验编号，请重新填写。' : duplicate ? '请选择两个不同的生成实验。' : '' }
}

const recipeFields = [
  { key: 'target', label: '覆盖目标', valid: value => value === null || nonnegativeInt(value) },
  { key: 'count', label: '请求窗口数', valid: value => nonnegativeInt(value) && value > 0 },
  { key: 'seed', label: '随机种子', valid: nonnegativeInt },
  { key: 'strength', label: '变化幅度', valid: value => Number.isFinite(value) && value >= 0 },
]

const metricFields = [
  { key: 'wasserstein_mean', label: '分布差异（Wasserstein）', hint: '越低，边缘分布越接近。', max: Infinity },
  { key: 'acf_mae', label: '时间依赖差异（MAE）', hint: '越低，自相关越接近。', max: Infinity },
  { key: 'spectral_js_distance', label: '频谱差异（JS）', hint: '越低，功率谱越接近。', max: 1 },
  { key: 'coverage.ratio', label: '训练模式覆盖率', hint: '定向扩充时，较广覆盖不是唯一目标。', max: 1, percent: true },
  { key: 'utility.augmented_mae', label: '混合训练预测误差（MAE）', hint: '越低越好，但两次试跑不能证明改善。', max: Infinity },
]
const READ = (root, key) => key.split('.').reduce((entry, part) => object(entry)?.[part], root)
const orderedColumns = value => Array.isArray(value) && value.length && value.every(nonempty) ? value : null
const engineOf = job => {
  const name = job?.engine
  const method = job?.result?.method
  if (nonempty(name) && nonempty(method)) return { name, tag: JSON.stringify([name, method]), delta: true }
  // Basic jobs before portable exports don't declare a method ID. The explicit
  // Basic engine label still identifies the on-device baseline, never the server's current tier.
  if (name === '鼠先知引擎-基础版') return { name, tag: JSON.stringify([name, 'basic-resample-noise-v1']), delta: true }
  return { name: nonempty(name) ? name : '未记录', tag: null, delta: false }
}

export function comparisonCandidates(jobs, anchor) {
  if (!completeGeneration(anchor) || !isJobId(anchor.config?.discovery_id)) return []
  return jobs.filter(row => completeGeneration(row) && row.id !== anchor.id &&
    row.config?.discovery_id === anchor.config.discovery_id &&
    (!datasetOf(row) || !datasetOf(anchor) || datasetOf(row) === datasetOf(anchor)))
}

export function generationComparison(left, right, source) {
  if (!completeGeneration(left) || !completeGeneration(right)) {
    return { error: '只能对照两次已完成的生成实验。' }
  }
  if (left.id === right.id) return { error: '请选择两个不同的生成实验。' }
  const sourceId = left.config?.discovery_id
  if (!isJobId(sourceId) || sourceId !== right.config?.discovery_id) {
    return { error: '两次实验不来自同一结构实验，不能把不同留出基准的指标直接对照。' }
  }
  const sourceComplete = source?.id === sourceId && source.kind === 'discover' && source.status === 'completed'
  const sourceDataset = sourceComplete ? datasetOf(source) : ''
  const datasets = [...new Set([datasetOf(left), datasetOf(right), sourceDataset].filter(Boolean))]
  if (datasets.length > 1) return { error: '这些记录的数据集不一致，无法验证同源关系。' }
  const lineage = Boolean(sourceDataset || (datasetOf(left) && datasetOf(right)))
  const leftEngine = engineOf(left), rightEngine = engineOf(right)
  const leftColumns = orderedColumns(left.result?.columns)
  const rightColumns = orderedColumns(right.result?.columns)
  const columnsMatch = leftColumns && rightColumns && leftColumns.length === rightColumns.length &&
    leftColumns.every((value, index) => value === rightColumns[index])
  const sourceColumns = sourceComplete ? orderedColumns(source.config?.columns) : null
  const sourceColumnsMatch = !sourceColumns || (columnsMatch && sourceColumns.length === leftColumns.length &&
    sourceColumns.every((value, index) => value === leftColumns[index]))
  const sameEngine = leftEngine.delta && rightEngine.delta && leftEngine.tag === rightEngine.tag
  const deltas = Boolean(lineage && sameEngine && columnsMatch && sourceColumnsMatch)
  const reasons = []
  if (!lineage) reasons.push('未获得足够的数据集记录。')
  if (!sameEngine) reasons.push('引擎或方法不一致，或历史记录未声明方法。')
  if (!columnsMatch || !sourceColumnsMatch) reasons.push('分析变量未记录，或变量／顺序不同。')

  const fields = recipeFields.map(field => {
    const a = left.config?.[field.key], b = right.config?.[field.key]
    const aValid = field.valid(a), bValid = field.valid(b)
    return { ...field, a, b, aValid, bValid, changed: aValid && bValid && a !== b }
  })
  const completeControls = fields.every(field => field.aValid && field.bValid)
  const changed = fields.filter(field => field.changed)
  const metrics = metricFields.map(field => {
    const read = job => {
      const value = READ(job.result?.evaluation, field.key)
      return Number.isFinite(value) && value >= 0 && value <= field.max ? value : null
    }
    const a = read(left), b = read(right)
    // Downstream MAE has no forecaster/protocol identity in legacy records.
    const canDelta = deltas && field.key !== 'utility.augmented_mae'
    return { ...field, a, b, delta: canDelta && a !== null && b !== null ? b - a : null }
  })
  return { sourceId, datasetId: datasets[0] || '', sourceRecorded: sourceComplete, leftColumns, rightColumns, leftEngine, rightEngine,
    columnsMatch, deltas, reasons, fields, completeControls, changed, metrics }
}

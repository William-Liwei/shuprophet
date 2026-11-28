import { generationRecipe, sourceClusters } from '../components/studio/experimentRecipe.mjs'
import { isJobId } from './studioLineage.mjs'

const basic = new Set(['basic','鼠先知引擎-基础版'])
const privateEngine = new Set(['private','鼠先知引擎-私有版'])
const engineClass = label => basic.has(label) ? 'basic' : privateEngine.has(label) ? 'private' : label
const safeStr = value => typeof value === 'string' && value.length && value.length < 129 ? value : ''

export function exactGenerationReplay(original, source, datasets, capabilities, seed) {
  if (!original || original.kind !== 'generate' || original.status !== 'completed') return { error: '只有已完成的生成实验可以在这里复跑。' }
  const config = original.config
  if (!isJobId(config?.discovery_id) || source?.id !== config.discovery_id || source.kind !== 'discover' || source.status !== 'completed') {
    return { error: '当前工作区找不到这次生成使用的结构实验；不会改用更新的来源。' }
  }
  const dataset = source.config?.dataset_id
  if (!dataset || (config.dataset_id && config.dataset_id !== dataset) || !datasets.some(row => row.id === dataset)) {
    return { error: '原始数据集不可见，或来源与原记录的数据集不一致。' }
  }
  const originalEngine = engineClass(safeStr(original.engine))
  const currentEngine = engineClass(safeStr(capabilities?.engine_label) || safeStr(capabilities?.engine))
  if (!originalEngine || !currentEngine || originalEngine !== currentEngine) {
    return { error: '当前引擎与原记录不匹配，或历史记录未标明引擎。请新建独立实验，不将其当作复跑。' }
  }
  if (!['count','seed','strength','target'].every(key => Object.hasOwn(config, key)) ||
      !Number.isSafeInteger(config.seed) || config.seed < 0 || config.seed > 2147483647) {
    return { error: '原记录未完整保存窗口数、种子、目标或变化幅度；不会自动补默认值。' }
  }
  const target = config.target === null ? 'all' : Number.isSafeInteger(config.target) && config.target >= 0 ? String(config.target) : ''
  const selectedCluster = target !== 'all' ? sourceClusters(source).find(cluster => String(cluster.id) === target) : null
  if (selectedCluster?.count === 0) return { error: '原目标模式当前没有可生成的训练窗口。' }
  const outcome = generationRecipe(source, dataset, { count: config.count, seed, strength: config.strength, target })
  return outcome.payload ? { ...outcome, dataset, targetLabel: target === 'all' ? '整体分布' : selectedCluster?.name || `模式 ID ${target}` } : outcome
}

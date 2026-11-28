const whole = value => Number.isSafeInteger(value)
const inRange = (value, min, max) => whole(value) && value >= min && value <= max
export function sourceClusters(job) {
  const raw = job?.result?.clusters
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  return raw.filter(cluster => {
    const id = cluster?.id
    if (!whole(id) || id < 0 || seen.has(id)) return false
    seen.add(id)
    return true
  })
}
export function validSource(job, datasetId) {
  return Boolean(datasetId && typeof job?.id === 'string' && job.id && job.status === 'completed' &&
    job.config?.dataset_id === datasetId && inRange(job.config?.window, 8, 256) &&
    Array.isArray(job.config?.columns) && job.config.columns.length && job.config.columns.every(c => typeof c === 'string' && c.trim()) &&
    Array.isArray(job.result?.clusters))
}
export function recipeTarget(query, job) {
  if (typeof query !== 'string' || !/^(0|[1-9]\d*)$/.test(query)) return null
  return sourceClusters(job).some(cluster => String(cluster.id) === query) ? query : null
}
export function generationRecipe(source, dataset, { count, seed, strength, target } = {}) {
  if (!validSource(source, dataset)) return { error: '请选择当前数据集下已完成的结构实验。' }
  if (!inRange(count, 8, 512)) return { error: '窗口数必须是 8–512 之间的整数。' }
  if (!inRange(seed, 0, 2147483647)) return { error: '随机种子必须是 0–2147483647 之间的整数。' }
  if (!Number.isFinite(strength) || strength < 0.01 || strength > 0.3) return { error: '变化幅度必须在 0.01–0.30 之间。' }
  if (target !== 'all' && recipeTarget(target, source) === null) return { error: '当前结构实验没有这个模式，请重新选择覆盖目标。' }
  return { payload: { discovery_id: source.id, count, seed, target: target === 'all' ? null : Number(target), strength } }
}

const int = Number.isSafeInteger
const MAX_SEED = 2147483647
const rowsFor = dataset => int(dataset?.rows) && dataset.rows >= 0 ? dataset.rows : null

export function discoveryWindowLimit(dataset) {
  return Math.min(256, rowsFor(dataset) ?? 256)
}

export function discoveryPreset(dataset) {
  const rows = rowsFor(dataset) ?? 480
  const window = Math.max(8, Math.min(48, Math.floor(rows / 10)))
  return { window, stride: window, seed: 42, columns: [...(dataset?.columns || [])] }
}

export function checkDiscoveryConfig(dataset, value) {
  const rows = rowsFor(dataset), limit = discoveryWindowLimit(dataset)
  const { window, stride, seed, columns } = value
  if (!dataset?.id) return { error: '请先选择数据集。' }
  if (limit < 8) return { error: '此数据集不足 8 行，无法形成最小分析窗口。请选择行数更多的数据集。' }
  if (!int(window) || window < 8 || window > limit) return { error: '窗口长度必须是 8–' + limit + ' 之间的整数，且不能超过数据行数。' }
  if (!int(stride) || stride < 1 || stride > window) return { error: '窗口步长必须是 1–' + window + ' 之间的整数，且不能超过窗口长度。' }
  if (!int(seed) || seed < 0 || seed > MAX_SEED) return { error: '随机种子必须是 0–2,147,483,647 之间的整数。' }
  if (!Array.isArray(columns) || !columns.length) return { error: '请至少选择一个数值变量。' }
  const available = new Set(dataset.columns || []), unique = new Set(columns)
  if (unique.size !== columns.length || columns.length > 16 || columns.some(name => !available.has(name))) {
    return { error: '请选择此数据集中的 1–16 个不同数值变量。' }
  }
  return {
    ok: true,
    windows: rows === null ? null : 1 + Math.floor((rows - window) / stride),
    config: { dataset_id: dataset.id, window, stride, seed, columns: [...columns] },
  }
}

const int = Number.isSafeInteger
const MAX_SEED = 2147483647
const rowsFor = dataset => int(dataset?.rows) && dataset.rows >= 0 ? dataset.rows : null

const basicRules = { max_columns: 2, train_fraction: .8, min_train_windows: 3, min_holdout_windows: 1, max_windows_per_split: 180, max_stride: 256 }
export function discoveryRules(capabilities) {
  if (capabilities?.engine !== 'basic') return null
  const declared = capabilities.discovery
  const r = { ...basicRules, ...declared }
  return int(r.max_columns) && r.max_columns >= 1 && r.max_columns <= 16 &&
    Number.isFinite(r.train_fraction) && r.train_fraction > 0 && r.train_fraction < 1 &&
    int(r.min_train_windows) && r.min_train_windows >= 1 && r.min_train_windows <= 20 &&
    r.min_holdout_windows === 1 && int(r.max_stride) && r.max_stride >= 1 && r.max_stride <= 256 && int(r.max_windows_per_split) &&
    r.max_windows_per_split >= r.min_train_windows && r.max_windows_per_split <= 10000 ? r : basicRules
}
const totalWindows = (rows, window, stride) => Math.max(0, 1 + Math.floor((rows - window) / stride))
const splitRows = (rows, rules) => {
  const train = Math.floor(rows * rules.train_fraction)
  return [train, rows - train]
}
export const discoveryStrideLimit = (window, rules) => rules?.max_stride ?? (int(window) && window > 0 ? window : 1)
function splitCoverage(rows, window, stride, rules) {
  const [train, holdout] = splitRows(rows, rules)
  const side = (size, offset) => {
    const available = totalWindows(size, window, stride)
    const analyzed = Math.min(rules.max_windows_per_split, available)
    const end = analyzed ? offset + (analyzed - 1) * stride + window : null
    const distinct = analyzed ? window + (analyzed - 1) * Math.min(window, stride) : 0
    return { available, analyzed, start: analyzed ? offset + 1 : null, end, distinct, rows: size }
  }
  const parts = [side(train, 0), side(holdout, train)]
  const capped = parts.some(x => x.analyzed < x.available)
  const wider = Math.max(1, Math.floor((Math.max(train, holdout) - window) / rules.max_windows_per_split) + 1)
  const canWiden = capped && wider > stride && wider <= discoveryStrideLimit(window, rules) &&
    totalWindows(train, window, wider) >= rules.min_train_windows &&
    totalWindows(holdout, window, wider) >= rules.min_holdout_windows
  return { train: parts[0], holdout: parts[1], capped, max: rules.max_windows_per_split,
    suggestedStride: canWiden ? wider : null }
}

export function discoveryWindowLimit(dataset, rules = null) {
  const rows = rowsFor(dataset)
  if (rules && rows !== null) {
    const [train, holdout] = splitRows(rows, rules)
    return Math.min(256, train - rules.min_train_windows + 1, holdout)
  }
  return Math.min(256, rows ?? 256)
}

export function discoveryPreset(dataset, rules = null) {
  const rows = rowsFor(dataset) ?? 480
  const [train, holdout] = rules ? splitRows(rows, rules) : [rows, rows]
  const possible = rules ? Math.min(holdout, Math.floor(train / rules.min_train_windows)) : rows
  const window = Math.max(8, Math.min(48, Math.floor(rows / 10), possible))
  return { window, stride: window, seed: 42, columns: (dataset?.columns || []).slice(0, rules?.max_columns ?? 16) }
}

export function checkDiscoveryConfig(dataset, value, rules = null) {
  const rows = rowsFor(dataset), limit = discoveryWindowLimit(dataset, rules)
  const { window, stride, seed, columns } = value
  if (!dataset?.id) return { error: '请先选择数据集。' }
  if (rules && limit < 8) return { error: '此数据可以预览，但行数不足以同时形成训练窗口和独立留出窗口。请使用更长的时间序列。' }
  if (limit < 8) return { error: '此数据集不足 8 行，无法形成最小分析窗口。请选择行数更多的数据集。' }
  if (!int(window) || window < 8 || window > limit) return { error: '窗口长度必须是 8–' + limit + ' 之间的整数，且不能超过数据行数。' }
  const maxStride = discoveryStrideLimit(window, rules)
  if (!int(stride) || stride < 1 || stride > maxStride) return { error: '窗口步长必须是 1–' + maxStride + ' 之间的整数。' }
  if (!int(seed) || seed < 0 || seed > MAX_SEED) return { error: '随机种子必须是 0–2,147,483,647 之间的整数。' }
  if (!Array.isArray(columns) || !columns.length) return { error: '请至少选择一个数值变量。' }
  const available = new Set(dataset.columns || []), unique = new Set(columns)
  if (unique.size !== columns.length || columns.length > (rules?.max_columns ?? 16) || columns.some(name => !available.has(name))) {
    return { error: '请选择此数据集中的 1–' + (rules?.max_columns ?? 16) + ' 个不同数值变量。' }
  }
  let split = null, coverage = null
  if (rules && rows !== null) {
    coverage = splitCoverage(rows, window, stride, rules)
    const { train: { analyzed: train }, holdout: { analyzed: holdout } } = coverage
    if (train < rules.min_train_windows || holdout < rules.min_holdout_windows) {
      return { error: '当前设置可切分 ' + train + ' 个训练窗口、' + holdout + ' 个独立留出窗口。请减小窗口长度或步长。' }
    }
    split = { train, holdout }
  }
  return {
    ...(split ? { split, coverage } : {}),
    ok: true,
    windows: rows === null ? null : 1 + Math.floor((rows - window) / stride),
    config: { dataset_id: dataset.id, window, stride, seed, columns: [...columns] },
  }
}

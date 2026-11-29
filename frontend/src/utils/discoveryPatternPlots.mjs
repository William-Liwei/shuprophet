const values = x => Array.isArray(x) ? x : []
const finite = x => typeof x === 'number' && Number.isFinite(x)
const clean = value => finite(value) ? value : null

export const ALL_PATTERN_CLUSTERS = Symbol('all-pattern-clusters')

export function analysisVariables(config, result, dataset) {
  const primary = [result?.columns, config?.columns, dataset?.columns].find(v => Array.isArray(v) && v.length) || []
  // Keep indices aligned with the returned vectors even if one variable is unnamed.
  return primary.map((name, index) => ({ name: typeof name === 'string' && name.trim() ? name : '变量 ' + (index + 1), index }))
}

export function projectPatternPoints(raw, clusterIds) {
  const grouped = new Map(clusterIds.map(id => [String(id), []]))
  for (const point of values(raw)) {
    if (!finite(point?.x) || !finite(point?.y)) continue
    grouped.get(String(point?.cluster))?.push([point.x, point.y])
  }
  return grouped
}

export function patternPrototype(cluster, channel) {
  const curve = rows => values(rows).map(row => clean(Array.isArray(row) ? row[channel] : channel === 0 ? row : null))
  const mean = curve(cluster?.mean_curve), example = curve(cluster?.representative)
  return {
    mean, example,
    available: mean.some(finite) || example.some(finite),
    labels: Array.from({ length: Math.max(mean.length, example.length) }, (_, i) => i + 1),
  }
}

export function describeProjectionWindows(result, config, clusters) {
  const categories = new Map(clusters.map(c => [String(c.id), c.name]))
  const range = result?.selection?.train
  const w = config?.window, s = config?.stride
  const firstSignal = result?.columns?.[0]
  const basic = result?.projection_kind === 'basic-first-signal-v1' && typeof firstSignal === 'string' && Boolean(firstSignal.trim())
  const hasGeometry = basic && result?.selection?.policy === 'chronological-prefix-v1'
    && Number.isSafeInteger(w) && w >= 8 && w <= 256 && Number.isSafeInteger(s) && s > 0 && s <= 256
    && range?.first_row === 1 && Number.isSafeInteger(range?.last_row) && range.last_row <= 20000
    && Number.isSafeInteger(range?.analyzed_windows) && range.analyzed_windows === values(result?.points).length
    && range.last_row === (range.analyzed_windows - 1) * s + w
  const records = values(result?.points).flatMap((p, i) => {
    const id = String(p?.cluster)
    if (!finite(p?.x) || !finite(p?.y) || !categories.has(id)) return []
    const first = i*s+1, last = first+w-1
    const verified = hasGeometry && p.window_index === i+1 && p.first_data_row === first && p.last_data_row === last
    return [{ key:i+1, cluster:id, label:categories.get(id), x:p.x, y:p.y,
      window:verified ? { index:p.window_index, first, last } : null }]
  })
  return { basic, firstSignal:basic?firstSignal:null, records, canSearch:records.length>0 && records.every(p=>p.window) }
}

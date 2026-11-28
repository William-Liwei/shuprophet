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

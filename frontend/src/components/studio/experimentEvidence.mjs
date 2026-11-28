export const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : null
const finite = Number.isFinite
export const unavailable = '未提供'
export const measure = (value, format, min = 0, max = Infinity) =>
  finite(value) && value >= min && value <= max ? format(value) : unavailable
export const isCount = value => Number.isSafeInteger(value) && value >= 0
export const displayCount = (value, format) => isCount(value) ? format(value) : unavailable
export const columnsOf = result => Array.isArray(result?.columns)
  ? result.columns.flatMap((name, index) => typeof name === 'string' && name.trim() ? [{ name, index }] : []) : []
export const channelOf = (columns, index) => columns.some(column => column.index === index) ? index : columns[0]?.index
const numeric = n => finite(n) ? n : null
const nonnegative = n => finite(n) && n >= 0 ? n : null
export function sampleCurve(rows, channel, map = numeric) {
  return Array.isArray(rows) && Number.isSafeInteger(channel)
    ? rows.map(row => Array.isArray(row) ? map(row[channel]) : null) : []
}
function paired(real, synthetic, labels) {
  if (!real.length || real.length !== synthetic.length || !real.some(finite) || !synthetic.some(finite)) return null
  return { real, synthetic, labels }
}
export function compareChannel(data, channel, positive = false) {
  const map = positive ? nonnegative : numeric
  const real = sampleCurve(data?.real, channel, map)
  return paired(real, sampleCurve(data?.synthetic, channel, map), real.map((_, i) => i + 1))
}
export function histogramChannel(histograms, channel) {
  const h = Array.isArray(histograms) ? histograms[channel] : null
  if (!Array.isArray(h?.centers) || !h.centers.every(finite) || !Array.isArray(h.real) || !Array.isArray(h.synthetic) ||
      h.centers.length !== h.real.length) return null
  return paired(h.real.map(nonnegative), h.synthetic.map(nonnegative), h.centers.map(v => v.toFixed(2)))
}
export function coverageComparison(coverage) {
  const train = coverage?.train_counts, hold = coverage?.holdout_counts, synth = coverage?.synthetic_counts
  if (![train, hold, synth].every(a => Array.isArray(a) && a.length && a.every(isCount)) ||
      train.length !== synth.length || hold.length !== synth.length) return null
  const ratios = a => { const n = a.reduce((sum, v) => sum + v, 0); return n > 0 ? a.map(v => +(v / n * 100).toFixed(1)) : null }
  const real = ratios(hold), synthetic = ratios(synth)
  return real && synthetic && train.some(v => v > 0) ? { real, synthetic, labels: train.map((_, i) => `模式 ${i + 1}`) } : null
}
export function previewWindows(preview, channel) {
  const holdout = Array.isArray(preview?.real) ? preview.real.map(window => sampleCurve(window, channel)).find(curve => curve.some(finite)) : null
  const synth = Array.isArray(preview?.synthetic) ? preview.synthetic.map((window, index) => ({ index, data: sampleCurve(window, channel) }))
    .filter(window => window.data.some(finite)) : []
  return { holdout, synth }
}
export function relativeGain(utility) {
  const gain = utility?.augmentation_gain_percent
  if (!finite(gain)) return utility?.trtr_mae === 0 ? '基线误差为零，无法计算相对变化' : '未提供相对变化'
  if (gain === 0) return '本次未观察到误差变化'
  return gain > 0 ? `本次误差下降 ${gain.toFixed(1)}% · 需进一步验证` : `本次误差增加 ${Math.abs(gain).toFixed(1)}% · 未观察到收益`
}
export function generationProvenance(job, jobs, datasets) {
  const config = record(job?.config)
  if (!config) return null
  const explicitDatasetId = typeof config.dataset_id === 'string' ? config.dataset_id : null
  const discoveryId = typeof config.discovery_id === 'string' ? config.discovery_id : null
  const discovery = Array.isArray(jobs) ? jobs.find(x => x?.id === discoveryId && x.kind === 'discover' &&
    x.status === 'completed' && typeof x.config?.dataset_id === 'string' && (!explicitDatasetId || x.config.dataset_id === explicitDatasetId)) : null
  // A portable recipe may be available even after the upstream job leaves the workspace list.
  const packageRecipe = record(job?.result?.discovery)
  const embeddedConfig = record(packageRecipe?.config)
  const embedded = discoveryId && packageRecipe?.id === discoveryId &&
    explicitDatasetId && embeddedConfig?.dataset_id === explicitDatasetId ? packageRecipe : null
  const recipeConfig = record(discovery?.config) || (embedded ? embeddedConfig : null)
  const datasetId = explicitDatasetId || discovery?.config.dataset_id || null
  const dataset = Array.isArray(datasets) ? datasets.find(x => x?.id === datasetId) : null
  const result = record(discovery?.result)
  const target = config.target === null ? 'all' : isCount(config.target) ? config.target : null
  const cluster = typeof target === 'number' && Array.isArray(result?.clusters) ? result.clusters.find(c => c?.id === target) : null
  return { datasetId, discoveryId, dataset, discovery, embedded, recipeConfig, target, cluster,
    train: result?.train_windows ?? embedded?.train_windows, holdout: result?.holdout_windows ?? embedded?.holdout_windows }
}

export function reviewSelection(query, jobs, fallback) {
  if (query === undefined) return { pinned: false, job: fallback || null }
  // Explicit links never fall back to another report or export target.
  if (typeof query !== 'string' || !query || query.length > 180) return { pinned: true, job: null }
  const job = Array.isArray(jobs) ? jobs.find(row => row?.kind === 'generate' && row.id === query) : null
  return { pinned: true, job: job || null }
}

export function chartEvidenceTable(option) {
  const series = Array.isArray(option?.series) ? option.series.filter(s => typeof s?.name === 'string' && Array.isArray(s.data)) : []
  const labels = option?.xAxis?.data
  if (!series.length || !Array.isArray(labels) || !labels.length) return null
  return {
    headers: series.map(s => s.name),
    rows: labels.map((label, index) => ({
      label: ['string', 'number'].includes(typeof label) ? String(label) : String(index + 1),
      values: series.map(s => Number.isFinite(s.data[index]) ? String(s.data[index]) : unavailable),
    })),
  }
}

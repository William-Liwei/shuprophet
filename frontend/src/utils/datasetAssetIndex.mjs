export const datasetSource = dataset => ['upload', 'user_upload'].includes(dataset?.source) ? 'upload' : dataset?.source === 'demo' ? 'demo' : 'other'
const normalize = value => typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : ''
const compareName = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' }).compare
const time = value => typeof value === 'string' ? Date.parse(value) : NaN
const nullable = (a, b) => Number.isFinite(a) ? Number.isFinite(b) ? b - a : -1 : Number.isFinite(b) ? 1 : 0
export function datasetAssetIndex(datasets, { search = '', source = 'all', sort = 'newest' } = {}) {
  const needle = normalize(search)
  const fingerprint = /^[0-9a-f]{6,64}$/.test(needle)
  return (Array.isArray(datasets) ? datasets : []).filter(dataset => {
    if (source !== 'all' && datasetSource(dataset) !== source) return false
    return !needle || normalize(dataset.name).includes(needle) ||
      (fingerprint && [dataset.source_sha256, dataset.source_csv_sha256].some(hash => typeof hash === 'string' && /^[0-9a-f]{64}$/i.test(hash) && hash.toLowerCase().startsWith(needle))) ||
      (Array.isArray(dataset.columns) && dataset.columns.some(column => normalize(column).includes(needle)))
  }).sort((a, b) => {
    const byName = compareName(a.name, b.name)
    const byTime = nullable(time(a.created), time(b.created))
    return (sort === 'name' ? byName || byTime : sort === 'rows' ? nullable(a.rows, b.rows) || byTime || byName : byTime || byName) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  })
}

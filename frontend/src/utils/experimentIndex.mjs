import { isJobId } from './studioLineage.mjs'

const normalize = value => typeof value === 'string' ? value.normalize('NFKC').toLocaleLowerCase() : ''
const time = value => {
  const parsed = typeof value === 'string' && value ? Date.parse(value) : NaN
  return Number.isFinite(parsed) ? parsed : null
}
const live = job => job.status === 'running' ? 2 : job.status === 'queued' ? 1 : 0

export function indexExperiments(records, datasets, options = {}) {
  const datasetNames = new Map(datasets.map(row => [row.id, row.name]))
  const sources = new Map(records.filter(row => row.kind === 'discover').map(row => [row.id,row]))
  const terms = normalize(options.query).trim().split(/\s+/).filter(Boolean)
  const validSource = isJobId(options.source) ? options.source : ''
  const results = records.filter(job => {
    if (options.kind && options.kind !== job.kind) return false
    if (options.status && options.status !== job.status) return false
    const discoveredBy = job.kind === 'generate' && isJobId(job.config?.discovery_id) ? job.config.discovery_id : ''
    if (validSource && discoveredBy !== validSource) return false
    const dataset = job.config?.dataset_id || sources.get(discoveredBy)?.config?.dataset_id
    if (options.dataset && dataset !== options.dataset) return false
    const searchable = [job.id, datasetNames.get(dataset), dataset, discoveredBy].map(normalize)
    return terms.every(term => searchable.some(item => item.includes(term)))
  })
  return results.sort((a, b) => {
    if (options.sort === 'active' && live(a) !== live(b)) return live(b) - live(a)
    const aTime = time(a.created), bTime = time(b.created)
    if ((aTime === null) !== (bTime === null)) return aTime === null ? 1 : -1
    if (aTime !== bTime) return options.sort === 'oldest' ? aTime - bTime : bTime - aTime
    return a.id < b.id ? -1 : a.id === b.id ? 0 : 1
  })
}

export const isJobId = id => typeof id === 'string' && /^[\w][\w.-]{0,127}$/.test(id)
export function jobDatasetId(job, records) {
  if (typeof job?.config?.dataset_id === 'string' && job.config.dataset_id) return job.config.dataset_id
  if (job?.kind !== 'generate' || !isJobId(job.config?.discovery_id)) return ''
  const source = records.find(row => row.id === job.config.discovery_id && row.kind === 'discover')
  return typeof source?.config.dataset_id === 'string' ? source.config.dataset_id : ''
}
export function filterJobs(records, datasets, options = {}) {
  const names = new Map(datasets.map(row => [row.id, row.name]))
  const index = new Map(records.map(row => [row.id, row]))
  const term = String(options.query || '').trim().toLocaleLowerCase()
  return records.filter(job => {
    if (options.kind && job.kind !== options.kind) return false
    if (options.status && job.status !== options.status) return false
    const dataset = job.config.dataset_id || index.get(job.config.discovery_id)?.config.dataset_id
    if (options.dataset && dataset !== options.dataset) return false
    return !term || [job.id, names.get(dataset), dataset, job.config.discovery_id].some(v =>
      typeof v === 'string' && v.toLocaleLowerCase().includes(term))
  })
}

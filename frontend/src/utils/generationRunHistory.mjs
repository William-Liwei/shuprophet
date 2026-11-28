import { isJobId } from './studioLineage.mjs'

export const inProgress = job => job?.status === 'queued' || job?.status === 'running'
const validStatus = new Set(['queued','running','completed','failed'])
const date = text => typeof text === 'string' && Number.isFinite(Date.parse(text)) ? Date.parse(text) : -Infinity
export function scopedGenerationRuns(jobs, source) {
  const dataset = source?.config?.dataset_id
  if (!isJobId(source?.id) || source.kind !== 'discover' || source.status !== 'completed' || !dataset) return []
  return jobs.filter(job => job.kind === 'generate' && validStatus.has(job.status) && isJobId(job.id) &&
    job.config?.discovery_id === source.id && (!job.config.dataset_id || job.config.dataset_id === dataset))
    .sort((a,b) => date(b.created)-date(a.created))
}
export function pickSourceRun(runs,id,activated) {
  return (id ? runs.find(run=>run.id===id) : null) || (activated ? runs.find(run=>run.id===activated) : null) || runs[0] || null
}

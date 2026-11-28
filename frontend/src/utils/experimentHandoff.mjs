import { isJobId } from './studioLineage.mjs'

const cleanText = (text, max) => typeof text === 'string' && text.length <= max &&
  text.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(text)
const finiteInt = n => Number.isSafeInteger(n) && n >= 0
const fields = {
  dataset_id: isJobId,
  discovery_id: isJobId,
  columns: columns => Array.isArray(columns) && columns.length > 0 && columns.length <= 256 && columns.every(column => cleanText(column, 128)),
  window: value => finiteInt(value) && value > 0,
  stride: value => finiteInt(value) && value > 0,
  seed: finiteInt,
  count: value => finiteInt(value) && value > 0,
  target: value => value === null || finiteInt(value),
  strength: value => Number.isFinite(value) && value >= 0,
}

export function exactExperimentInput(value, origin, indexHref) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (isJobId(text)) return text
  if (!text || text.length > 2048 || !/^(?:https?:\/\/|\/[^/])/.test(text)) return ''
  try {
    const url = new URL(text, origin)
    const index = new URL(indexHref, origin)
    const strip = pathname => pathname.replace(/\/$/, '')
    if (url.origin !== index.origin || url.username || url.password || strip(url.pathname) !== strip(index.pathname)) return ''
    const ids = url.searchParams.getAll('job')
    return ids.length === 1 && isJobId(ids[0]) ? ids[0] : ''
  } catch { return '' }
}

export function portableRecipe(job) {
  if (!isJobId(job?.id) || !['generate','discover'].includes(job.kind) ||
    !['completed','running','queued','failed'].includes(job.status) || typeof job.config !== 'object' || !job.config) return null
  const config = Object.fromEntries(Object.entries(fields)
    .filter(([key, accept]) => Object.hasOwn(job.config, key) && accept(job.config[key]))
    .map(([key]) => [key, job.config[key]]))
  return { format: 'shuprophet-experiment-recipe-v1', experiment_id: job.id, kind: job.kind, status: job.status, config }
}

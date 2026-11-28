import { isJobId } from './studioLineage.mjs'

export function basicJobQuota(value, rows) {
  if (value?.scope !== 'basic-process' || !Number.isSafeInteger(value.used) ||
      !Number.isSafeInteger(value.limit) || value.limit < 1 || value.used < 0 || value.used > value.limit ||
      typeof value.individual_removal !== 'boolean' ||
      (rows && (value.used !== rows.length || new Set(rows.map(row => row?.id)).size !== rows.length ||
        rows.some(row => !isJobId(row?.id))))) return null
  return { used: value.used, limit: value.limit, remaining: value.limit - value.used, removable: value.individual_removal }
}
export function exactRemovalPreview(value, id) {
  if (!isJobId(id) || value?.id !== id || !['generate', 'discover'].includes(value.kind) ||
      typeof value.created !== 'string' || !Number.isFinite(Date.parse(value.created)) ||
      typeof value.dataset_id !== 'string' || !value.dataset_id ||
      typeof value.dataset_name !== 'string' || !value.dataset_name ||
      !Array.isArray(value.dependents) || value.dependents.some(dep => dep === id || !isJobId(dep)) ||
      (value.dependents.length ? value.token !== null : typeof value.token !== 'string' || !/^[0-9a-f]{64}$/.test(value.token))) return null
  return { id, kind: value.kind, created: value.created, datasetId: value.dataset_id, datasetName: value.dataset_name, dependents: [...new Set(value.dependents)], token: value.token }
}

// Keep API records at the boundary instead of assuming every response is ready to render.
const states = new Set(['queued', 'running', 'completed', 'failed'])
const order = { queued: 0, running: 1, completed: 2, failed: 2 }
export function datasetRecords(value) {
  return Array.isArray(value) ? value.filter(row => typeof row?.id === 'string' && row.id && typeof row.name === 'string') : []
}
export function jobRecord(row) {
  return row && typeof row.id === 'string' && row.id &&
    ['discover', 'generate'].includes(row.kind) && states.has(row.status) &&
    row.config && typeof row.config === 'object' && !Array.isArray(row.config) ? row : null
}
function keepJob(prior, row) {
  return !prior || order[row.status] > order[prior.status] ||
    (row.status === prior.status && (!prior.result || row.result)) ? row : prior
}
export function rememberJob(cache, row, limit = 24) {
  if (!jobRecord(row)) return cache
  const next = new Map(cache)
  const updated = keepJob(next.get(row.id), row)
  next.delete(row.id)
  next.set(row.id, updated)
  while (next.size > limit) next.delete(next.keys().next().value)
  return next
}
export function refreshRememberedJobs(cache, incoming) {
  const next = new Map(cache)
  for (const row of incoming) if (jobRecord(row) && next.has(row.id)) {
    next.set(row.id, keepJob(next.get(row.id), row))
  }
  return next
}
export function combineJobLists(recent, remembered) {
  const rows = new Map(recent.map(row => [row.id, row]))
  for (const row of remembered.values()) rows.set(row.id, keepJob(rows.get(row.id), row))
  return [...rows.values()]
}
export function mergeJobs(current, incoming) {
  const byId = new Map(current.filter(jobRecord).map(row => [row.id, row]))
  for (const row of incoming.filter(jobRecord)) byId.set(row.id, keepJob(byId.get(row.id), row))
  const latest = [...byId.values()].sort((a, b) =>
    (Date.parse(b.created) || 0) - (Date.parse(a.created) || 0))
  // Pending jobs remain visible even while a server's recent-jobs window rolls over.
  const open = latest.filter(j => order[j.status] < 2)
  const finished = latest.filter(j => order[j.status] === 2).slice(0, 150)
  const kept = new Set([...open, ...finished])
  return latest.filter(j => kept.has(j))
}
export function browserStore(type, key, value) {
  try {
    const store = globalThis[type]
    if (value === undefined) return store?.getItem(key) || ''
    if (value === null) store?.removeItem(key)
    else store?.setItem(key, value)
  } catch { /* blocked storage must not prevent access to the data studio */ }
  return ''
}

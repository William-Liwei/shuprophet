const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const integer = (n,low,high) => Number.isSafeInteger(n) && n >= low && n <= high
const identity = row => row && typeof row.name === 'string' && row.name.length > 0
  && integer(row.rows, 1, 20000) && Array.isArray(row.columns) && row.columns.length > 0
  && row.columns.every(x => typeof x === 'string')
  && digest(row.source_sha256) && digest(row.source_csv_sha256)
export function intakeReview(value) {
  if (!identity(value?.candidate) || !Array.isArray(value.matches) || !integer(value.quota?.limit, 1, 24)
    || !integer(value.quota?.used, 0, value.quota.limit) || value.matches.length > value.quota.used) return null
  const seen = new Set()
  for (const row of value.matches) {
    if (!identity(row) || typeof row.id !== 'string' || !/^csv-[0-9a-f]{12}$/.test(row.id)
      || seen.has(row.id) || typeof row.has_experiments !== 'boolean') return null
    seen.add(row.id)
    const c = value.candidate
    const kind = row.source_csv_sha256 === c.source_csv_sha256 ? 'bytes'
      : row.source_sha256 === c.source_sha256 ? 'matrix' : row.name === c.name ? 'name' : null
    if (!kind || row.match !== kind) return null
  }
  return value
}

const SHA256 = /^[0-9a-f]{64}$/i

export function datasetEvidence(dataset, engine) {
  if (!dataset || typeof dataset.id !== 'string' || !dataset.id) return null
  const hash = value => typeof value === 'string' && SHA256.test(value) ? value.toLowerCase() : null
  const matrix = hash(dataset.source_sha256), original = hash(dataset.source_csv_sha256)
  if (!matrix && !original) return null
  const columns = Array.isArray(dataset.columns) && dataset.columns.every(item => typeof item === 'string' && item) ? [...dataset.columns] : []
  const numeric = Number.isSafeInteger(dataset.rows) && dataset.rows >= 0 ? dataset.rows : null
  return {
    schema: 'shuprophet-source-evidence-v1',
    dataset_id: dataset.id,
    engine: ['basic','private'].includes(engine) ? engine : null,
    fingerprint_scope: engine === 'basic' ? 'numeric_matrix' : 'source_supplied_by_engine',
    source_sha256: matrix,
    source_csv_sha256: original,
    rows: numeric,
    columns,
  }
}

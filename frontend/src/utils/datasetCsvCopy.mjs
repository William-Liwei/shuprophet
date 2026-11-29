export function eligibleCsvCopy(dataset) {
  return ['upload','user_upload'].includes(dataset?.source) && /^csv-[0-9a-f]{12}$/.test(dataset?.id || '') &&
    /^[0-9a-f]{64}$/.test(dataset?.source_csv_sha256 || '') && Number.isSafeInteger(dataset.rows) &&
    dataset.rows >= 24 && dataset.rows <= 20000 && Array.isArray(dataset.columns) &&
    dataset.columns.length >= 1 && dataset.columns.length <= 16 &&
    dataset.columns.every(s => typeof s === 'string' && s.trim() && s.length <= 160)
}

const idsMatch = (a, b) => Array.isArray(a) && a.length === b.length && a.every((n,i)=>n === b[i])
export function verifiedCsvCopy(view, config, rowCount) {
  const width = config.indices.length + Number(config.row_index)
  if (view?.version !== 1 || view.dataset_id !== config.dataset_id || view.source_csv_sha256 !== config.source_csv_sha256 ||
      !idsMatch(view.indices, config.indices) || view.labels !== config.labels || view.row_index !== config.row_index ||
      view.rows !== rowCount || !Number.isSafeInteger(view.bytes) || view.bytes < 1 || view.bytes > 8*1024*1024 ||
      !Array.isArray(view.columns) || view.columns.length !== width ||
      !view.columns.every(label=>typeof label === 'string' && label.length > 0 && label.length <= 160) ||
      !Array.isArray(view.preview) || view.preview.length !== Math.min(rowCount,3) ||
      !view.preview.every(row=>Array.isArray(row) && row.length === width && row.every(cell=>typeof cell==='string' && /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(cell))) ||
      typeof view.csv !== 'string' || view.csv.length > view.bytes || new TextEncoder().encode(view.csv).byteLength !== view.bytes) return null
  const escapeCell = value => /[",\r\n]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value
  const prefix = [view.columns, ...view.preview].map(row=>row.map(escapeCell).join(',')+'\r\n').join('')
  if (!view.csv.startsWith(prefix) || !view.csv.endsWith('\r\n') || view.csv.split('\r\n').length !== view.rows+2) return null
  return view
}

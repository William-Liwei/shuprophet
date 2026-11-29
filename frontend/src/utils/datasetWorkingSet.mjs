import { datasetBookmarkId } from './datasetBookmark.mjs'
import { datasetSource } from './datasetAssetIndex.mjs'

export const WORKING_SET_KEY = 'studio-basic-dataset-working-set-v1'
export const WORKING_SET_LIMIT = 8
const DIGEST = /^[a-f0-9]{64}$/
const digest = value => typeof value === 'string' && DIGEST.test(value) ? value : null
export function workingIdentity(dataset) {
  const id = datasetBookmarkId(dataset?.id)
  const source = datasetSource(dataset)
  const evidence = source === 'upload' ? digest(dataset.source_schema ? dataset.source_binding_sha256 : dataset.source_csv_sha256)
    : source === 'demo' ? digest(dataset.source_sha256) : null
  return id && evidence ? { id, evidence } : null
}
export function readWorkingSet(raw) {
  if (typeof raw !== 'string' || raw.length > 4096) return []
  try {
    const items = JSON.parse(raw)
    if (!Array.isArray(items)) return []
    const seen = new Set()
    return items.flatMap(item => {
      const id = datasetBookmarkId(item?.id), evidence = digest(item?.evidence)
      if (!id || !evidence || seen.has(id) || seen.size >= WORKING_SET_LIMIT) return []
      seen.add(id)
      return [{ id,evidence }]
    })
  } catch { return [] }
}
export function workingRows(marks, datasets) {
  return marks.map(mark => {
    const candidates = datasets.filter(d => d?.id === mark.id)
    const item = candidates.length === 1 ? candidates[0] : null
    return { id:mark.id, dataset:workingIdentity(item)?.evidence === mark.evidence ? item : null }
  })
}

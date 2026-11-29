const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
export const datasetBookmarkId = value => typeof value === 'string' && idPattern.test(value) ? value : null

export function datasetBookmark(query, registry, { connected, loading } = {}) {
  if (query === undefined) return { state:'none' }
  const id = datasetBookmarkId(query)
  if (!id) return { state:'invalid' }
  if (!connected || loading) return { state:loading ? 'checking' : 'offline' }
  const matches = Array.isArray(registry) ? registry.filter(item=>item?.id===id) : []
  if (matches.length !== 1) return { state:matches.length ? 'ambiguous' : 'missing' }
  return { state:'found', dataset:matches[0] }
}
export function exactDatasetRoute(value) {
  const id = datasetBookmarkId(value)
  return id ? { path:'/datasets',query:{asset:id} } : null
}

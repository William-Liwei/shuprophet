// Demo recipes intentionally have fixed window, stride and seed. Keep the order of variables.
const WINDOW = 48
const SEED = 42
const labels = { energy: '能源负荷', equipment: '设备传感器' }

export function demoOptions(demos) {
  const used = new Set()
  return (Array.isArray(demos) ? demos : []).flatMap(demo => {
    if (typeof demo?.id !== 'string' || !/^[\w][\w.-]{0,127}$/.test(demo.id) || used.has(demo.id)) return []
    const name = labels[demo.id] || (typeof demo.name === 'string' ? demo.name.trim() : '')
    if (!name) return []
    used.add(demo.id)
    return [{ id: demo.id, name, rows: Number.isSafeInteger(demo.rows) && demo.rows > 0 ? demo.rows : null }]
  })
}

export function demoRecipe(dataset, maxColumns = 16) {
  if (typeof dataset?.id !== 'string' || !Array.isArray(dataset.columns)) return null
  const limit = Number.isSafeInteger(maxColumns) && maxColumns > 0 ? Math.min(16, maxColumns) : 16
  const columns = dataset.columns.slice(0, limit)
  if (!columns.length || columns.some(name => typeof name !== 'string' || !name.trim()) || new Set(columns).size !== columns.length) return null
  return { dataset_id: dataset.id, window: WINDOW, stride: WINDOW, seed: SEED, columns }
}

export function reusableDemoRun(jobs, recipe) {
  if (!recipe || !Array.isArray(jobs)) return null
  const matches = jobs.filter(job => {
    const c = job?.config
    return job?.kind === 'discover' && c?.dataset_id === recipe.dataset_id && c.window === recipe.window &&
      c.stride === recipe.stride && c.seed === recipe.seed && Array.isArray(c.columns) &&
      c.columns.length === recipe.columns.length && c.columns.every((col, i) => col === recipe.columns[i]) &&
      (['queued', 'running'].includes(job.status) || (job.status === 'completed' && job.result && typeof job.result === 'object'))
  })
  // An already-completed run is immediately useful, even when a duplicate is still running.
  return matches.find(job => job.status === 'completed') || matches[0] || null
}

import { checkDiscoveryConfig, discoveryPreset } from './discoveryWindowChecks.mjs'

export const discoveryIsPending = job => ['queued', 'running'].includes(job?.status)
export function activeDiscoveryJob(jobs, chosen) {
  if (!Array.isArray(jobs)) return null
  return jobs.find(j => j.id === chosen) || jobs.find(discoveryIsPending) || jobs.find(j => j.status === 'completed') || jobs[0] || null
}

export function recoveryConfig(dataset, config = {}, rules = null) {
  config = config || {}
  const saved = {
    window: config.window,
    stride: config.stride,
    seed: config.seed,
    columns: Array.isArray(config.columns) ? config.columns : [...(dataset?.columns || [])],
  }
  const stale = checkDiscoveryConfig(dataset, saved, rules)
  return stale.ok ? { values: saved, usedPreset: false } : { values: discoveryPreset(dataset, rules), usedPreset: true }
}

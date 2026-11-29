import { isJobId } from './studioLineage.mjs'

const basicEngine = '鼠先知引擎-基础版'
const method = 'basic-resample-noise-v1'
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const cfgKeys = new Set(['dataset_id', 'discovery_id', 'count', 'strength', 'target', 'seed'])
const orders = new Set(['ascending', 'generated', 'absent', 'unverified'])
const metrics = [
  { id: 'wasserstein_mean', label: '标准化分布差异', cap: Infinity, read: e => e?.wasserstein_mean },
  { id: 'acf_mae', label: '时间依赖差异（MAE）', cap: 2, read: e => e?.acf_mae },
  { id: 'spectral_js_distance', label: '频谱差异（JS）', cap: 1, read: e => e?.spectral_js_distance },
  { id: 'coverage_ratio', label: '训练模式覆盖率（0–1）', cap: 1, read: e => e?.coverage?.ratio },
]
const validColumns = value => Array.isArray(value) && integer(value.length,1,2) &&
  value.every(c => typeof c === 'string' && c.trim()) && new Set(value).size === value.length
const sameColumns = (a,b) => validColumns(a) && validColumns(b) && a.length===b.length && a.every((col,i)=>col===b[i])
const finite = (value, max = Infinity) => Number.isFinite(value) && value >= 0 && value <= max
const textCmp = (a, b) => a < b ? -1 : a > b ? 1 : 0

function fixedRecipe(job) {
  const c = job?.config, r = job?.result, source = r?.discovery, split = r?.split, upstream = source?.config
  if (job?.kind !== 'generate' || job.status !== 'completed' || job.engine !== basicEngine || r?.method !== method ||
      !isJobId(job.id) || !c || Object.keys(c).some(k => !cfgKeys.has(k)) ||
      !isJobId(c.dataset_id) || !isJobId(c.discovery_id) || !integer(c.count,8,512) ||
      !integer(c.seed,0,2147483647) || !(finite(c.strength,.3) && c.strength >= .01) ||
      !(c.target === null || integer(c.target,0,2)) ||
      c.discovery_id !== source?.id || c.dataset_id !== upstream?.dataset_id ||
      !sameColumns(upstream?.columns,r?.columns) || !integer(upstream.window,8,256) || !integer(upstream.stride,1,256) ||
      !orders.has(split?.order) || !integer(split.train_rows,1,20000) || !integer(split.holdout_rows,1,20000) ||
      !integer(split.train_rows+split.holdout_rows,1,20000) ||
      Math.floor((split.train_rows+split.holdout_rows)*4/5) !== split.train_rows ||
      !integer(source.train_windows,3,180) || !integer(source.holdout_windows,1,180) ||
      r.sampling?.candidates !== c.count || r.sampling?.acceptance_rate !== 1) return null
  const windows = rows => Math.min(180, Math.max(0, Math.floor((rows-upstream.window)/upstream.stride)+1))
  if (windows(split.train_rows) !== source.train_windows || windows(split.holdout_rows) !== source.holdout_windows) return null
  const fixed = {
    dataset_id:c.dataset_id, discovery_id:c.discovery_id, method, count:c.count, strength:c.strength, target:c.target,
    window:upstream.window, stride:upstream.stride, order:split.order,
    train_rows:split.train_rows, holdout_rows:split.holdout_rows,
    train_windows:source.train_windows, holdout_windows:source.holdout_windows,
  }
  const signature = JSON.stringify([fixed,r.columns])
  const values = Object.fromEntries(metrics.map(m => {
    const value = m.read(r.evaluation)
    return [m.id,finite(value,m.cap) ? (value===0 ? 0 : value) : null]
  }))
  return { fixed, signature, columns:r.columns, seed:c.seed, id:job.id, values }
}

export const hasBasicSeedRecipe = job => Boolean(fixedRecipe(job))

export function basicSeedSensitivity(anchor, jobs) {
  const base = fixedRecipe(anchor)
  if (!base) return null
  const byId = new Map([[base.id,base]])
  let excluded = 0
  const seen = new Set([base.id])
  for (const job of Array.isArray(jobs) ? jobs : []) {
    if (job?.kind !== 'generate' || job?.status !== 'completed' || !isJobId(job.id) ||
        job?.config?.discovery_id !== base.fixed.discovery_id || seen.has(job.id)) continue
    seen.add(job.id)
    const row = fixedRecipe(job)
    if (row?.signature === base.signature) byId.set(row.id,row)
    else excluded++
  }
  const bySeed = new Map()
  for (const row of byId.values()) {
    if (!bySeed.has(row.seed)) bySeed.set(row.seed,[])
    bySeed.get(row.seed).push(row)
  }
  const seeds = [...bySeed.entries()].sort(([a],[b]) => a-b).map(([seed,rows]) => {
    const records = rows.map(row=>row.id).sort(textCmp)
    const conflict = rows.some(row=>metrics.some(({id})=>row.values[id] !== rows[0].values[id]))
    return { seed, records, conflict,
      representative:conflict ? null : records.includes(base.id) ? base.id : records[0],
      values:conflict ? null : { ...rows[0].values } }
  })
  const eligible = seeds.filter(row=>!row.conflict)
  const summaries = metrics.map(({id,label}) => {
    const entries = eligible.filter(row=>row.values[id]!==null)
    if (!entries.length) return { id,label,support:0,minimum:null,maximum:null,span:null,lowSeed:null,highSeed:null }
    let lo = entries[0], hi = entries[0]
    for (const row of entries) {
      if (row.values[id]<lo.values[id]) lo=row
      if (row.values[id]>hi.values[id]) hi=row
    }
    return { id,label,support:entries.length,minimum:lo.values[id],maximum:hi.values[id],
      span:entries.length>=2 ? hi.values[id]-lo.values[id] : null,lowSeed:lo.seed,highSeed:hi.seed }
  })
  return { anchor:base.id, anchorSeed:base.seed, fixed:base.fixed, columns:[...base.columns], seeds, summaries, excluded,
    eligible:eligible.length, equalRepeats:eligible.reduce((n,row)=>n+row.records.length-1,0),
    conflicts:seeds.length-eligible.length }
}

export function portableSeedSensitivity(anchor,jobs) {
  const study=basicSeedSensitivity(anchor,jobs)
  if (!study || study.eligible<2) return null
  const { fixed, seeds, summaries, eligible, equalRepeats, conflicts, excluded }=study
  return {
    format:'shuprophet-basic-seed-sensitivity-v1', anchor:study.anchor, anchor_seed:study.anchorSeed,
    fixed:{ ...fixed, column_count:study.columns.length }, scope:'currently-visible-completed-jobs',
    support:{ eligible_seeds:eligible, repeated_records:equalRepeats, conflicting_seeds:conflicts, excluded_same_source:excluded },
    seeds,
    summaries:summaries.map(({label,...summary})=>summary),
    interpretation:'descriptive-observed-ranges-not-statistical-significance',
  }
}

import { coverageDiagnostic } from './coverageDiagnostic.mjs'
import { isJobId } from './studioLineage.mjs'

export const BASIC_CRITERIA_METHOD = 'basic-resample-noise-v1'
export const criteriaDefinitions = Object.freeze([
  { key:'wasserstein', label:'标准化分布距离', direction:'max', limit:null, reference:'quality-coordinates' },
  { key:'acf', label:'自相关 MAE', direction:'max', limit:2, reference:'quality-coordinates' },
  { key:'spectral', label:'频谱 JS 距离', direction:'max', limit:1, reference:'quality-coordinates' },
  { key:'mode_coverage', label:'训练模式覆盖率', direction:'min', limit:100, percentage:true, reference:'quality-coverage' },
  { key:'exact_duplicate', label:'训练窗口精确重复率', direction:'max', limit:100, percentage:true, reference:'quality-copying' },
].map(Object.freeze))
const number = (value,max=Infinity) => typeof value==='number' && Number.isFinite(value) && value>=0 && value<=max ? value : null

export function measuredCriteria(evaluation, counts={}) {
  const mode = coverageDiagnostic(evaluation?.coverage,{ basic:true, train:counts?.train, synthetic:counts?.synthetic })
  const trustworthy = mode.mapping && mode.rows.length===3 && mode.rows.every((row,i)=>row.id===i) && mode.totals.train>0 && mode.totals.synthetic>0 &&
    !mode.reportedMismatch && (evaluation.coverage.ratio===undefined || number(evaluation.coverage.ratio,1)!==null) && mode.computed && Number.isSafeInteger(counts?.train) && Number.isSafeInteger(counts?.synthetic) &&
    mode.totals.train===counts.train && mode.totals.synthetic===counts.synthetic &&
    (evaluation.coverage.training_modes===undefined || evaluation.coverage.training_modes===mode.computed.eligible) &&
    (evaluation.coverage.generated_modes===undefined || evaluation.coverage.generated_modes===mode.computed.seen)
  return { wasserstein:number(evaluation?.wasserstein_mean), acf:number(evaluation?.acf_mae,2),
    spectral:number(evaluation?.spectral_js_distance,1), mode_coverage:trustworthy ? mode.computed.share : null,
    exact_duplicate:number(evaluation?.privacy?.exact_duplicate_rate,1) }
}

export function criterionValue(raw,max) {
  const text=typeof raw==='string' ? raw.trim() : ''
  if (!text) return {state:'unset'}
  if (text.length>48 || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return {state:'invalid'}
  const value=number(Number(text),max ?? Infinity)
  // Preserve genuine zero, but reject a nonzero number that underflowed to zero.
  if (value===null || (value===0 && /[1-9]/.test(text.split(/[eE]/)[0]))) return {state:'invalid'}
  return {state:'set',value}
}

export function evaluateCriteria(report,counts,inputs) {
  const measured=measuredCriteria(report,counts)
  return criteriaDefinitions.map(def=>{
    const observed=measured[def.key], bound=criterionValue(inputs?.[def.key],def.limit)
    let state=bound.state
    if (state==='set') {
      const limit=bound.value/(def.percentage?100:1)
      state=observed===null ? 'unresolved' : (def.direction==='min' ? observed>=limit : observed<=limit) ? 'within' : 'outside'
    }
    return { ...def, observed, bound:bound.value ?? null, state }
  })
}
export function criteriaRecord(jobId, method, report, counts, inputs) {
  if (!isJobId(jobId) || method!==BASIC_CRITERIA_METHOD) return null
  const checks=evaluateCriteria(report,counts,inputs)
  if (checks.some(row=>row.state==='invalid') || !checks.some(row=>row.state!=='unset')) return null
  return { schema:'shuprophet-descriptive-criteria-v1', experiment_id:jobId, method,
    scope:'User-set descriptive checks on recorded Basic diagnostics; not a quality score, privacy test, or release approval.',
    checks:checks.filter(row=>row.state!=='unset').map(row=>({
      metric:row.key, comparison:row.direction==='min'?'at_least':'at_most', threshold:row.bound,
      threshold_unit:row.percentage?'percent':'unitless', observed_value:row.observed,
      observed_unit:row.percentage?'fraction':'unitless', result:row.state,
    })),
  }
}

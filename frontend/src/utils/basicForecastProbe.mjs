const natural=n=>Number.isSafeInteger(n)&&n>=0
const error=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0
export const probeMethods=[
  ['persistence','沿用上一个值'],['real','仅真实训练'],['synthetic','仅合成训练'],['balanced','真实与合成各 50% 权重'],
]
export function basicForecastRows(raw, column, basic){
  if(!basic || raw?.protocol!=='basic-one-step-linear-v1' || raw.horizon!==1 || raw.min_pairs!==16 ||
    !Array.isArray(raw.variables) || !raw.variables.length || raw.variables.length>2) return null
  const v=raw.variables[column]
  if(!v || typeof v.variable!=='string' || !v.variable.trim() ||
    ![v.real_pairs,v.holdout_pairs,v.synthetic_pairs].every(natural)) return null
  if(v.status==='insufficient_holdout' && v.holdout_pairs<raw.min_pairs) return {...v, rows:[]}
  if(v.status!=='measured' || v.holdout_pairs<raw.min_pairs || !v.metrics?.persistence) return null
  const rows=probeMethods.map(([key,label])=>{
    const metric=v.metrics?.[key]
    return {key,label,metric:error(metric?.mae)&&error(metric?.rmse)?metric:null}
  })
  if(!rows[0].metric) return null
  const counts=v.balanced_vs_real
  const paired=counts && rows[1].metric && rows[3].metric && [counts.lower,counts.tied,counts.higher].every(natural) &&
    counts.lower+counts.tied+counts.higher===v.holdout_pairs ? counts:null
  return {...v, rows, paired}
}
export function showProbeError(n){
  return n.toLocaleString('zh-CN',{maximumSignificantDigits:7})
}

const fields = [
 ['trtr_mae','真实数据训练','参照组'],
 ['tstr_mae','合成数据训练','仅使用合成样本的训练结果'],
 ['augmented_mae','真实 + 合成数据训练','混合训练结果'],
 ['persistence_mae','持续值参照','不等于增强策略'],
]
const score = value => Number.isFinite(value) && value>=0 ? value : null
export function formatForecastValue(value) {
  if (!Number.isFinite(value)) return '未提供'
  if (Object.is(value,-0) || value===0) return '0'
  return Math.abs(value)<.01 || Math.abs(value)>=1000000 ? value.toExponential(4)
    : new Intl.NumberFormat('zh-CN',{maximumFractionDigits:5}).format(value)
}
export function forecastEvidence(utility) {
  const rows=fields.map(([key,label,role])=>({key,label,role,value:score(utility?.[key])}))
  const real=rows[0].value,mixed=rows[2].value
  const paired=real!==null&&mixed!==null
  const difference=paired?mixed-real:null
  const relative=paired&&real>0?difference/real*100:null
  const relativeChange=Number.isFinite(relative)?relative:null
  const reported=Number.isFinite(utility?.augmentation_gain_percent)?utility.augmentation_gain_percent:null
  // Existing report's "gain" is positive for a fall; this view's difference is B−A.
  const ratioMismatch=reported!==null&&relativeChange!==null&&Math.abs(reported+relativeChange)>.1
  return {rows,visible:rows.filter(row=>row.value!==null).length,paired,difference,relativeChange,
    zeroBaseline:paired&&real===0,hasOnlyReportedRatio:reported!==null&&!paired,ratioMismatch,
    overflow:paired&&real>0&&relativeChange===null}
}

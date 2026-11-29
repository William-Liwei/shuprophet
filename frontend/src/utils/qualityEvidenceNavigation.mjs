import { basicForecastRows } from './basicForecastProbe.mjs'
import { coverageDiagnostic } from './coverageDiagnostic.mjs'
import { forecastEvidence } from './forecastEvidence.mjs'
import { qualityCoordinates } from './qualityCoordinates.mjs'

const sections = [
 ['quality-coordinates','分布与时间结构'],
 ['quality-coverage','模式覆盖'],
 ['quality-forecast','下游预测检查'],
 ['quality-copying','复制诊断'],
]
const count = fields=>fields.filter(value=>value===true).length
const ratio = value=>Number.isFinite(value)&&value>=0&&value<=1
const nonnegative = value=>Number.isFinite(value)&&value>=0

export function qualityEvidenceNavigation(evaluation,index,{basic=false,windowLength,basicProbe}={}) {
  const coordinates=qualityCoordinates(evaluation,index,{basic,windowLength})
  const paired=count(['histogram','acf','spectrum'].map(key=>coordinates[key].paired>0))
  const coverage=coverageDiagnostic(evaluation?.coverage,{basic})
  const probe=basicForecastRows(basicProbe,index,basic)
  const forecast=forecastEvidence(evaluation?.utility)
  const copy=count([ratio(evaluation?.privacy?.exact_duplicate_rate),ratio(evaluation?.privacy?.close_to_train_rate),
    nonnegative(evaluation?.privacy?.nearest_train_rms_median)])
  const descriptions=[
    `当前变量 ${paired} / 3 类图有配对值`,
    coverage.reportedMismatch?'整体覆盖值与明细冲突':coverage.rows.length?`报告提供 ${coverage.rows.length} 组窗口计数`:'无可读的逐模式明细',
    probe ? (probe.status==='measured' ? '当前变量有成对的一步预测误差' : '当前变量的留出观测不足') : forecast.visible?`报告记录了 ${forecast.visible} 项误差，协议未核实`:basic?'基础版未评估':'没有有效预测误差',
    copy?`${copy} 项复制诊断，不代表隐私评估`:'没有有效复制诊断',
  ]
  return sections.map(([id,label],i)=>({id,label,description:descriptions[i]}))
}
export function qualityHash(hash) {
  if (hash==='#quality-navigation') return 'quality-navigation'
  return typeof hash==='string' && sections.some(([id])=>hash===`#${id}`) ? hash.slice(1) : ''
}
export function exactEvidenceChannel(value, columns) {
  if (typeof value!=='string' || !/^(0|[1-9][0-9]*)$/.test(value)) return null
  const channel=Number(value)
  return Number.isSafeInteger(channel)&&columns.some(column=>column.index===channel)?channel:null
}

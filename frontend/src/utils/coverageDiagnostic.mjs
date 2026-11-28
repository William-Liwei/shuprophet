const whole = value => Number.isSafeInteger(value) && value >= 0
const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1
const fields = {train:'train_counts', holdout:'holdout_counts', synthetic:'synthetic_counts'}

export function coverageDiagnostic(evidence, { basic=false, clusters=[], target, train, holdout, synthetic }={}) {
  const sections=Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,Array.isArray(evidence?.[field]) ? evidence[field] : null]))
  const size=Math.max(0,...Object.values(sections).map(values=>values?.length || 0))
  if (!size || size>256) return {rows:[],totals:{},notices:[],targetRow:null,mapping:false,computed:null,reportedMismatch:false}
  const ids=Array.isArray(evidence?.mode_ids) && evidence.mode_ids.length===size && evidence.mode_ids.every(whole) &&
    new Set(evidence.mode_ids).size===size ? evidence.mode_ids : basic && size===3 ? [0,1,2] : null
  const groups=new Map(Array.isArray(clusters) ? clusters.filter(row=>whole(row?.id) && typeof row.name==='string').map(row=>[row.id,row.name]) : [])
  const counts=Object.fromEntries(Object.entries(sections).map(([key,values])=>[key,
    Array.from({length:size},(_,i)=>whole(values?.[i]) ? values[i] : null)]))
  const totals=Object.fromEntries(Object.entries(counts).map(([key,values])=>{
    const n=values.reduce((sum,value)=>value===null ? NaN : sum+value,0)
    return [key,whole(n)?n:null]
  }))
  const share=(key,count)=>count!==null && totals[key]>0 ? count/totals[key] : null
  const rows=Array.from({length:size},(_,i)=>{
    const id=ids?.[i] ?? null
    const cells=Object.fromEntries(Object.keys(counts).map(key=>[key,{count:counts[key][i],share:share(key,counts[key][i])}]))
    return {key:`row-${i}`,id,label:id===null?`报告位置 ${i+1}`:`模式 ID ${id}${groups.get(id) ? ` · ${groups.get(id)}` : ''}`,
      cells, novel:cells.train.count===0 && (cells.holdout.count>0 || cells.synthetic.count>0)}
  })
  const notices=[]
  if (Object.values(totals).some(value=>value===null)) notices.push('至少一组选项缺计数；该组不计算比例或总数。')
  if (Object.values(totals).some(value=>value===0)) notices.push('总窗口数为 0 的组保留计数，不计算百分比。')
  const reference={train,holdout,synthetic}
  const sideNames={train:'训练',holdout:'留出',synthetic:'生成'}
  for(const key of Object.keys(counts)) {
    if (whole(reference[key]) && totals[key]!==null && reference[key]!==totals[key])
      notices.push(`${sideNames[key]}分组计数合计 ${totals[key]} 与实验元数据的 ${reference[key]} 不同。这里只按已报告分组计数计算占比。`)
  }
  const eligible=rows.filter(row=>row.cells.train.count>0)
  const seen=eligible.filter(row=>row.cells.synthetic.count>0)
  const computed=basic && totals.train>0 && totals.synthetic!==null ? {eligible:eligible.length,seen:seen.length,share:seen.length/eligible.length} : null
  const reportedMismatch=Boolean(computed && fraction(evidence?.ratio) && Math.abs(computed.share-evidence.ratio)>1e-6)
  if (reportedMismatch)
    notices.push('引擎报告的整体覆盖率与计数推导不一致；不把该值当作确认的覆盖结果。')
  if (rows.some(row=>row.novel)) notices.push('有窗口落到训练中计数为零的位置；这不是发现新工况或新模式的证明。')
  const targetRow=whole(target) ? rows.find(row=>row.id===target) || null : null
  return {rows,totals,notices,targetRow,mapping:Boolean(ids),computed,reportedMismatch}
}

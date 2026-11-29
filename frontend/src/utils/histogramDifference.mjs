const maxBinRoundingDrift = 0.000061 // Basic rounds 12 probabilities to 5 decimal places.
const EPS = 1e-12
const probability = n => Number.isFinite(n) && n>=0 && n<=1
const total = arr => arr.reduce((sum,value)=>sum+value,0)

export function histogramDifference(pair) {
  const { labels, real, synthetic, paired, total: size } = pair ?? {}
  if (size!==12 || paired!==size || !Array.isArray(labels) || labels.length!==size ||
      new Set(labels).size!==size || !labels.every(label=>typeof label==='string'&&label.trim().length) ||
      ![real,synthetic].every(series=>Array.isArray(series)&&series.length===size&&Array.from(series).every(probability)))
    return { status:'incomplete' }
  const a=total(real),b=total(synthetic)
  if (Math.abs(1-a)>maxBinRoundingDrift || Math.abs(1-b)>maxBinRoundingDrift)
    return { status:'mass-conflict' }

  const rows=labels.map((label,index)=>{
    const hold=real[index]/a, synth=synthetic[index]/b
    const rawDelta=synth-hold, delta=Math.abs(rawDelta)<EPS?0:rawDelta
    return { index,label,hold,synth,delta }
  })
  const gain=rows.filter(row=>row.delta>0).sort((a,b)=>Math.abs(b.delta-a.delta)<EPS?a.index-b.index:b.delta-a.delta)
  const loss=rows.filter(row=>row.delta<0).sort((a,b)=>Math.abs(b.delta-a.delta)<EPS?a.index-b.index:a.delta-b.delta)
  return { status:'ready', rows, gain, loss, unchanged:rows.length-gain.length-loss.length,
    totalVariation:total(rows.map(row=>Math.abs(row.delta)))/2 }
}
export function deltaLabel(fraction,{signed=false}={}) {
  if (!Number.isFinite(fraction)) return '未提供'
  const n=Math.abs(fraction)*100
  if (!n) return '0'
  const sign=fraction<0?'−':signed?'+':''
  if(n<0.01) return sign+'<0.01'
  return sign+n.toLocaleString('zh-CN',{maximumFractionDigits:2})
}

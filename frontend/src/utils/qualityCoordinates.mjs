const finite = Number.isFinite
const inRange = (value,min,max) => finite(value) && value >= min && value <= max
const reportMatrix = (data,index,min,max) => Array.isArray(data)
  ? Array.from(data,row=>Array.isArray(row) && inRange(row[index], min, max) ? row[index] : null) : []

export function preciseCoordinateLabels(values) {
  if (!Array.isArray(values) || !values.every((value,i)=>finite(value) && (!i || value>values[i-1]))) return null
  for (const digits of [6,9,12,15,17]) {
    const labels=values.map(value=>String(Number(value.toPrecision(digits))))
    if (new Set(labels).size===values.length) return labels
  }
  return values.map(String)
}

export function diagnosePairs(a,b,labels) {
  if (!Array.isArray(labels) || !labels.length || a.length!==labels.length || b.length!==labels.length) {
    return { paired:0,total:0,reason:'此变量未报告同一坐标的数据。' }
  }
  const paired=a.filter((value,i)=>finite(value)&&finite(b[i])).length
  return paired ? {real:a,synthetic:b,labels,paired,total:labels.length}
    : {paired:0,total:labels.length,reason:'这个变量没有双方均有效的共同位置。'}
}

export function qualityCoordinates(evaluation, index, { basic = false, windowLength } = {}) {
  const active=Number.isSafeInteger(index)&&index>=0
  const hist=active&&Array.isArray(evaluation?.histograms)?evaluation.histograms[index]:null
  const centers=preciseCoordinateLabels(hist?.centers)
  const fractions=arr=>Array.isArray(arr)?Array.from(arr,value=>inRange(value,0,1)?value:null):[]
  const histogram=!centers&&Array.isArray(hist?.centers)&&hist.centers.length
    ? {paired:0,total:0,reason:'报告的分箱中心有重复、非升序或无法读取，未绘制。'}
    : diagnosePairs(fractions(hist?.real),fractions(hist?.synthetic),centers)
  const acfA=active?reportMatrix(evaluation?.acf?.real,index,-1,1):[]
  const acfB=active?reportMatrix(evaluation?.acf?.synthetic,index,-1,1):[]
  const acf=diagnosePairs(acfA,acfB,acfA.map((_,i)=>i+1))
  const spectrumA=active?reportMatrix(evaluation?.spectrum?.real,index,0,basic?1:Infinity):[]
  const spectrumB=active?reportMatrix(evaluation?.spectrum?.synthetic,index,0,basic?1:Infinity):[]
  const fft=basic&&Number.isSafeInteger(windowLength)&&windowLength>=8&&windowLength<=256?2**Math.ceil(Math.log2(windowLength)):null
  const physical=Boolean(fft&&spectrumA.length===fft/2&&spectrumB.length===fft/2)
  const spectrum=diagnosePairs(spectrumA,spectrumB,spectrumA.map((_,i)=>physical?(i+1)/fft:i+1))
  return {histogram,acf,spectrum,sampledFrequency:physical,
    wasserstein:basic&&inRange(hist?.wasserstein,0,Infinity)?hist.wasserstein:null}
}

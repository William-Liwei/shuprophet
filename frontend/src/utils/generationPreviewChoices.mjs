const inspect = (windows, channel, kind) => (Array.isArray(windows) ? windows.slice(0,24) : []).flatMap((window,index) => {
  if (!Array.isArray(window)) return []
  const data = Array.from(window,row => Array.isArray(row) && Number.isFinite(row[channel]) ? row[channel] : null)
  let min=Infinity,max=-Infinity,valid=0
  for (const value of data) {
    if (value===null) continue
    min=Math.min(min,value);max=Math.max(max,value);valid++
  }
  return valid ? [{key:`${kind}-${index+1}`,position:index+1,data,min,max,valid,steps:data.length}] : []
})
export function generationPreviewChoices(preview, channel) {
  if (!Number.isSafeInteger(channel) || channel<0) return {holdout:[],synthetic:[],domain:null,count:0}
  const holdout=inspect(preview?.real,channel,'holdout')
  const synthetic=inspect(preview?.synthetic,channel,'synthetic')
  const all=[...holdout,...synthetic]
  if (!all.length) return {holdout,synthetic,domain:null,count:0}
  const min=Math.min(...all.map(row=>row.min)),max=Math.max(...all.map(row=>row.max))
  const spread=max-min
  const pad=spread>0&&Number.isFinite(spread) ? spread*.04 : Math.max(Math.abs(min)*.025,1e-6)
  return {holdout,synthetic,domain:[Number.isFinite(min-pad)?min-pad:min,Number.isFinite(max+pad)?max+pad:max],count:all.length}
}
export function displayedGenerationWindows(choices,holdoutChoice,syntheticChoice) {
  const holdout=choices.holdout.find(row=>row.key===holdoutChoice)
  const synthetic=syntheticChoice==='all'?choices.synthetic:choices.synthetic.filter(row=>row.key===syntheticChoice)
  return [...(holdout?[{...holdout,source:'holdout'}]:[]),...synthetic.map(row=>({...row,source:'synthetic'}))]
}

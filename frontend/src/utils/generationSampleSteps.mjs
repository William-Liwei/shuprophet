const CSV_LIMIT=6144
const safeWindow=position=>Number.isSafeInteger(position)&&position>0&&position<=24
export function sampleValuesAt(visible,step) {
 if (!Number.isSafeInteger(step)||step<1) return []
 return visible.map(row=>{
  const value=row.data[step-1]
  return {key:row.key,source:row.source,window:row.position,value:Number.isFinite(value)?value:null}
 })
}
export function reviewSyntheticSlice(visible,channel,start,end) {
 const rows=visible.filter(row=>row.source==='synthetic'&&safeWindow(row.position))
 const max=Math.max(0,...rows.map(row=>row.data.length))
 if (!rows.length) return {error:'当前没有可导出的可见合成窗口。'}
 if (!Number.isSafeInteger(channel)||channel<0||channel>15) return {error:'变量位置不可验证。'}
 if (![start,end].every(Number.isSafeInteger)||start<1||end<start||end>max) return {error:'区间应是 1 到 '+max+' 之间的有效整数步。'}
 if (rows.length*(end-start+1)>CSV_LIMIT) return {error:'所选区间过大，请缩短步数后再预览。'}
 const body=['signal_slot,preview_window,step,value'], examples=[]
 let missing=0
 for (const row of rows) for(let step=start;step<=end;step++){
  const raw=row.data[step-1], value=Number.isFinite(raw)?raw:null
  if (value===null)missing++
  if (examples.length<5) examples.push({ window:row.position, step, value })
  const numeric=value===null?'':Object.is(value,-0)?'-0':String(value)
  body.push([channel+1,row.position,step,numeric].join(','))
 }
 const csv=body.join('\n')+'\n'
 return {csv, examples, rowCount:body.length-1, windows:rows.length, missing, max, start, end}
}

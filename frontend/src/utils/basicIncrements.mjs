const method='same-window-horizon-increments-v1'
const spans=[1,2,4,8,16,32]
export const incrementModes={raw:'原始变化',detrended:'去掉窗内线性趋势'}
const fields=['signed_p10','signed_p50','signed_p90','absolute_p50','absolute_p90']
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
function exactSide(row,n){
 if(!row||row.pairs!==n||!fields.every(k=>Number.isFinite(row[k]))||
     row.signed_p10>row.signed_p50||row.signed_p50>row.signed_p90||
     row.absolute_p50<0||row.absolute_p50>row.absolute_p90)return null
 return {pairs:n,...Object.fromEntries(fields.map(k=>[k,row[k]]))}
}
export function exactIncrements(e,{columns,channel,window,stride,holdout,synthetic}={}){
 if(!e||!digest(e.source_sha256)||e.method!==method||!count(window)||window<8||window>256||e.window!==window||
   !count(stride)||stride<1||e.stride!==stride||!count(holdout)||holdout<1||
   !count(synthetic)||synthetic<8||synthetic>512||!Array.isArray(columns)||![1,2].includes(columns.length)||
   !count(channel)||channel>=columns.length||!Array.isArray(e.variables)||e.variables.length!==columns.length||
   !e.variables.every((r,i)=>typeof columns[i]==='string'&&r?.variable===columns[i]))return null
 const spec=spans.filter(k=>2*k<=window), v=e.variables[channel]
 if(!Array.isArray(v.horizons)||v.horizons.length!==spec.length)return null
 const horizons=spec.map((steps,i)=>{
   const r=v.horizons[i], visits=window-steps, distinct=visits+(holdout-1)*Math.min(stride,visits)
   if(!r||r.steps!==steps||r.holdout_distinct_pairs!==distinct)return null
   const a=exactSide(r.holdout?.raw,holdout*visits), b=exactSide(r.synthetic?.raw,synthetic*visits)
   const c=exactSide(r.holdout?.detrended,holdout*visits), d=exactSide(r.synthetic?.detrended,synthetic*visits)
   return a&&b&&c&&d?{steps,holdout_distinct_pairs:distinct,holdout:{raw:a,detrended:c},synthetic:{raw:b,detrended:d}}:null
 })
 if(horizons.some(r=>r===null))return null
 return {method,source_sha256:e.source_sha256,variable:v.variable,window,stride,horizons}
}
export function incrementFile(exact,steps,mode,job){
 if(!exact||!Object.hasOwn(incrementModes,mode)||typeof job!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(job))return null
 const h=exact.horizons.find(r=>r.steps===steps)
 if(!h)return null
 const {horizons,...scope}=exact
 return {kind:'shuprophet-horizon-difference-evidence',version:1,experiment:job,...scope,selected:{
   mode,steps,holdout_distinct_pairs:h.holdout_distinct_pairs,holdout:h.holdout[mode],synthetic:h.synthetic[mode]},
   notes:'Within-window position differences, not elapsed time. Adjusted mode subtracts the least squares window slope multiplied by the step horizon. Visits from overlapping windows may share source pairs.'}
}

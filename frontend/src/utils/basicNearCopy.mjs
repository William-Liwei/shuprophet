const method='same-step-near-training-rms-v1', thresholds=[.01,.05], limit=64, ceiling=8
const count=x=>Number.isSafeInteger(x)&&x>=0
const isDigest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
function cleanSide(row,n) {
 if(!row||row.available!==n||row.probed!==Math.min(n,limit)||!count(row.round_exact)||row.round_exact>row.probed||
    !count(row.capped)||row.capped>row.probed||!Number.isFinite(row.median_rms)||row.median_rms<0||row.median_rms>ceiling||
    row.median_censored!==(row.capped>Math.floor((row.probed-1)/2)))return null
 for(const key of ['within','within_not_exact']){
    const side=row[key]
    if(!Array.isArray(side)||side.length!==thresholds.length||!side.every(count)||side[0]>side[1])return null
 }
 if(row.within.some((v,i)=>v>row.probed-row.capped||row.within_not_exact[i]>v||
    row.within_not_exact[i]>row.probed-row.round_exact||v-row.within_not_exact[i]>row.round_exact))return null
 return {available:row.available,probed:row.probed,round_exact:row.round_exact,capped:row.capped,median_rms:row.median_rms,
   median_censored:row.median_censored,within:[...row.within],within_not_exact:[...row.within_not_exact]}
}
export function exactNearCopy(e,{columns,window,stride,train,holdout,synthetic}={}) {
 if(!e||e.method!==method||!isDigest(e.source_sha256)||!count(window)||window<8||window>256||e.window!==window||
    !count(stride)||stride<1||e.stride!==stride||!count(train)||train<3||e.train_windows!==train||
    !count(holdout)||holdout<1||!count(synthetic)||synthetic<8||!Array.isArray(columns)||![1,2].includes(columns.length)||
    !Array.isArray(e.columns)||e.columns.length!==columns.length||!e.columns.every((v,i)=>typeof v==='string'&&v===columns[i])||
    !Array.isArray(e.scaled_columns)||!Array.isArray(e.unscaled_columns)||e.ceiling!==ceiling||e.probe_limit!==limit||
    !Array.isArray(e.thresholds)||e.thresholds.length!==thresholds.length||!e.thresholds.every((v,i)=>v===thresholds[i]))return null
 const calibration_rows=window+(train-1)*Math.min(stride,window)
 if(e.calibration_rows!==calibration_rows)return null
 const labels=[...e.scaled_columns,...e.unscaled_columns]
 if(labels.length!==columns.length||new Set(labels).size!==labels.length||!labels.every(x=>columns.includes(x)))return null
 const status=e.scaled_columns.length?'measured':'no-training-scale'
 if(e.status!==status)return null
 const output={status,method,source_sha256:e.source_sha256,window,stride,train_windows:train,calibration_rows,columns:[...columns],
    scaled_columns:[...e.scaled_columns],unscaled_columns:[...e.unscaled_columns],thresholds:[...thresholds],ceiling,probe_limit:limit}
 if(status!=='measured')return output
 const a=cleanSide(e.holdout,holdout),b=cleanSide(e.synthetic,synthetic)
 return a&&b?{...output,holdout:a,synthetic:b}:null
}
export function nearCopyFile(exact,job){
 if(exact?.status!=='measured'||typeof job!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(job))return null
 return {kind:'shuprophet-near-training-evidence',version:1,experiment:job,...exact,
   notes:'All analyzed training references; probes are evenly spaced in each selected window list. Distances at or above 8 are capped. Diagnostic only, not privacy or membership-inference evidence.'}
}

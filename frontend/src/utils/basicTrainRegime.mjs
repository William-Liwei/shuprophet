const method='actual-training-midpoint-v1', floor=8
const sides=['early','late']
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const allowed=['ascending','unverified','absent','generated']
const jobId=x=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x)
const measurements=['early_p10','early_p90','early_median','early_iqr','late_median','late_iqr']
export function trainHalves(rows,window,stride,n){
 const middle=Math.floor(rows/2), overlap=Math.max(0,window-stride)
 const blocks=[{start:1,end:middle,first:null,last:null,distinct_rows:0},
  {start:middle+1,end:rows,first:null,last:null,distinct_rows:0}]
 for(let i=0;i<n;i++){
   const a=i*stride+1+(i?overlap:0), b=i*stride+window
   for(const block of blocks){
      const from=Math.max(a,block.start),to=Math.min(b,block.end)
      if(from<=to){block.first??=from;block.last=to;block.distinct_rows+=to-from+1}
   }
 }
 return blocks
}
export function exactTrainRegime(e,{columns,window,stride,train,split}={}){
 const rows=split?.train_rows
 if(!e||e.method!==method||!digest(e.source_sha256)||!allowed.includes(split?.order)||split.order!==e.order||
   !count(rows)||rows<8||rows>20000||e.train_rows!==rows||
   !count(window)||window<8||window>256||e.window!==window||!count(stride)||stride<1||stride>256||e.stride!==stride||
   !count(train)||train<3||train>180||train!==Math.min(180,Math.max(0,Math.floor((rows-window)/stride)+1))||
   train!==e.train_windows||e.minimum!==floor||!Array.isArray(columns)||![1,2].includes(columns.length)||
   !Array.isArray(e.columns)||e.columns.length!==columns.length||!e.columns.every((v,i)=>typeof v==='string'&&v===columns[i]))return null
 const [early,late]=trainHalves(rows,window,stride,train)
 if(![early,late].every((block,i)=>Object.keys(block).every(k=>Object.is(block[k],e[sides[i]]?.[k]))))return null
 const status=Math.min(early.distinct_rows,late.distinct_rows)>=floor?'measured':'insufficient'
 if(status!==e.status)return null
 const clean={status,method,order:e.order,window,stride,train_rows:rows,train_windows:train,minimum:floor,source_sha256:e.source_sha256,early,late}
 if(status!=='measured')return clean
 if(!Array.isArray(e.variables)||e.variables.length!==columns.length)return null
 const variables=e.variables.map((v,i)=>{
   if(!v||v.variable!==columns[i]||!measurements.every(k=>Number.isFinite(v[k]))||
    v.early_p10>v.early_median||v.early_median>v.early_p90||v.early_iqr<0||v.late_iqr<0||
    !count(v.late_below)||!count(v.late_above)||v.late_below+v.late_above>late.distinct_rows)return null
   const shift=v.early_iqr?(v.late_median-v.early_median)/v.early_iqr:null
   if(!Object.is(Number.isFinite(shift)?shift:null,v.median_shift_iqr)&&!(shift===0&&v.median_shift_iqr===0))return null
   return {variable:v.variable,...Object.fromEntries(measurements.map(k=>[k,v[k]])),
     late_below:v.late_below,late_above:v.late_above,median_shift_iqr:v.median_shift_iqr}
 })
 return variables.some(v=>v===null)?null:{...clean,variables}
}
export function regimeFile(e,index,id,source){
 if(!e||!jobId(id)||!jobId(source))return null
 const {variables,...scope}=e
 const selected=variables?.[index]
 return {kind:'shuprophet-training-regime-evidence',version:1,experiment:id,discovery:source,...scope,
  ...(selected?{selected}:{}),notes:'Original training midpoint, deduplicated selected rows only; neither holdout nor generated observations influence this check. Baseline differences are descriptive.'}
}

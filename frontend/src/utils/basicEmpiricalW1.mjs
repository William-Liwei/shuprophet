const method='empirical-w1-cdf-linear-merge-v1'
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const metric=x=>Number.isFinite(x)&&x>=0
const matches=(x,y)=>x===null?y===null:metric(y)&&Math.abs(x-y)<=1e-12*Math.max(Math.abs(x),Math.abs(y),Number.MIN_VALUE)
export function exactEmpiricalW1(e,{columns,channel,window,stride,holdout,synthetic}={}){
 if(!e||e.method!==method||!digest(e.source_sha256)||
   !count(window)||window<8||window>256||!count(stride)||stride<1||stride>256||
   !count(holdout)||holdout<1||holdout>180||!count(synthetic)||synthetic<8||synthetic>512||
   !Array.isArray(columns)||![1,2].includes(columns.length)||!count(channel)||channel>=columns.length||
   !Array.isArray(e.variables)||e.variables.length!==columns.length)return null
 const hv=window*holdout,sv=window*synthetic,distinct=window+(holdout-1)*Math.min(stride,window)
 if(e.holdout_visits!==hv||e.synthetic_visits!==sv||e.distinct_holdout_rows!==distinct)return null
 const variables=e.variables.map((r,i)=>{
  if(!r||typeof columns[i]!=='string'||r.variable!==columns[i]||!metric(r.native)||typeof r.native_below_float!=='boolean'||r.native_below_float&&r.native!==0||!metric(r.holdout_sd)||
     !['holdout_below','holdout_above','synthetic_below','synthetic_above'].every(k=>count(r[k]))||
     r.holdout_below+r.holdout_above>hv||r.synthetic_below+r.synthetic_above>sv||
     r.native===0&&!r.native_below_float&&(r.holdout_below||r.holdout_above||r.synthetic_below||r.synthetic_above))return null
  const value=r.holdout_sd?r.native/r.holdout_sd:null
  const normalized=metric(value)&&!r.native_below_float?value:null
  const status=r.native_below_float?'native-below-float':r.holdout_sd?(normalized===null?'unrepresentable-scale':'computed'):'constant-holdout'
  if(r.normalization!==status||!matches(normalized,r.normalized))return null
  return {variable:r.variable,native:r.native,native_below_float:r.native_below_float,holdout_sd:r.holdout_sd,normalized:r.normalized,normalization:status,
    holdout_below:r.holdout_below,holdout_above:r.holdout_above,synthetic_below:r.synthetic_below,synthetic_above:r.synthetic_above}
 })
 if(variables.some(x=>!x))return null
 const contributors=variables.filter(v=>v.normalized!==null), n=contributors.length
 const expected=n?contributors.reduce((sum,v)=>sum+v.normalized/n,0):null
 if(e.normalized_contributors!==n||!matches(expected,e.normalized_mean))return null
 return {method,source_sha256:e.source_sha256,holdout_visits:hv,synthetic_visits:sv,distinct_holdout_rows:distinct,
    normalized_contributors:n,normalized_mean:e.normalized_mean,
    contributor_names:contributors.map(v=>v.variable),variable_count:columns.length,selected:variables[channel]}
}
export function empiricalFile(e,id){
 if(!e||typeof id!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(id))return null
 return {kind:'shuprophet-exact-marginal-distance',version:1,experiment:id,...e,
   notes:'Exact empirical CDF integral over retained point visits, with no original values or extrema. This does not change the legacy 128-quantile metric and is not a quality certification.'}
}

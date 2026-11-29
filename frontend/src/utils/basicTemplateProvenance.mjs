const method='basic-with-replacement-template-provenance-v1'
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const scope=(row,n,w)=>{
 if(!row||row.windows!==n||row.point_visits!==n*w||!count(row.distinct_rows)||
  row.distinct_rows>(n*w)||row.distinct_rows<(n?w:0))return null
 return {windows:n,point_visits:n*w,distinct_rows:row.distinct_rows}
}
const geometry=(e,w,s)=>e?.method===method&&digest(e.source_sha256)&&count(w)&&w>=8&&w<=256&&e.window===w&&
 count(s)&&s>=1&&s<=256&&e.stride===s
export function expectedTemplates(n,draws){
 if(!count(n)||n<1||!count(draws)||draws<1||draws>512)return null
 return n===1?1:-n*Math.expm1(draws*Math.log1p(-1/n))
}
export function templateSupply(e,source,target){
 const {window:w,stride:s}=source?.config||{}, n=source?.result?.train_windows
 if(!geometry(e,w,s)||!count(n)||n<3||n>180||!Array.isArray(e.modes)||e.modes.length!==3||
    !Array.isArray(source?.result?.clusters))return null
 const global=scope(e.global_pool,n,w)
 if(!global||global.distinct_rows!==w+(n-1)*Math.min(w,s))return null
 const ks=[0,1,2].map(i=>source.result.clusters.find(g=>g?.id===i)?.count)
 if(!ks.every(count)||ks.reduce((a,b)=>a+b,0)!==n)return null
 const modes=e.modes.map((row,i)=>scope(row,ks[i],w))
 if(modes.some(x=>!x||x.distinct_rows>global.distinct_rows))return null
 const selected=target==='all'?global:typeof target==='string'&&/^[012]$/.test(target)?modes[+target]:null
 return selected?.windows?{global,selected}:null
}
export function exactTemplateDraws(e,{window:w,stride:s,target,requested,trainCounts}={}){
 if(!geometry(e,w,s)||!(target===null||[0,1,2].includes(target))||target!==e.target||
    !count(requested)||requested<8||requested>512||requested!==e.selected_draws||
    !Array.isArray(trainCounts)||trainCounts.length!==3||!trainCounts.every(count))return null
 const n=target===null?trainCounts.reduce((a,b)=>a+b,0):trainCounts[target]
 if(n<1||n>180)return null
 const candidate=scope(e.candidate,n,w)
 if(!candidate||target===null&&candidate.distinct_rows!==w+(n-1)*Math.min(w,s))return null
 const d=e.distinct_templates, r=e.reuse_draws, m=e.max_template_draws, rows=e.drawn_distinct_rows
 if(!count(d)||d<1||d>Math.min(n,requested)||r!==requested-d||!count(m)||m<Math.ceil(requested/d)||m>r+1||
  !count(rows)||rows<w||rows>Math.min(candidate.distinct_rows,d*w)||e.drawn_point_visits!==requested*w||
  !Array.isArray(e.mode_draws)||e.mode_draws.length!==3||!e.mode_draws.every(count)||
  e.mode_draws.reduce((a,b)=>a+b,0)!==requested||
  e.mode_draws.some((k,i)=>k>0&&(!trainCounts[i]||target!==null&&i!==target)))return null
 return {method,window:w,stride:s,target,selected_draws:requested,source_sha256:e.source_sha256,candidate,
  distinct_templates:d,reuse_draws:r,max_template_draws:m,drawn_distinct_rows:rows,drawn_point_visits:requested*w,mode_draws:[...e.mode_draws]}
}
export function templateFile(report,id,source){
 const safe=x=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x)
 if(!report||!safe(id)||!safe(source))return null
 return {kind:'shuprophet-template-draw-evidence',version:1,experiment:id,discovery:source,...report,
  notes:'Actual resampling before perturbation. Reused template count and distinct source data rows are not independent new evidence. No individual template identity included.'}
}

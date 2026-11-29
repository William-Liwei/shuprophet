const method='training-tail-excursions-v1'
export const tailRules={
  high90:'高于训练 P90',high95:'高于训练 P95',low10:'低于训练 P10',low05:'低于训练 P05',
}
export const runLabels=['1 步','2–3 步','4–7 步','8 步及以上']
const count=x=>Number.isSafeInteger(x)&&x>=0
const finite=Number.isFinite
const isDigest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const countKeys=['windows','point_visits','tail_visits','hit_windows','segments','starts_observed','boundary_segments','complete']
function readSide(row,n,width){
  const copy={}
  if(!row||!countKeys.every(key=>count(row[key])))return null
  for(const k of countKeys)copy[k]=row[k]
  const {windows,point_visits,tail_visits,hit_windows,segments,starts_observed,boundary_segments,complete}=copy
  if(windows!==n||point_visits!==n*width||tail_visits>point_visits||hit_windows>windows||hit_windows>segments||
    segments>tail_visits||tail_visits>hit_windows*width||(hit_windows===0)!==(segments===0)||
    complete+boundary_segments!==segments||starts_observed<complete||starts_observed>segments||
    !Array.isArray(row.bins)||row.bins.length!==4||!row.bins.every(count)||
    row.bins.reduce((a,b)=>a+b,0)!==complete)return null
  const longest=row.longest_complete,median=row.median_complete
  const lastBin=row.bins.reduce((last,n,i)=>n>0?i:last,-1)
  if(complete ? !count(longest)||longest<1||longest>width-2 || lastBin!== (longest===1?0:longest<=3?1:longest<=7?2:3) : longest!==null)return null
  if(complete>=4 ? !finite(median)||median<1||median>longest : median!==null)return null
  return {...copy,bins:[...row.bins],median_complete:median,longest_complete:longest}
}
export function exactTailRuns(evidence,{columns,channel,window,stride,train,holdout,synthetic}={}) {
  if(!evidence||evidence.method!==method||!isDigest(evidence.source_sha256)||
    !Array.isArray(columns)||!count(channel)||channel>=columns.length||![1,2].includes(columns.length)||
    !count(window)||window<8||window>256||window!==evidence.window||!count(stride)||stride<1||stride!==evidence.stride||
    !count(train)||train<3||!count(holdout)||holdout<1||!count(synthetic)||synthetic<8||synthetic>512||
    !Array.isArray(evidence.variables)||evidence.variables.length!==columns.length||
    !evidence.variables.every((v,i)=>typeof columns[i]==='string'&&v?.variable===columns[i]))return null
  const unique=n=>window+(n-1)*Math.min(stride,window)
  if(evidence.calibration_rows!==unique(train)||evidence.holdout_distinct_rows!==unique(holdout))return null
  const variable=evidence.variables[channel]
  if(typeof variable.flat_training!=='boolean'||!Array.isArray(variable.rules)||variable.rules.length!==4)return null
  const rules=Object.keys(tailRules).map((id,i)=>{
    const rule=variable.rules[i]
    if(rule?.id!==id||!finite(rule.threshold))return null
    const a=readSide(rule.holdout,holdout,window),b=readSide(rule.synthetic,synthetic,window)
    return a&&b?{id,threshold:rule.threshold,holdout:a,synthetic:b}:null
  })
  if(rules.some(row=>!row))return null
  const [h90,h95,l10,l05]=rules.map(r=>r.threshold)
  if(l05>l10||l10>h90||h90>h95||variable.flat_training&&l05!==h95)return null
  return {method,variable:variable.variable,flat_training:variable.flat_training,rules,
    source_sha256:evidence.source_sha256,window,stride,calibration_rows:unique(train),holdout_distinct_rows:unique(holdout)}
}
export function tailRunFile(exact,rule,job){
  const selected=exact?.rules.find(r=>r.id===rule)
  if(!selected||typeof job!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(job))return null
  const {rules,...safe}=exact
  return {kind:'shuprophet-tail-excursion-evidence',version:1,experiment:job,...safe,selected,
    boundaries:'Strict sample inequality. No joining, no real elapsed time inferred. Complete runs require both bounds in the same window; overlapping source rows are not independent.'}
}

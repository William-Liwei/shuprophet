const method='within-window-baseline-phase-v1'
const keys=['early','middle','late']
export const phaseLabels={early:'前段',middle:'中段',late:'后段'}
const whole=x=>Number.isSafeInteger(x)&&x>=0
const finite=x=>Number.isFinite(x)
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
function sideValid(side,width,total) {
  return side && whole(total) && side.windows===total && side.point_visits===total*width &&
    ['negative','flat','positive'].every(k=>whole(side[k])) &&
    side.negative+side.flat+side.positive===total &&
    (total ? finite(side.median) : side.median===null) &&
    (total>=4 ? finite(side.q1)&&finite(side.q3)&&side.q1<=side.median&&side.median<=side.q3 :
      side.q1===null&&side.q3===null)
}
const sideKeys=['windows','point_visits','negative','flat','positive','median','q1','q3']
const copySide=side=>Object.fromEntries(sideKeys.map(k=>[k,side[k]]))
export function exactWindowPhases(evidence,{columns,channel,window,stride,holdout,synthetic}={}) {
  if (!evidence || evidence.method!==method || !Array.isArray(columns) || ![1,2].includes(columns.length) ||
    !whole(channel) || channel>=columns.length || evidence.columns?.length!==columns.length ||
    !Array.isArray(evidence.columns)||!evidence.columns.every((v,i)=>typeof v==='string'&&v===columns[i]) ||
    !whole(window)||window<8||window>256||evidence.window!==window||
    !whole(stride)||stride<1||evidence.stride!==stride||!digest(evidence.source_sha256) ||
    !whole(holdout)||holdout<1||!whole(synthetic)||synthetic<8||synthetic>512 ||
    !Array.isArray(evidence.phases)||evidence.phases.length!==keys.length) return null
  let first=1
  for(let i=0;i<keys.length;i++) {
    const phase=evidence.phases[i], width=Math.floor((window-1)/3)+Number(i<(window-1)%3)
    const last=first+width-1, rows=width+(holdout-1)*Math.min(stride,width)
    if (phase?.id!==keys[i]||phase.first_step!==first||phase.last_step!==last||phase.holdout_distinct_rows!==rows||
      !Array.isArray(phase.variables)||phase.variables.length!==columns.length||
      !phase.variables.every(v=>sideValid(v?.holdout,width,holdout)&&sideValid(v?.synthetic,width,synthetic))) return null
    first=last+1
  }
  return {...evidence,variable:columns[channel],phases:evidence.phases.map(p=>{
    const {id,first_step,last_step,holdout_distinct_rows}=p
    const v=p.variables[channel]
    return {id,first_step,last_step,holdout_distinct_rows,holdout:copySide(v.holdout),synthetic:copySide(v.synthetic)}
  })}
}
export function windowPhaseFile(exact,id,jobId) {
  const p=exact?.phases.find(x=>x.id===id)
  if(!p||typeof jobId!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(jobId)) return null
  return {kind:'shuprophet-window-phase-evidence',version:1,method:exact.method,
    experiment:jobId,variable:exact.variable,source_sha256:exact.source_sha256,
    window:exact.window,stride:exact.stride,phase:p,
    note:'Each window uses its own first observation as baseline. Window positions are not a continuous time series. Holdout windows can share rows; aggregate statistics do not establish safety.'}
}

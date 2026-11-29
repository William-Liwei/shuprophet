import {exactJoint} from './basicJointStates.mjs'
const method='training-joint-tertile-one-step-transition-v1', floor=8, sides=['train','holdout','synthetic']
const count=x=>Number.isSafeInteger(x)&&x>=0
const sum=x=>x.reduce((a,b)=>a+b,0)
const equal=(a,b)=>a===null||b===null?a===b:Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-12
function measure(a,b){
 const origins=a.map((u,i)=>{
  const v=b[i], holdout=sum(u), synthetic=sum(v)
  const tv=Math.min(holdout,synthetic)>=floor?sum(u.map((x,j)=>Math.abs(x/holdout-v[j]/synthetic)))/2:null
  return {holdout,synthetic,tv}
 })
 const good=origins.filter(o=>o.tv!==null), covered=sum(good.map(o=>o.holdout))
 return {origins,comparable_holdout_visits:covered,weighted_tv:covered?sum(good.map(o=>o.holdout*o.tv))/covered:null}
}
export function exactDynamics(e,occupancy,options={}){
 const joint=exactJoint(occupancy,options)
 if(!e||!joint||e.method!==method||e.source_sha256!==joint.source_sha256||e.status!==joint.status)return null
 const info={method,status:joint.status,source_sha256:joint.source_sha256,columns:joint.columns,window:joint.window,stride:joint.stride}
 if(joint.status!=='measured')return info
 const n=(joint.cuts[0].length+1)*(joint.cuts[1].length+1), len=joint.window-1
 const distinct=windows=>len+(windows-1)*Math.min(len,joint.stride)
 const totals={train:distinct(options.train),holdout:options.holdout*len,synthetic:options.synthetic*len}
 if(e.min_origin!==floor||e.distinct_holdout_pairs!==distinct(options.holdout))return null
 const matrices={}
 for(const key of sides){
  const m=e.matrices?.[key]
  if(e.totals?.[key]!==totals[key]||!Array.isArray(m)||m.length!==n||
   !m.every(row=>Array.isArray(row)&&row.length===n&&row.every(count))||sum(m.map(sum))!==totals[key])return null
  // Within-window outgoing occurrences cannot exceed all row occurrences.
  // Training uses de-duplicated pairs, therefore this bound also holds there.
  const counts=joint.matrices[key].flat()
  if(m.some((row,i)=>sum(row)>counts[i])||m[0].some((_,i)=>sum(m.map(row=>row[i]))>counts[i]))return null
  matrices[key]=m.map(row=>[...row])
 }
 const comparison=measure(matrices.holdout,matrices.synthetic), incoming=e.comparison
 if(!incoming||incoming.comparable_holdout_visits!==comparison.comparable_holdout_visits||
  !equal(incoming.weighted_tv,comparison.weighted_tv)||!Array.isArray(incoming.origins)||incoming.origins.length!==n||
  !incoming.origins.every((x,i)=>x&&x.holdout===comparison.origins[i].holdout&&x.synthetic===comparison.origins[i].synthetic&&equal(x.tv,comparison.origins[i].tv)))return null
 return {...info,cuts:joint.cuts,distinct_holdout_pairs:distinct(options.holdout),totals,matrices,min_origin:floor,comparison}
}
export function transitionOrigin(e,i){
 if(e?.status!=='measured'||!count(i)||i>=e.comparison.origins.length)return null
 const measures={}
 for(const k of sides){
  const next=[...e.matrices[k][i]],starts=sum(next)
  measures[k]={starts,stay:next[i],move:starts-next[i],destinations:next}
 }
 return {origin:i,conditional_tv:e.comparison.origins[i].tv,measures}
}
export function transitionFile(e,origin,job) {
 const selected=transitionOrigin(e,origin)
 if(!selected||typeof job!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(job))return null
 const {matrices,...scope}=e
 return {kind:'shuprophet-conditional-state-evidence',version:1,experiment:job,...scope,selected,
  notes:'Row-major state ordering; conditional divergence applies only when both groups observe at least eight starts, not an independence or reliability guarantee. No crossing window boundaries.'}
}

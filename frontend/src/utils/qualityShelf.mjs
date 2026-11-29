import {annotationIdentity,identityEqual} from './experimentAnnotations.mjs'
import {columnsOf} from '../components/studio/experimentEvidence.mjs'
export const QUALITY_SHELF='studio-quality-shelf-v1', MAX_QUALITY_PINS=8
const basics=['quality-navigation','quality-coordinates','quality-coverage','quality-forecast','quality-copying','quality-sample-support']
const basicMore={
 'quality-window-phases':'window_phases','quality-tail-runs':'tail_runs','quality-near-copy':'near_copy',
 'quality-increments':'window_increments','quality-joint-states':'joint_states','quality-joint-dynamics':'joint_dynamics',
 'quality-train-regime':'training_regime','quality-template-draws':'template_draws',
}
const boundedChannel=channel=>Number.isSafeInteger(channel)&&channel>=0&&channel<=15
const basicMethod='basic-resample-noise-v1'
export const availableQualitySections=job=>job?.result?.method===basicMethod
 ? [...basics,...Object.entries(basicMore).filter(([,key])=>Boolean(job.result[key])).map(([id])=>id)]
 : []
export function verifiedQualityPin(job,channel,section) {
 const identity=annotationIdentity(job), result=job?.result
 if (!identity || identity.kind!=='generate' || !result?.evaluation || typeof result.evaluation!=='object' || Array.isArray(result.evaluation)
   || !boundedChannel(channel) || !columnsOf(result).some(item=>item.index===channel)
   || !availableQualitySections(job).includes(section))return null
 return {identity,channel,section}
}
export const qualityPinKey=pin=>[pin.identity.id,pin.identity.created,pin.identity.dataset,pin.identity.discovery,pin.channel,pin.section].join(':')
export const qualityPinEqual=(a,b)=>a?.channel===b?.channel&&a?.section===b?.section&&identityEqual(a?.identity,b?.identity)
export function readQualityShelf(raw,process) {
 if(typeof raw!=='string'||raw.length>10000||!process)return []
 let decoded
 try{decoded=JSON.parse(raw)}catch{return []}
 if(decoded?.process!==process||!Array.isArray(decoded.items))return []
 const valid=[]
 for(const item of decoded.items.slice(0,MAX_QUALITY_PINS)){
  const prev=item?.identity
  const identity=annotationIdentity({id:prev?.id,created:prev?.created,kind:'generate',status:'completed',config:{dataset_id:prev?.dataset,discovery_id:prev?.discovery}})
  if (!identityEqual(identity,prev)||!boundedChannel(item.channel)||!(basics.includes(item.section)||Object.hasOwn(basicMore,item.section)))continue
  const candidate={identity,channel:item.channel,section:item.section}
  if (!valid.some(pin=>qualityPinEqual(pin,candidate)))valid.push(candidate)
 }
 return valid
}
export function qualityPinLocation(pin) {
 return {path:'/evaluate',query:{job:pin.identity.id,channel:String(pin.channel)},hash:'#'+pin.section}
}

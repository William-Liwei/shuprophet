import { digestBytes } from './contiguousCsvSlice.mjs'
export const HANDOFF_LIMIT=8
export const HANDOFF_BYTES=16*1024
const token=/^demo-[a-f0-9]{12}$/
const dataset=/^(?:energy|equipment|csv-[a-f0-9]{12})$/
const sha=/^[a-f0-9]{64}$/
const pattern=(r,v)=>typeof v==='string'&&r.test(v)
const keys=(value,wanted)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===wanted.length&&wanted.every(k=>Object.hasOwn(value,k))
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value)&&Number.isFinite(Date.parse(value))
const digest=payload=>digestBytes(new TextEncoder().encode(JSON.stringify(payload)))
function params(kind,v){
  if(kind==='discover')return keys(v,['window','stride','variables'])&&integer(v.window,8,256)&&integer(v.stride,1,256)&&integer(v.variables,1,2)
    ?{window:v.window,stride:v.stride,variables:v.variables}:null
  if(kind==='generate')return keys(v,['count','seed','target','strength'])&&integer(v.count,8,512)&&integer(v.seed,0,2147483647)&&(v.target===null||integer(v.target,0,2))
    &&typeof v.strength==='number'&&Number.isFinite(v.strength)&&v.strength>=.01&&v.strength<=.3
    ?{count:v.count,seed:v.seed,target:v.target,strength:v.strength}:null
  return null
}
function shape(job){
  if(!pattern(token,job?.id)||!date(job.created)||!pattern(dataset,job.config?.dataset_id)||job.status!=='completed')return null
  const {id,kind,created}=job, config=job.config
  const scoped={id,kind,created,dataset_id:config.dataset_id}
  if(kind==='discover'){
    if(!Array.isArray(config.columns)||!config.columns.every(x=>typeof x==='string'&&x.trim()&&[...x].length<=80))return null
    const parameters=params(kind,{window:config.window,stride:config.stride,variables:config.columns.length})
    return parameters ? {...scoped,source_id:null,parameters,columns:config.columns} : null
  }
  if(kind==='generate'&&pattern(token,config.discovery_id)){
    const parameters=params(kind,{count:config.count,seed:config.seed,target:config.target,strength:config.strength})
    return parameters ? {...scoped,source_id:config.discovery_id,parameters,columns:null}:null
  }
  return null
}
export const eligibleHandoff = job => Boolean(shape(job))
export async function handoffRecord(job){
  const k=shape(job)
  if(!k)return null
  const {columns,...summary}=k
  return {...summary,recipe_sha256:await digest(['shuprophet-handoff-v1',summary,columns])}
}
const identityKeys=['id','kind','created','dataset_id','source_id','parameters','recipe_sha256']
export function handoffPacket(entries){
  return {kind:'shuprophet-local-workspace-handoff',version:1,entries}
}
export function parseHandoffPacket(raw){
  if(typeof raw!=='string'||raw.length>HANDOFF_BYTES)return {error:'交接包太大。'}
  let data
  try{data=JSON.parse(raw)}catch{return {error:'交接包必须是有效 JSON。'}}
  if(!keys(data,['kind','version','entries'])||data.kind!=='shuprophet-local-workspace-handoff'||data.version!==1
    ||!Array.isArray(data.entries)||data.entries.length<1||data.entries.length>HANDOFF_LIMIT)return {error:'不是可核对的鼠先知交接包。'}
  const checked=[],seen=new Set()
  for(const e of data.entries){
    if(!keys(e,identityKeys)||!pattern(token,e.id)||seen.has(e.id)||!date(e.created)||!pattern(dataset,e.dataset_id)||!pattern(sha,e.recipe_sha256))
      return {error:'交接包有重复或无效的实验身份。'}
    const p=params(e.kind,e.parameters)
    if(!p||(e.kind==='generate'?!pattern(token,e.source_id):e.source_id!==null))return {error:'交接包包含不支持的实验参数。'}
    const {id,kind,created,dataset_id,source_id,recipe_sha256}=e
    checked.push({id,kind,created,dataset_id,source_id,parameters:p,recipe_sha256});seen.add(id)
  }
  const byId=new Map(checked.map(x=>[x.id,x]))
  if(checked.some(e=>e.source_id&&(e.id===e.source_id||byId.has(e.source_id)&&(byId.get(e.source_id).kind!=='discover'||byId.get(e.source_id).dataset_id!==e.dataset_id))))
    return {error:'包内的来源链接与结构实验身份不匹配。'}
  return {packet:handoffPacket(checked)}
}
export async function matchHandoffRecord(entry,job) {
  if(!job)return 'missing'
  const current=await handoffRecord(job)
  return current&&JSON.stringify(current)===JSON.stringify(entry)?'exact':'changed'
}

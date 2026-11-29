import { receiptCapability } from './generationReceipt.mjs'
export const ANNOTATIONS_KEY = 'studio-experiment-review-notes-v1'
const portableKind = 'shuprophet-experiment-annotations'
const controls = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u
const exactId = value => typeof value === 'string' && /^demo-[a-f0-9]{12}$/.test(value)
const keysAre = (o,keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length
  && keys.every(key => Object.hasOwn(o,key))
export const annotationProcess = receiptCapability
const dataId = value => typeof value==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
const date = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}:\d{2}|Z)$/.test(value) && Number.isFinite(Date.parse(value))
export const tagKey = tag => tag.normalize('NFKC').toLowerCase()
function validIdentity(value) {
  if (!keysAre(value,['id','kind','created','dataset','discovery']) || !exactId(value.id) || !date(value.created) || !dataId(value.dataset)) return null
  if (value.kind==='generate' ? !exactId(value.discovery) : value.kind!=='discover' || value.discovery!==null) return null
  const {id,kind,created,dataset,discovery}=value
  return {id,kind,created,dataset,discovery}
}
export function annotationIdentity(job) {
  if (job?.status !== 'completed') return null
  return validIdentity({id:job.id,kind:job.kind,created:job.created,dataset:job.config?.dataset_id,
    discovery:job.kind==='generate' ? job.config?.discovery_id : null})
}
export const identityEqual = (a,b) => Boolean(a && b && a.id===b.id && a.kind===b.kind && a.created===b.created && a.dataset===b.dataset && a.discovery===b.discovery)
function annotationOf(value) {
  if (!keysAre(value,['tags','note']) || !Array.isArray(value.tags) || value.tags.length>6
      || !value.tags.every(t=>typeof t==='string' && t.trim() === t && t.length>0 && t.length<=22 && !controls.test(t) && !/[,，\n]/u.test(t))
      || new Set(value.tags.map(tagKey)).size!==value.tags.length
      || typeof value.note!=='string' || value.note.length>500 || controls.test(value.note)) return null
  return {tags:[...value.tags],note:value.note}
}
export function annotationFromInputs(text,note) {
  const tags=[...new Map(String(text).split(/[,，\n]/u).map(t=>t.trim()).filter(Boolean).map(t=>[tagKey(t),t])).values()]
  return annotationOf({tags,note:String(note).replace(/\r\n?/gu,'\n').trim()})
}
export function annotationMap(raw, process) {
  try{
    const data=JSON.parse(raw)
    if (!process || data?.process!==process || !Array.isArray(data.items)) return []
    return data.items.slice(0,60).flatMap(entry=>{
      const identity=validIdentity(entry?.identity), value=annotationOf(entry?.value)
      return identity && value ? [{identity,value}] : []
    })
  }catch{return []}
}
export function matchingAnnotation(items,job) {
  const key=annotationIdentity(job)
  return items.find(entry=>identityEqual(entry.identity,key))?.value ?? null
}
export function replaceAnnotation(items,identity,value) {
  const next=items.filter(entry=>!identityEqual(entry.identity,identity))
  if (value.tags.length || value.note) next.unshift({identity,value})
  return next.slice(0,60)
}
export function portableAnnotation(identity,value,includeNote=false) {
  const bound=validIdentity(identity), edited=annotationOf(value)
  if (!bound || !edited) return null
  return {kind:portableKind,version:1,identity:bound,tags:edited.tags,...(includeNote?{note:edited.note}:{})}
}
export function previewAnnotation(raw, expected, existing) {
  if (typeof raw!=='string' || raw.length>8000) return {error:'标记文件过大。'}
  let v
  try{v=JSON.parse(raw)}catch{return {error:'没有读取到有效 JSON。'}}
  const includesNote=Object.hasOwn(v || {},'note')
  if (!keysAre(v,includesNote?['kind','version','identity','tags','note']:['kind','version','identity','tags'])
      || v.kind!==portableKind || v.version!==1) return {error:'不是可导入的实验标记文件。'}
  if (!identityEqual(validIdentity(v.identity),expected)) return {error:'此文件不属于当前确切实验和来源。没有改动。'}
  const value=annotationOf({tags:v.tags,note:includesNote?v.note:existing?.note ?? ''})
  return value ? {value,includesNote} : {error:'标签或备注超出支持格式。'}
}

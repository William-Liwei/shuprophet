import { datasetSource } from './datasetAssetIndex.mjs'
import { datasetBookmarkId } from './datasetBookmark.mjs'
import { WORKING_SET_LIMIT, workingIdentity } from './datasetWorkingSet.mjs'

export const WORKING_SET_FILE_LIMIT=4096
const KIND='shuprophet-data-shortlist'
const scopes=new Set(['upload','demo','exact'])
const proof=/^[0-9a-f]{64}$/
const uploadId=/^csv-[0-9a-f]{12}$/
const builtinIds=new Set(['energy','equipment'])
function fields(o,keys){
  return o && typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
}
const asset=d=>{
  const identity=workingIdentity(d)
  return identity ? {...identity,source:datasetSource(d),name:d.name} : null
}
export function workingSetManifest(marks,registry){
  const entries=marks.map(mark=>{
    const found=registry.filter(d=>d?.id===mark.id).map(asset)
    const current=found.length===1&&found[0]?.evidence===mark.evidence ? found[0] : null
    const source=current ? current.source : uploadId.test(mark.id)?'upload':builtinIds.has(mark.id)?'demo':'exact'
    return {id:mark.id,evidence:mark.evidence,source}
  })
  return {kind:KIND,version:1,entries}
}
export function parseWorkingSetManifest(text){
  if(typeof text!=='string'||text.length>WORKING_SET_FILE_LIMIT)return {error:'清单备份超过 4 KiB。'}
  let data
  try{data=JSON.parse(text)}catch{return {error:'备份不是有效的 JSON。'}}
  if(!fields(data,['kind','version','entries'])||data.kind!==KIND||data.version!==1
    ||!Array.isArray(data.entries)||data.entries.length<1||data.entries.length>WORKING_SET_LIMIT)
    return {error:'不是支持的数据对照清单备份，或项目数量不在 1–8 内。'}
  const seen=new Set(), byteEntries=new Set()
  for(const mark of data.entries){
    if(!fields(mark,['id','evidence','source'])||!datasetBookmarkId(mark.id)||typeof mark.evidence!=='string'||!proof.test(mark.evidence)
      ||!scopes.has(mark.source)||seen.has(mark.id)||(mark.source==='upload'&&byteEntries.has(mark.evidence)))
      return {error:'清单中的编号、指纹或来源无效，或含有重复记录。'}
    seen.add(mark.id)
    if(mark.source==='upload')byteEntries.add(mark.evidence)
  }
  return {manifest:data}
}
export function previewWorkingSet(manifest,current,registry){
  const verified=registry.map(asset).filter(Boolean), accepted=new Map(), replaced=new Set()
  const rows=manifest.entries.map(mark=>{
    const sameId=registry.filter(d=>d?.id===mark.id)
    const candidates=verified.filter(d=>d.id===mark.id&&d.evidence===mark.evidence&&(mark.source==='exact'||d.source===mark.source))
    let match,state
    if(sameId.length){ if(sameId.length===1&&candidates.length===1){match=candidates[0];state='exact'}else state='conflict' }
    else if(mark.source==='upload'){
      const byteMatches=verified.filter(d=>d.source==='upload'&&d.evidence===mark.evidence)
      if(byteMatches.length===1&&registry.filter(d=>d?.id===byteMatches[0].id).length===1){match=byteMatches[0];state='same-bytes'}
      else state=byteMatches.length?'conflict':'missing'
    }else state='missing'
    if(match){
      const old=current.find(x=>x.id===match.id)
      if((old&&old.evidence!==match.evidence)||accepted.has(match.id)) return {mark,state:'conflict',match:null}
      accepted.set(match.id,{id:match.id,evidence:match.evidence})
      if(state==='same-bytes'&&current.some(x=>x.id===mark.id&&x.evidence===mark.evidence))replaced.add(mark.id)
    }
    return {mark,state,match:match||null}
  })
  const after=[...accepted.values(),...current.filter(item=>!accepted.has(item.id)&&!replaced.has(item.id))]
  const same=JSON.stringify(after)===JSON.stringify(current)
  return {rows,after,before:current,eligible:accepted.size,over:after.length>WORKING_SET_LIMIT,same,
    stamp:JSON.stringify({before:current,after,checks:rows.map(r=>[r.mark.id,r.state,r.match?.id,r.match?.evidence])})}
}

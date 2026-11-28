import { isJobId } from './studioLineage.mjs'
import { validSource } from '../components/studio/experimentRecipe.mjs'

const intText = (text, min, max) => typeof text === 'string' && /^(0|[1-9][0-9]*)$/.test(text) &&
  Number.isSafeInteger(Number(text)) && Number(text) >= min && Number(text) <= max ? Number(text) : null
const strengthText = text => typeof text === 'string' && /^0\.[0-9]{1,2}$/.test(text) &&
  Number(text) >= .01 && Number(text) <= .30 ? Number(text) : null
const keys = ['source','count','seed','strength','target']

export function parseGenerationDraft(query = {}) {
  // A historic /generate?target=… is an entry hint, not an exact saved draft.
  if (!keys.slice(0,4).some(key => Object.hasOwn(query,key))) return { requested:false }
  const count = intText(query.count,8,512)
  const seed = intText(query.seed,0,2147483647)
  const strength = strengthText(query.strength)
  const target = query.target === 'all' || intText(query.target,0,Number.MAX_SAFE_INTEGER) !== null ? query.target : null
  if (!isJobId(query.source) || count === null || seed === null || strength === null || target === null) {
    return { requested:true,error:'链接缺少来源或合法参数，不会替你用默认配方。' }
  }
  return { requested:true,sourceId:query.source,count,seed,strength,target }
}

export function generationDraftQuery(payload) {
  if (!payload) return null
  const query = { source:payload.discovery_id,count:String(payload.count),seed:String(payload.seed),
    strength:String(payload.strength),target:payload.target===null?'all':String(payload.target) }
  return parseGenerationDraft(query).error ? null : query
}

export function confirmDraftSource(draft, source, datasets) {
  if (!draft?.requested || draft.error) return { error:draft?.error || '这不是一份完整的生成配方。' }
  if (source?.id !== draft.sourceId || source.kind !== 'discover' || !validSource(source,source.config?.dataset_id)) {
    return { error:'找不到链接中的已完成结构实验。不会改用近期实验。' }
  }
  if (!datasets.some(data=>data.id===source.config.dataset_id)) {
    return { error:'这份配方的原始数据不在当前工作区可见范围。' }
  }
  return { source,datasetId:source.config.dataset_id }
}

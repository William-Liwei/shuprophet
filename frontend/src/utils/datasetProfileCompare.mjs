import { datasetEvidence } from './datasetEvidence.mjs'

const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null
const different = (a,b) => a === null || b === null ? null : a !== b
const collection = dataset => {
  const valid=Array.isArray(dataset?.columns) ? [...new Set(dataset.columns.filter(x=>typeof x==='string' && x))] : []
  const stats=new Map()
  for (const row of Array.isArray(dataset?.statistics) ? dataset.statistics : []) {
    if (!row || typeof row.name !== 'string' || !valid.includes(row.name)) continue
    if (stats.has(row.name)) stats.set(row.name,null) // An ambiguous engine response is not data.
    else stats.set(row.name,{mean:finite(row.mean),std:finite(row.std),min:finite(row.min),max:finite(row.max)})
  }
  return {valid,stats}
}
export function datasetProfileCompare(left,right,engine) {
  if (!left?.id || !right?.id || left.id === right.id) return null
  const x=collection(left), y=collection(right)
  const leftProof=datasetEvidence(left,engine), rightProof=datasetEvidence(right,engine)
  const axes=[...new Set([...x.valid,...y.valid])]
  const columns=axes.map(name=>{
    const inLeft=x.valid.includes(name), inRight=y.valid.includes(name)
    const base=x.stats.get(name) ?? null, reference=y.stats.get(name) ?? null
    const meanChange=Number.isFinite(base?.mean) && Number.isFinite(reference?.mean) ? finite(reference.mean-base.mean) : null
    return {name,inLeft,inRight,base,reference,meanChange}
  })
  return {
    rows:[count(left.rows),count(right.rows)],
    sampling:[left.sampling || left.frequency || null,right.sampling || right.frequency || null],
    sourceDiff:different(leftProof?.source_sha256??null,rightProof?.source_sha256??null),
    byteDiff:different(leftProof?.source_csv_sha256??null,rightProof?.source_csv_sha256??null),
    matching:columns.filter(x=>x.inLeft&&x.inRight).length,
    columns,
  }
}

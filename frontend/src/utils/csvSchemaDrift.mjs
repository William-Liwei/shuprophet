import { readDelimitedRecords } from './limitedDelimited.mjs'
import { csvTimeHeaders } from './csvTimeRepair.mjs'
import { digestBytes } from './contiguousCsvSlice.mjs'
const hex=/^[0-9a-f]{64}$/
export function originalColumns(value){
  if(!Array.isArray(value)||value.length<1||value.length>17||new Set(value.map(item=>item?.name)).size!==value.length)return null
  if(value.some((r,i)=>r?.index!==i+1||typeof r.name!=='string'||!r.name.trim()||[...r.name].length>80||!['time','numeric'].includes(r.role))
     ||value.filter(x=>x.role==='time').length>1||!value.some(x=>x.role==='numeric'))return null
  return value.map(({index,name,role})=>({index,name,role}))
}
export const canReviewSchema=asset=>asset?.source==='upload'&&hex.test(asset.source_csv_sha256||'')&&Boolean(originalColumns(asset.original_columns))
export async function loadCandidateSchema(bytes){
  if(!bytes?.byteLength||bytes.byteLength>2*1024*1024)throw Error('候选 CSV 须在 2 MiB 文件上限以内。')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(text.includes('\0'))throw Error('文件包含非文本字符。')
  const rows=readDelimitedRecords(text),header=rows[0]?.cells
  if(!header?.length||!rows.slice(1).length||header.some(x=>!x.trim()||[...x].length>80))throw Error('候选文件没有有效表头和记录。')
  if(new Set(header).size!==header.length)throw Error('候选有重复的原始表头；无法对同名两列自动配对。')
  return {header,sha:await digestBytes(bytes)}
}
export function mapCandidateRoles(header,choice=null){
  const guessed=header.flatMap((h,i)=>csvTimeHeaders.has(h.trim().toLowerCase())?[i+1]:[])
  if(choice===null&&guessed.length>1)return null
  if(choice!==null&&(!Number.isInteger(choice)||choice<1||choice>header.length))return null
  const t=choice??guessed[0]
  return originalColumns(header.map((name,i)=>({index:i+1,name,role:i+1===t?'time':'numeric'})))
}
export function analyzeSchema(reference,candidate){
  if(!reference||!candidate)return null
  const am=new Map(reference.map(col=>[col.name,col])),bm=new Map(candidate.map(col=>[col.name,col]))
  const onlyA=reference.filter(a=>!bm.has(a.name)),onlyB=candidate.filter(b=>!am.has(b.name))
  const bothA=reference.filter(a=>bm.has(a.name)),bothB=candidate.filter(b=>am.has(b.name))
  // Ignore simple position shifts caused by additions/removals. An exact
  // common column has an ordering difference only if it crossed another.
  const rank=new Map(bothB.map((b,i)=>[b.name,i]))
  const same=bothA.map((a,i)=>{
    const b=bm.get(a.name);const rank1=rank.get(a.name)
    const changed=bothA.some((q,j)=>j<i ? rank.get(q.name)>rank1 : j>i && rank.get(q.name)<rank1)
    return {a,b,reordered:changed,role_changed:a.role!==b.role}
  })
  const close=onlyA.flatMap(a=>{
    const candidates=onlyB.filter(b=>a.name.trim().toLowerCase()===b.name.trim().toLowerCase())
    const b=candidates[0]
    return candidates.length===1&&onlyA.filter(c=>c.name.trim().toLowerCase()===b.name.trim().toLowerCase()).length===1?[{a,b}]:[]
  })
  return {onlyA,onlyB,same,close}
}
export function schemaReceipt({reference,candidateSha,manualColumn,report,validation,timeOrder=null}){
  const clock=col=>({index:col.index,role:col.role})
  return {kind:'shuprophet-csv-schema-review',version:1,
    reference_csv_sha256:reference.source_csv_sha256,candidate_csv_sha256:candidateSha,
    candidate_manual_time_column:manualColumn,parser:validation,parser_time_order:timeOrder,
    missing:report.onlyA.map(clock),added:report.onlyB.map(clock),
    matched:report.same.map(row=>({reference:clock(row.a),candidate:clock(row.b),reordered:row.reordered,role_changed:row.role_changed})),
    possible_name_only_changes:report.close.map(x=>[x.a.index,x.b.index])}
}

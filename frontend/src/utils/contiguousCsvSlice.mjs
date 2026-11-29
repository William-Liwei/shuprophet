import { datasetCadenceReview } from './datasetCadenceReview.mjs'
import { readDelimitedRecords, encodeCsvRecord } from './limitedDelimited.mjs'
const maxBytes=2*1024*1024
const hex=/^[a-f0-9]{64}$/
export const canSliceAsset=d=>d?.source==='upload'&&hex.test(d.source_csv_sha256 || '')&&Number.isSafeInteger(d.rows)&&d.rows>=24&&d.rows<=20000
export async function digestBytes(bytes){
  const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
export async function openSliceSource(bytes,asset){
  if(!canSliceAsset(asset)||!bytes?.byteLength||bytes.byteLength>maxBytes)throw Error('请选择这份已导入资产的原始 CSV，最大 2 MiB。')
  const rawDigest=await digestBytes(bytes)
  if(rawDigest!==asset.source_csv_sha256)throw Error('原文件字节指纹不一致。不会用同名或数值相似文件代替。')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(text.includes('\0'))throw Error('无法处理此文件编码。')
  const records=readDelimitedRecords(text), header=records[0]?.cells, rows=records.slice(1)
  if(!header?.length||rows.length!==asset.rows||rows.some(r=>r.cells.length!==header.length))
    throw Error('源文件记录数或列宽与已导入资产不符。不会产生切片。')
  const lineToIndex=new Map(rows.map((row,i)=>[row.line,i+1]))
  const cadence=datasetCadenceReview(asset)
  const gaps=cadence.state==='ready' ? cadence.report.locations.filter(r=>r.direction==='longer').flatMap(r=>{
    const before=lineToIndex.get(r.from_csv_line),after=lineToIndex.get(r.to_csv_line)
    return before&&after===before+1 ? [{before,after,from:r.from_csv_line,to:r.to_csv_line,interval:r.interval,unit:cadence.report.unit}] : []
  }) : []
  const column=asset.source_schema?.time_column
  const timeColumn=asset.source_schema?.version===1&&Number.isSafeInteger(column)&&column>=1&&column<=header.length
    &&asset.source_schema.header===header[column-1] ? column : null
  if(asset.source_schema && !timeColumn)throw Error('原始时间列定义与此文件不符。不会生成切片。')
  return {rawDigest,header,rows,gaps,timeColumn}
}
export function reviewCsvSlice(source,first,last){
  if(!source||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<1||last>source.rows.length||first>last)return null
  const count=last-first+1, train=Math.floor(count*.8), holdout=count-train
  return {first,last,count,train,holdout,firstLine:source.rows[first-1].line,lastLine:source.rows[last-1].line,
    trainEnd:train ? source.rows[first+train-2].line : null,
    holdoutStart:holdout ? source.rows[first+train-1].line : null,
    gaps:source.gaps.filter(g=>g.before>=first&&g.after<=last).length}
}
export async function makeCsvSlice(source,requested){
  const range=reviewCsvSlice(source,requested?.first,requested?.last)
  if(!range||range.count<24)return null
  const values=[source.header,...source.rows.slice(range.first-1,range.last).map(r=>r.cells)]
  const csv=values.map(encodeCsvRecord).join('\r\n')+'\r\n'
  const bytes=new TextEncoder().encode(csv)
  if(bytes.length>maxBytes)return {error:'重新加上所需引号后超过 2 MiB，未生成副本。'}
  const sha=await digestBytes(bytes)
  return {csv,receipt:{kind:'shuprophet-contiguous-csv-slice',version:1,source_csv_sha256:source.rawDigest,output_csv_sha256:sha,
    output_bytes:bytes.length,source_record_count:source.rows.length,
    first_record:range.first,last_record:range.last,first_csv_line:range.firstLine,last_csv_line:range.lastLine,
    proposed_basic_split:{train_rows:range.train,holdout_rows:range.holdout,last_train_source_line:range.trainEnd,first_holdout_source_line:range.holdoutStart},
    ...(source.timeColumn?{manual_time_column:source.timeColumn}:{})}}
}

import { readDelimitedRecords, encodeCsvRecord } from './limitedDelimited.mjs'
export const csvTimeHeaders=new Set(['time','timestamp','datetime','date','时间','日期'])
const numeric=/^([+-]?)([0-9]{1,24})(?:\.([0-9]{1,12}))?$/
const iso=/^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:[.,]([0-9]{1,6}))?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?$/
const numberValue=/^[+-]?(?:[0-9](?:_?[0-9])*(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.[0-9](?:_?[0-9])*)(?:[eE][+-]?[0-9](?:_?[0-9])*)?$/
const cmp=(a,b)=>a<b?-1:a>b?1:0
const fail=error=>({error})

export function decimalKey(s){
  const m=numeric.exec(s)
  if(!m)return null
  const v=BigInt(m[2])*1000000000000n+BigInt((m[3]||'').padEnd(12,'0'))
  return m[1]==='-' ? -v : v
}
export function isoKey(s) {
  const m=iso.exec(s)
  if(!m)return null
  const year=+m[1],month=+m[2],day=+m[3],hour=+(m[4]||0),minute=+(m[5]||0),second=+(m[6]||0)
  if(year<1||month<1||month>12||day<1||day>31||hour>23||minute>59||second>59)return null
  const d=new Date(0)
  d.setUTCFullYear(year,month-1,day);d.setUTCHours(hour,minute,second,0)
  if(d.getUTCDate()!==day || d.getUTCMonth()!==month-1)return null
  const zone=m[8]
  let offset=0
  if(zone&&zone!=='Z'){
    const h=+zone.slice(1,3),min=+zone.slice(4)
    if(h>23||min>59)return null
    offset=(h*60+min)*(zone[0]==='-'?-1:1)
  }
  const full=(BigInt(d.getTime()-offset*60000)*1000n)+BigInt((m[7]||'').padEnd(6,'0'))
  return {value:full,zonemode:Boolean(zone)}
}
const same=(a,b)=>a.length===b.length&&a.every((cell,i)=>cell===b[i])

export function prepareTimeRepair(text){
  if(typeof text!=='string'||text.includes('\0')||text.length>2*1024*1024)return fail('请选择不超过 2 MiB 的普通 UTF-8 CSV。')
  let all
  try{all=readDelimitedRecords(text)}catch(e){return fail(e.message)}
  const columns=all[0]?.cells||[],names=columns.map(x=>x.trim().toLowerCase())
  if(columns.length<2||columns.length>17||columns.some(x=>!x.trim()||[...x].length>80)||new Set(names).size!==names.length)
    return fail('表头需要 1 个时间列及 1–16 个唯一、有效的数值列。')
  const clocks=names.flatMap((name,i)=>csvTimeHeaders.has(name)?[i]:[])
  if(clocks.length!==1)return fail('找不到唯一可排序的时间列。请使用 time、timestamp、datetime、date、时间或日期。')
  const at=clocks[0],rows=all.slice(1)
  if(rows.length<24||rows.length>20000)return fail('此工具适用于 24–20,000 条记录。')
  const raw=rows.map(row=>row.cells[at]?.trim())
  const firstNumeric=raw[0]!==undefined ? decimalKey(raw[0]) : null, clock=firstNumeric===null?'iso':'numeric'
  let zone
  for(let i=0;i<rows.length;i++){
    const row=rows[i]
    if(row.cells.length!==columns.length)return fail('第 '+row.line+' 行列数与表头不同。排序副本不会补字段。')
    for(let j=0;j<row.cells.length;j++){
      if(j===at)continue
      const val=row.cells[j].trim(),number=Number(val.replace(/_/gu,''))
      if(!numberValue.test(val)||!Number.isFinite(number)||Math.abs(number)>1e15)
        return fail('第 '+row.line+' 行、第 '+(j+1)+' 列不是受支持的有限数，不会补测值。')
    }
    if(clock==='numeric')row.key=decimalKey(raw[i])
    else {
      const parsed=isoKey(raw[i])
      row.key=parsed?.value ?? null
      if(i===0)zone=parsed?.zonemode
      else if(parsed?.zonemode!==zone)return fail('第 '+row.line+' 行与前面的时区格式不同；不会猜测时区。')
    }
    if(row.key===null)return fail('第 '+row.line+' 行不是同一类可精确比较的时间。不会猜测日期或补时间。')
    row.position=i+1
  }
  const sorted=[...rows].sort((a,b)=>cmp(a.key,b.key))
  const kept=[],duplicates=[],conflicts=[]
  for(const row of sorted){
    const prior=kept.at(-1)
    if(prior?.key===row.key){
      const out= same(prior.cells,row.cells)?duplicates:conflicts
      out.push({kept:prior.line,other:row.line})
    }else kept.push(row)
  }
  const moved=sorted.reduce((n,row,i)=>n+(row.position!==i+1),0)
  const moves=sorted.flatMap((row,i)=>row.position===i+1?[]:[{line:row.line,to:i+1}]).slice(0,12)
  const inversions=rows.reduce((n,row,i)=> n+(i>0&&row.key<rows[i-1].key),0)
  const output=conflicts.length||kept.length<24 ? null : [columns,...kept.map(r=>r.cells)].map(encodeCsvRecord).join('\r\n')+'\r\n'
  return {clock, column:columns[at],rows:rows.length,moved,moves,inversions,
    duplicateCount:duplicates.length,duplicates:duplicates.slice(0,12),
    conflictCount:conflicts.length,conflicts:conflicts.slice(0,12),outRows:kept.length,output}
}
export function repairedCsvName(name){
  return String(name||'data.csv').replace(/\.csv$/iu,'').replace(/[\\/:\u0000-\u001f]/gu,'_').slice(0,90)+'-time-sorted.csv'
}

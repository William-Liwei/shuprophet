import { encodeCsvRecord, readDelimitedRecords } from './limitedDelimited.mjs'
const dialects=[{id:'tab',delim:'\t',name:'制表符（TSV）'},{id:'semicolon',delim:';',name:'分号'},{id:'comma',delim:',',name:'逗号（CSV）'}]
export const copiedCsvName=name=>String(name||'data').replace(/\.(csv|tsv|txt)$/iu,'').replace(/[\\/:\u0000-\u001f]/gu,'_').slice(0,90)+'-comma-copy.csv'
export function diagnoseDelimiterCopy(text) {
  if(typeof text!=='string'||text.includes('\0')||text.length>2*1024*1024)return {error:'只检查不超过 2 MiB 的普通 UTF-8 表格。'}
  const results=dialects.map(d=>{
    try{
      const records=readDelimitedRecords(text,d.delim), cols=records[0]?.cells.length||0
      if(cols<2)return {...d,error:'表头少于两列。'}
      if(records.length<25)return {...d,error:'少于 24 条数据。'}
      const invalidHeader=records[0].cells.findIndex(cell=>!cell.trim()||[...cell].length>80)
      if(invalidHeader>=0)return {...d,error:'表头第 '+(invalidHeader+1)+' 列为空或超出 80 字符。'}
      const uneven=records.find(r=>r.cells.length!==cols)
      if(uneven)return {...d,error:'原第 '+uneven.line+' 行有 '+uneven.cells.length+' 列，但表头有 '+cols+' 列。'}
      return {...d,records,rows:records.length-1,cols}
    }catch(e){return {...d,error:e.message}}
  })
  const choices=results.filter(r=>!r.error)
  return {results,choices}
}
export function makeDelimitedCopy(review,id){
  const exact=review?.choices?.find(c=>c.id===id)
  if(!exact||id==='comma')return null
  const text=exact.records.map(r=>encodeCsvRecord(r.cells)).join('\r\n')+'\r\n'
  const preview=exact.records.slice(0,4)
  return {text,preview,rows:exact.rows,cols:exact.cols,separator:exact.name}
}

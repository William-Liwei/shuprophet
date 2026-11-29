import { readDelimitedRecords } from './limitedDelimited.mjs'
import { csvTimeHeaders } from './csvTimeRepair.mjs'
import { digestBytes } from './contiguousCsvSlice.mjs'
export const categories = Object.freeze({
  blank:{label:'空白观测',severity:'stop'},
  nonfinite:{label:'非有限值',severity:'stop'},
  'decimal-comma':{label:'可能使用小数逗号',severity:'stop'},
  grouping:{label:'疑似千位分隔',severity:'stop'},
  'unicode-minus':{label:'非标准减号',severity:'stop'},
  unknown:{label:'未识别的数值文本',severity:'review'},
  range:{label:'超出基础版 ±1e15 范围',severity:'stop'},
  underflow:{label:'极小非零值转为零',severity:'review'},
  'roundtrip-loss':{label:'十进制文本往返变化',severity:'review'},
  'negative-zero':{label:'显式负零',severity:'info'},
  width:{label:'记录列数不符',severity:'stop'},
})
const Ascii=/^([+-]?)(?:([0-9]+)(?:\.([0-9]*))?|\.([0-9]+))(?:[eE]([+-]?[0-9]+))?$/
const signedDigits=/^[+-]?(?:[0-9](?:_?[0-9])*(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.[0-9](?:_?[0-9])*)(?:[eE][+-]?[0-9](?:_?[0-9])*)?$/
function decimalIdentity(value){
  const m=Ascii.exec(value)
  if(!m)return null
  const frac=m[3]??m[4]??''
  const significant=((m[2]??'')+frac).replace(/^0+/u,'')
  if(!significant)return [false,'0',0]
  const kept=significant.replace(/0+$/u,'')
  return [m[1]==='-', kept, Number(m[5]||0)-frac.length+(significant.length-kept.length)]
}
export function inspectNumericField(value){
  const cell=String(value).trim()
  if(!cell)return 'blank'
  if(/^[+-]?(?:nan|inf(?:inity)?)$/iu.test(cell))return 'nonfinite'
  if(/^[−–][0-9]/u.test(cell))return 'unicode-minus'
  if(/^[+-]?[0-9]{1,3}(?:[ ,.'\u00a0\u202f][0-9]{3}){2,}(?:[.,][0-9]+)?$/u.test(cell) ||
     /^[+-]?[0-9]{1,3}(?:[ '\u00a0\u202f][0-9]{3})+(?:[.,][0-9]+)?$/u.test(cell) ||
     /^[+-]?[0-9]{1,3}(?:,[0-9]{3})+\.[0-9]+$/u.test(cell))return 'grouping'
  if(/^[+-]?[0-9]+,[0-9]+(?:[eE][+-]?[0-9]+)?$/u.test(cell))return 'decimal-comma'
  if(!signedDigits.test(cell))return 'unknown'
  const clean=cell.replace(/_/gu,''), number=Number(clean)
  if(!Number.isFinite(number)||Math.abs(number)>1e15)return 'range'
  const before=decimalIdentity(clean)
  if(number===0){
    if(before?.[1]!=='0')return 'underflow'
    if(Object.is(number,-0))return 'negative-zero'
    return null
  }
  const after=decimalIdentity(String(number))
  return before?.some((x,i)=>x!==after?.[i]) ? 'roundtrip-loss' : null
}
export async function loadNumericIntegrity(bytes){
  if(!bytes?.byteLength||bytes.byteLength>2*1024*1024)throw Error('文件须为最大 2 MiB 的原始 UTF-8 CSV。')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(text.includes('\0'))throw Error('文件包含非文本字符。')
  const records=readDelimitedRecords(text), header=records[0]?.cells
  if(!header?.length||records.length<2)throw Error('没有可核对的数据记录。')
  const guesses=header.flatMap((cell,i)=>csvTimeHeaders.has(cell.trim().toLowerCase())?[i+1]:[])
  return {header,rows:records.slice(1),sha:await digestBytes(bytes),auto:guesses.length===1?guesses[0]:null,ambiguous:guesses.length>1}
}
export function numericIntegrityReport(source,ignored){
  if(!source||ignored===undefined||!(ignored===null||Number.isInteger(ignored)&&ignored>=1&&ignored<=source.header.length))return null
  const zero=()=>Object.fromEntries(Object.keys(categories).map(key=>[key,0]))
  const counts=zero(), columns=source.header.map((_,i)=>({column:i+1,checked:0,counts:zero()})).filter(x=>x.column!==ignored)
  const examples=Object.fromEntries(Object.keys(categories).map(key=>[key,[]]))
  const add=(kind,line,column)=>{
    counts[kind]++
    if(examples[kind].length<16)examples[kind].push({csv_line:line,column})
  }
  let checked=0
  for(const row of source.rows){
    if(row.cells.length!==source.header.length){add('width',row.line,null);continue}
    for(const entry of columns){
      checked++;entry.checked++
      const kind=inspectNumericField(row.cells[entry.column-1])
      if(kind){entry.counts[kind]++;add(kind,row.line,entry.column)}
    }
  }
  return {kind:'shuprophet-raw-numeric-integrity',version:1,source_csv_sha256:source.sha,
    data_records:source.rows.length,excluded_original_column:ignored,checked_fields:checked,counts,columns,examples,
    max_examples_per_category:16,scope:'browser-lexical-screen-not-admission'}
}

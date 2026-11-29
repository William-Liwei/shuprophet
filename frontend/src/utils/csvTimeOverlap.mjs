import { canSliceAsset, openSliceSource } from './contiguousCsvSlice.mjs'
import { csvTimeHeaders, decimalKey, isoKey } from './csvTimeRepair.mjs'
export const canAlignAsset = asset => canSliceAsset(asset) && asset.time_order==='ascending'
export async function openOverlapClock(bytes,asset){
  if(!canAlignAsset(asset))throw Error('这份资产没有已核验的时间顺序。')
  const raw=await openSliceSource(bytes,asset)
  const indices=raw.header.flatMap((name,i)=>csvTimeHeaders.has(name.trim().toLowerCase())?[i]:[])
  const index=raw.timeColumn ?raw.timeColumn-1:indices.length===1?indices[0]:null
  if(index===null)throw Error('无法独立确认这份文件的唯一原始时间列。')
  function clock(value) {
    const text=value.trim(), numeric=decimalKey(text)
    if(numeric!==null)return {key:numeric,type:'numeric'}
    const iso=isoKey(text)
    return iso ? {key:iso.value,type:iso.zonemode?'iso-aware':'iso-naive'} : null
  }
  const rows=[]
  let type=''
  for(const r of raw.rows){
    const parsed=clock(r.cells[index])
    if(!parsed || (type && parsed.type!==type))throw Error('原第 '+r.line+' 行的时钟格式未能核验。')
    if(rows.length && parsed.key<=rows.at(-1).key)throw Error('原第 '+r.line+' 行不是严格升序；不会排序或忽略重复。')
    type=parsed.type;rows.push({key:parsed.key,line:r.line})
  }
  return {type,timeColumn:index+1,sha:raw.rawDigest,rows}
}
function example(list,value){
  if(list.length<8)list.push(value)
}
export function compareClockOverlap(a,b,confirmed=false){
  if(!a || !b)return {state:'missing'}
  if(a.type!==b.type)return {state:'incompatible'}
  if(a.type!=='iso-aware'&&!confirmed)return {state:'confirm-basis'}
  const a0=a.rows[0].key,b0=b.rows[0].key,aLast=a.rows.at(-1).key,bLast=b.rows.at(-1).key
  const start=a0>b0?a0:b0,end=aLast<bLast?aLast:bLast, sharesRange=start<=end
  const left={total:a.rows.length,beforeOther:0,withinOther:0,afterOther:0}
  const right={total:b.rows.length,beforeOther:0,withinOther:0,afterOther:0}
  const aligned=[],onlyA=[],onlyB=[]
  let i=0,j=0,matched=0,firstMatch=null,lastMatch=null
  function unmatched(row,otherStart,otherEnd,side,list){
    const relation=row.key<otherStart?'beforeOther':row.key>otherEnd?'afterOther':'withinOther'
    side[relation]++;example(list,{line:row.line,relation})
  }
  while(i<a.rows.length || j<b.rows.length){
    const x=a.rows[i],y=b.rows[j]
    if(x&&y&&x.key===y.key){
      matched++;const pair={a:x.line,b:y.line};if(!firstMatch)firstMatch=pair;lastMatch=pair;example(aligned,pair);i++;j++
    }else if(x&&(!y||x.key<y.key)){unmatched(x,b0,bLast,left,onlyA);i++}
    else{unmatched(y,a0,aLast,right,onlyB);j++}
  }
  return {state:'ready',receipt:{kind:'shuprophet-exact-time-overlap',version:1,comparison_clock:a.type,
    same_clock_attested:a.type==='iso-aware'?null:confirmed,
    source_a:{source_csv_sha256:a.sha,original_time_column:a.timeColumn},
    source_b:{source_csv_sha256:b.sha,original_time_column:b.timeColumn},
    spans_overlap:sharesRange,exact_pairs:matched,a:left,b:right,first_match:firstMatch,last_match:lastMatch,
    lines:{paired:aligned,only_a:onlyA,only_b:onlyB}}}
}

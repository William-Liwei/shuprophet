import test from 'node:test'
import assert from 'node:assert/strict'
import { openOverlapClock, compareClockOverlap } from '../src/utils/csvTimeOverlap.mjs'
import { digestBytes } from '../src/utils/contiguousCsvSlice.mjs'
const rows=(f,n=40)=>Array.from({length:n},(_,i)=>f(i))
async function clock(text,extra={}){
  const bytes=new TextEncoder().encode(text)
  const asset={source:'upload',time_order:'ascending',rows:40,source_csv_sha256:await digestBytes(bytes),...extra}
  return openOverlapClock(bytes,asset)
}
test('precise numeric basis must be attested, counts exact matches and line evidence without values',async()=>{
  const a=await clock('time,"secret,signal"\n'+rows(i=>'900000000000000000010000.'+String(i).padStart(12,'0')+','+i).join('\n'))
  const b=await clock('time,y\n'+rows(i=>'900000000000000000010000.'+String(i+12).padStart(12,'0')+','+(1000+i)).join('\n'))
  assert.equal(compareClockOverlap(a,b).state,'confirm-basis')
  const r=compareClockOverlap(a,b,true).receipt
  assert.equal(r.exact_pairs,28)
  assert.deepEqual(r.a,{total:40,beforeOther:12,withinOther:0,afterOther:0})
  assert.deepEqual(r.b,{total:40,beforeOther:0,withinOther:0,afterOther:12})
  assert.deepEqual(r.first_match,{a:14,b:2});assert.deepEqual(r.last_match,{a:41,b:29})
  assert.equal(r.lines.paired.length,8)
  assert.equal(r.lines.only_a.length,8)
  assert.ok(!JSON.stringify(r).includes('secret,signal'));assert.ok(!JSON.stringify(r).includes('900000000000'))
})
test('offsets normalized only if aware; naive and numeric remain incompatible and shared spans do not mean paired times',async()=>{
  const a=await clock('clock,x\n'+rows(i=>'2025-02-01T09:30:10.'+String(i).padStart(6,'0')+'+08:00,'+i).join('\n'),{source_schema:{version:1,time_column:1,header:'clock'}})
  const b=await clock('time,x\n'+rows(i=>'2025-02-01T01:30:10.'+String(i).padStart(6,'0')+'Z,'+i).join('\n'))
  const naive=await clock('time,x\n'+rows(i=>'2025-02-01T01:30:10.'+String(i).padStart(6,'0')+','+i).join('\n'))
  assert.equal(compareClockOverlap(a,b).receipt.exact_pairs,40)
  assert.equal(compareClockOverlap(a,naive,true).state,'incompatible')
  const left=await clock('time,x\n'+rows(i=>i*2+','+i).join('\n'))
  const right=await clock('time,x\n'+rows(i=>(i*2+1)+','+i).join('\n'))
  const r=compareClockOverlap(left,right,true).receipt
  assert.equal(r.spans_overlap,true)
  assert.equal(r.exact_pairs,0)
  assert.equal(r.a.withinOther,39)
  assert.equal(r.first_match,null)
})

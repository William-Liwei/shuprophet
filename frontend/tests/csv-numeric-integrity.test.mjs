import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectNumericField, loadNumericIntegrity, numericIntegrityReport } from '../src/utils/csvNumericIntegrity.mjs'
test('separates missing, finite-format, negative zero, underflow and actual decimal-string round-trip changes',()=>{
  const cases=[
    ['', 'blank'],['  NaN ','nonfinite'],['+Infinity','nonfinite'],['0.1',null],['1_000.0',null],
    ['1,25','decimal-comma'],['1,123.25','grouping'],['12 000','grouping'],['1.000.000','grouping'],
    ['−1','unicode-minus'],['١٢','unknown'],['1e16','range'],['1e-999','underflow'],['-0.000','negative-zero'],
    ['+0e9999',null],['0001.2000',null],['123.4567890123456789','roundtrip-loss'],['0.30000000000000004',null],
  ]
  for(const [text,expected] of cases)assert.equal(inspectNumericField(text),expected,text)
})
test('clocks ignored only explicitly/uniquely, widths do not shift field counts, and evidence is minimized',async()=>{
  const source=await loadNumericIntegrity(new TextEncoder().encode('time,"SECRET\r\nLabel",other\r\n0,,"1,2"\r\n\r\n1,Inf\r\n2,−1,-0.0\r\n'))
  assert.equal(source.auto,1)
  const r=numericIntegrityReport(source,1)
  assert.equal(r.checked_fields,4)
  assert.equal(r.counts.width,1)
  assert.deepEqual(r.examples.width,[{csv_line:5,column:null}])
  assert.deepEqual(r.examples.blank,[{csv_line:3,column:2}])
  assert.deepEqual(r.examples['unicode-minus'],[{csv_line:6,column:2}])
  assert.deepEqual(r.examples['negative-zero'],[{csv_line:6,column:3}])
  assert.ok(!JSON.stringify(r).includes('SECRET')&&!JSON.stringify(r).includes('1,2'))
  const mixed=await loadNumericIntegrity(new TextEncoder().encode('time,datetime,x\n2,3,NA'))
  assert.equal(mixed.ambiguous,true);assert.equal(mixed.auto,null)
  assert.equal(numericIntegrityReport(mixed,null).counts.unknown,1)
})
test('caps example locations per category but never truncates total observations',async()=>{
  const source=await loadNumericIntegrity(new TextEncoder().encode('x,y\n'+Array.from({length:40},(_,n)=>n+',NaN').join('\n')))
  const r=numericIntegrityReport(source,null)
  assert.equal(r.counts.nonfinite,40)
  assert.equal(r.examples.nonfinite.length,16)
  assert.equal(r.columns[1].counts.nonfinite,40)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareTimeRepair,repairedCsvName} from '../src/utils/csvTimeRepair.mjs'
const num=i=>'900000000000000000010000.'+String(i).padStart(12,'0')
test('preserves precise decimal keys and exact raw field text while sorting, local line mapping and explicit duplicate plan',()=>{
  const rows=Array.from({length:26},(_,i)=>[num(i),i===5?'0005.100':String(i)].join(','))
  const input='timestamp,"x,raw"\r\n'+[rows[1],rows[0],'',rows[1],...rows.slice(2)].join('\r\n')
  const result=prepareTimeRepair(input)
  assert.equal(result.error,undefined)
  assert.equal(result.inversions,1)
  assert.equal(result.rows,27)
  assert.equal(result.outRows,26)
  assert.equal(result.moved,2)
  assert.deepEqual(result.duplicates,[{kept:2,other:5}])
  assert.deepEqual(result.moves,[{line:3,to:1},{line:2,to:2}])
  assert.equal(result.output,'timestamp,"x,raw"\r\n'+rows.join('\r\n')+'\r\n')
  assert.equal(repairedCsvName('not/a.csv'),'not_a-time-sorted.csv')
})
test('ISO fractional seconds and offsets compare correctly, without guessing zones or conflicts',()=>{
  const time=i=>'2025-01-10T02:03:10.'+String(i).padStart(6,'0')+'+08:00'
  const rows=Array.from({length:26},(_,i)=>time(i)+','+i)
  const checked=prepareTimeRepair('date,m\n'+[rows[2],...rows.slice(0,2),...rows.slice(3)].join('\n'))
  assert.equal(checked.clock,'iso')
  assert.equal(checked.moved,3)
  assert.equal(checked.output.split('\r\n')[1],rows[0])
  const conflict=prepareTimeRepair('date,m\n'+[...rows,'2025-01-09T18:03:10.000008Z,999'].join('\n'))
  assert.equal(conflict.conflictCount,1)
  assert.equal(conflict.output,null)
  const mixed=prepareTimeRepair('date,m\n'+[...rows,'2025-01-09T18:03:10.000008,8'].join('\n'))
  assert.match(mixed.error,/时区/)
  const wrong=prepareTimeRepair('date,m\n'+[...rows,'2025-02-31T10:00Z,8'].join('\n'))
  assert.ok(wrong.error)
})
test('refuses incoherent record widths, invalid measurement or quotes, and too-short deduplicated result',()=>{
  const rows=Array.from({length:24},(_,i)=>i+','+i)
  assert.match(prepareTimeRepair('time,x\n'+[...rows,'24,NaN'].join('\n')).error,/不.*有限数/)
  assert.match(prepareTimeRepair('time,x\n'+[...rows,'24,,3'].join('\n')).error,/列数/)
  assert.match(prepareTimeRepair('time,x\n'+[...rows,'24,"3'].join('\n')).error,/引号/)
  rows[23]=rows[22]
  const result=prepareTimeRepair('time,x\n'+rows.join('\n'))
  assert.equal(result.outRows,23);assert.equal(result.output,null)
})

test('local reader stops at supported row and column bounds before gathering large malformed files',()=>{
  assert.match(prepareTimeRepair('time,x\n'+'0,1\n'.repeat(20001)).error,/20,000/)
  assert.match(prepareTimeRepair('time,'+'x,'.repeat(10000)).error,/17 列/)
})

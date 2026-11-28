import test from 'node:test'
import assert from 'node:assert/strict'
import {datasetProfileCompare} from '../src/utils/datasetProfileCompare.mjs'

test('aligns case-sensitive columns, marks missing, and preserves zero differences',()=>{
  const a={id:'a',columns:['p','temp'],rows:40,frequency:'60 秒',source_sha256:'a'.repeat(64),source_csv_sha256:'b'.repeat(64),statistics:[{name:'p',mean:0,min:0,max:1},{name:'temp',mean:9}]}
  const b={id:'b',columns:['Temp','p','new'],rows:60,source_sha256:'a'.repeat(64),source_csv_sha256:'c'.repeat(64),statistics:[{name:'p',mean:0},{name:'new',mean:5}]}
  const op=datasetProfileCompare(a,b,'basic')
  assert.deepEqual(op.rows,[40,60]);assert.deepEqual(op.sampling,['60 秒',null])
  assert.equal(op.sourceDiff,false);assert.equal(op.byteDiff,true);assert.equal(op.matching,1)
  assert.deepEqual(op.columns.map(x=>[x.name,x.inLeft,x.inRight,x.meanChange]),[
    ['p',true,true,0],['temp',true,false,null],['Temp',false,true,null],['new',false,true,null],
  ])
})
test('does not guess units, same-record comparisons, ambiguous responses, or unreported hashes',()=>{
  assert.equal(datasetProfileCompare({id:'a'},{id:'a'},'basic'),null)
  const a={id:'a',columns:['p'],statistics:[{name:'p',mean:1},{name:'p',mean:1}]}
  const b={id:'b',columns:['p'],statistics:[{name:'p',mean:2}]}
  const op=datasetProfileCompare(a,b,'other')
  assert.equal(op.columns[0].base,null);assert.equal(op.columns[0].meanChange,null)
  assert.equal(op.sourceDiff,null);assert.equal(op.byteDiff,null)
})

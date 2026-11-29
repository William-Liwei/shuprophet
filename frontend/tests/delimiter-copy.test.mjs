import test from 'node:test'
import assert from 'node:assert/strict'
import { copiedCsvName, diagnoseDelimiterCopy, makeDelimitedCopy } from '../src/utils/delimiterCopy.mjs'
const rows=(build,len=24)=>Array.from({length:len},(_,i)=>build(i))
test('TSV keeps quoted commas, literal tabs and multiline fields at their original physical lines',()=>{
  const head='time\t"脱敏,原值\r\n次行"\t"列\t2"'
  const values=rows(i=>[i, i===2?'05.500':i,'-0.0'].join('\t'))
  const review=diagnoseDelimiterCopy([head,...values].join('\r\n'))
  assert.deepEqual(review.choices.map(x=>x.id),['tab'])
  assert.equal(makeDelimitedCopy(review,''),null)
  const copy=makeDelimitedCopy(review,'tab')
  assert.deepEqual(copy.preview.map(x=>x.line),[1,3,4,5])
  assert.deepEqual(copy.preview[0].cells,['time','脱敏,原值\r\n次行','列\t2'])
  assert.equal(copy.text.split('\r\n').slice(0,3).join('\r\n'),'time,"脱敏,原值\r\n次行",列\t2\r\n0,0,-0.0')
  assert.match(copy.text,/2,05\.500,-0\.0/)
  assert.equal(copiedCsvName('folder/source.tsv'),'folder_source-comma-copy.csv')
})
test('ambiguous delimiter ordering is never selected silently; decimal commas/escaped quotes remain values',()=>{
  const multiple=diagnoseDelimiterCopy(['time;y\tx',...rows(i=>i+';2\t3')].join('\n'))
  assert.deepEqual(multiple.choices.map(x=>x.id),['tab','semicolon'])
  assert.equal(makeDelimitedCopy(multiple,''),null)
  assert.notEqual(makeDelimitedCopy(multiple,'tab').text,makeDelimitedCopy(multiple,'semicolon').text)
  const semicolon=diagnoseDelimiterCopy(['time;"m;v";"quoted ""unit"""',...rows(i=>i+';2,3;5')].join('\r\n'))
  assert.deepEqual(semicolon.choices.map(x=>x.id),['semicolon'])
  assert.match(makeDelimitedCopy(semicolon,'semicolon').text,/^time,m;v,"quoted ""unit"""\r\n0,"2,3",5\r\n/)
})
test('inconsistent widths, malformed quotes, excessive data and standard CSV do not produce a false alternate copy',()=>{
  const wide=diagnoseDelimiterCopy(['a;b',...rows(i=>i===3?'x;y;z':'x;y')].join('\n'))
  assert.equal(wide.choices.length,0)
  assert.match(wide.results.find(x=>x.id==='semicolon').error,/第 5 行/)
  const bad=diagnoseDelimiterCopy(['a;b',...rows(i=>i===8?'x;"y':'x;y')].join('\n'))
  assert.match(bad.results.find(x=>x.id==='semicolon').error,/引号/)
  const cap=diagnoseDelimiterCopy('a\tb\n'+'1\t2\n'.repeat(20001))
  assert.match(cap.results[0].error,/20,000/)
  const standard=diagnoseDelimiterCopy('x,y\n'+'1,2\n'.repeat(24))
  assert.deepEqual(standard.choices.map(x=>x.id),['comma'])
  assert.equal(makeDelimitedCopy(standard,'comma'),null)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import { checkDatasetCsv } from '../src/utils/datasetIntakeChecks.mjs'

const file = (bytes, name = 'input.csv') => new File([bytes], name, { type: 'application/vnd.ms-excel' })
test('CSV preflight accepts BOM, Windows newlines, text quotes, multiline fields and a single column', async () => {
  for (const data of ['\ufeff时间,负荷\r\n2025-01-01,2\r\n', 'value\n4\n', '"description, unit",value\n"line one\nline two",4\n']) {
    assert.deepEqual(await checkDatasetCsv(file(data, 'DATA.CSV')), { ok: true })
  }
})
test('invalid files are rejected before upload with a targeted recovery instruction', async () => {
  assert.match((await checkDatasetCsv(file('', 'foo.csv'))).error, /为空/)
  assert.match((await checkDatasetCsv(file('time,value\n'))).error, /数据行/)
  assert.match((await checkDatasetCsv(file('time;value\na;3'))).error, /英文逗号/)
  assert.match((await checkDatasetCsv(file(new Uint8Array([0xff,0xfe,0x01])))).error, /UTF-8/)
  assert.match((await checkDatasetCsv({ name:'big.csv', size:10*1024*1024+1 })).error, /超过/)
  assert.match((await checkDatasetCsv(file('time,value\na,3','fake.tsv'))).error, /\.csv/)
})

test('a tighter engine cap rejects before reading a file', async () => {
  const file = { name:'oversize.csv', size:2097153, arrayBuffer() { throw new Error('must not read') } }
  assert.match((await checkDatasetCsv(file, 2097152)).error, /超过 2 MB/)
})

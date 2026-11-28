import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_PREVIEW_VARIABLES, datasetPreviewSeries } from '../src/utils/datasetPreviewSeries.mjs'

const dataset = {
  columns: ['load','temperature'],
  preview: [{ index: 0, values: [12000, 0] }, { index: 1, values: [12120, null] }, { timestamp: '2026-02-01', values: [12200, 18] }],
}
test('single-column and all-column previews preserve scale, labels, zero and null gaps', () => {
  assert.deepEqual(datasetPreviewSeries(dataset, 'temperature'), {
    labels: ['0','1','2026-02-01'], series: [{ name: 'temperature',data: [0,null,18] }],
  })
  assert.equal(datasetPreviewSeries(dataset, ALL_PREVIEW_VARIABLES).series.length, 2)
  assert.equal(datasetPreviewSeries(dataset, ALL_PREVIEW_VARIABLES).series[0].data[0], 12000)
})
test('old or incomplete profile records do not throw or invent values', () => {
  assert.deepEqual(datasetPreviewSeries(undefined, ''), { labels:[],series:[] })
  assert.deepEqual(datasetPreviewSeries({ columns:['x'],preview:[null,{ values:[Infinity] }] }, 'x'), {
    labels: ['1','2'], series: [{ name:'x', data:[null,null] }],
  })
  assert.deepEqual(datasetPreviewSeries(dataset, 'removed').series, [])
})

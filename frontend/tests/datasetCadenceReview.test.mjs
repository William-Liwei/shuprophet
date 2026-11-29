import {test} from 'node:test'
import assert from 'node:assert/strict'
import {datasetCadenceReview} from '../src/utils/datasetCadenceReview.mjs'

const cadence={status:'irregular',unit:'seconds',intervals:27,typical:'0.1',outside_typical:2,
  inspection:{version:1, frequency:[{interval:'0.1',count:25},{interval:'0.05',count:1},{interval:'0.2',count:1}],
    other_intervals:0,max_locations_per_direction:16,longer_count:1,shorter_count:1,
    locations:[{direction:'longer',from_csv_line:8,to_csv_line:9,interval:'0.2',deviation:'0.1',timestamp:'PRIVATE'},
      {direction:'shorter',from_csv_line:16,to_csv_line:18,interval:'0.05',deviation:'-0.05',value:1234}]}}
const asset={time_order:'ascending',rows:28,name:'PRIVATE_FILE',cadence}
test('cadence report filters exact additive metadata, keeps tiny decimal precision, and discards identifier metadata',()=>{
  const x=datasetCadenceReview(asset)
  assert.equal(x.state,'ready')
  assert.equal(x.report.locations[1].deviation,'-0.05')
  assert.equal(x.report.locations[1].to_csv_line,18)
  const shown=JSON.stringify(x)
  for(const privateName of ['PRIVATE','timestamp','"value"','"name"'])assert.ok(!shown.includes(privateName))
})
test('does not infer baselines from approximate or malformed metadata or from unverified time',()=>{
  for(const [dataset,expected] of [[{time_order:'absent'},'no-column'],[{time_order:'unverified'},'unverified'],
     [{...asset,cadence:{...cadence,inspection:undefined}},'unavailable'],
     [{...asset,rows:100},'unavailable'],
     [{...asset,cadence:{...cadence,typical:null,inspection:{...cadence.inspection,locations:[]}}},'unavailable']])
    assert.equal(datasetCadenceReview(dataset).state,expected)
  const bad=structuredClone(asset)
  bad.cadence.inspection.locations[0].deviation='-0.1'
  assert.equal(datasetCadenceReview(bad).state,'unavailable')
})

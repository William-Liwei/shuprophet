import assert from 'node:assert/strict'
import test from 'node:test'
import { generationComparison } from '../src/utils/experimentComparison.mjs'
import { comparisonHtml, comparisonText, portableComparison } from '../src/utils/experimentComparisonReport.mjs'
const source={id:'source-unsafe-test',status:'completed',kind:'discover',config:{dataset_id:'private/local/path',columns:['<bad>']}}
const make=(id, target, ratio, extra={})=>({id,kind:'generate',status:'completed',engine:'鼠先知引擎-基础版',config:{discovery_id:source.id,dataset_id:'private/local/path',target,count:24,seed:0,strength:.08},
 result:{columns:['<bad>'],preview:{real:[[[42313]]]},evaluation:{coverage:{ratio},wasserstein_mean:target===null?0:.125,utility:{augmented_mae:1}}},...extra})
test('portable comparison never serializes raw observations, sensitive display labels or hidden settings',()=>{
 const a=make('base-a',null,.2,{serverKey:'do-not-copy'}),b=make('new-b',0,.5)
 const record=portableComparison(generationComparison(a,b,source),a.id,b.id)
 const json=JSON.stringify(record)
 for(const value of ['42313','do-not-copy','private/local/path','<bad>']) assert.equal(json.includes(value),false,value)
 assert.equal(record.dataset_id,null)
 assert.deepEqual(record.settings[0],{key:'target',aRecorded:true,bRecorded:true,a:null,b:0})
 assert.equal(record.metrics.find(metric=>metric.key==='utility.augmented_mae').delta,null)
 assert.equal(record.metrics.find(metric=>metric.key==='wasserstein_mean').a,0)
 assert.match(comparisonText(record), /\| 训练模式覆盖率 \| 20% \| 50% \| \+30 个百分点 \|/)
 assert.match(comparisonText(record), /整体分布 \| 模式 ID 0/)
 assert.match(comparisonHtml(record), /<table>/)
 assert.doesNotMatch(comparisonHtml(record), /<script|https?:|42313/)
})
test('incompatible or malformed pairs cannot be emitted, and HTML rendering escapes its inputs',()=>{
 assert.equal(portableComparison({error:'not same'},'base','right'),null)
 assert.equal(portableComparison({sourceId:'../bad'},'base','right'),null)
 const a=make('base-a',null,.2),b=make('b',0,.5)
 const record=portableComparison(generationComparison(a,b,source),a.id,b.id)
 assert.match(comparisonHtml({...record,left:'<a title="evil">x</a>'}), /&lt;a title=&quot;evil&quot;&gt;/)
})

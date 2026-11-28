import assert from 'node:assert/strict'
import test from 'node:test'
import { confirmDraftSource,generationDraftQuery,parseGenerationDraft } from '../src/utils/generationDraft.mjs'
const payload={discovery_id:'old-source',count:24,seed:0,strength:.08,target:0}
const valid=generationDraftQuery(payload)
test('a shareable draft round-trips all explicit controls, including target and seed zero',()=>{
 assert.deepEqual(valid,{source:'old-source',count:'24',seed:'0',strength:'0.08',target:'0'})
 assert.deepEqual(parseGenerationDraft(valid),{requested:true,sourceId:'old-source',count:24,seed:0,strength:.08,target:'0'})
 assert.equal(parseGenerationDraft(generationDraftQuery({...payload,target:null})).target,'all')
 assert.deepEqual(parseGenerationDraft({target:'0'}),{requested:false})
})
test('invalid, repeated or incomplete controls cannot fall back to a working default',()=>{
 for(const query of [{source:'old-source'}, {...valid,count:['24','25']}, {...valid,source:'../no'}, {...valid,seed:'1e2'},
  {...valid,strength:'0.081'}, {...valid,target:null}, {...valid,target:'-1'}, {...valid,count:'07'}, {...valid,source:null},
 ]) assert.match(parseGenerationDraft(query).error,/不会/)
})
test('only the exact available source with current workspace data restores',()=>{
 const draft=parseGenerationDraft(valid),source={id:'old-source',kind:'discover',status:'completed',config:{dataset_id:'actual',columns:['load'],window:48},
  result:{clusters:[{id:0}]} }
 assert.equal(confirmDraftSource(draft,source,[{id:'actual'}]).datasetId,'actual')
 assert.match(confirmDraftSource(draft,{...source,id:'new-source'},[{id:'actual'}]).error,/不会改用近期/)
 assert.match(confirmDraftSource(draft,{...source,kind:'generate'},[{id:'actual'}]).error,/找不到/)
 assert.match(confirmDraftSource(draft,source,[{id:'other'}]).error,/不可见|不在当前工作区/)
})

import test from 'node:test'
import A from 'node:assert/strict'
import {templateSupply,expectedTemplates,templateFile,exactTemplateDraws} from '../src/utils/basicTemplateProvenance.mjs'
const method='basic-with-replacement-template-provenance-v1'
const geometry={method,window:8,stride:4,source_sha256:'a'.repeat(64)}
const source={config:{window:8,stride:4},result:{train_windows:4,clusters:[{id:0,count:2},{id:1,count:1},{id:2,count:1}]}}
const pool=(n,r)=>({windows:n,distinct_rows:r,point_visits:n*8})
const e={...geometry,global_pool:pool(4,20),modes:[pool(2,12),pool(1,8),pool(1,8)]}
test('candidate selection compares same source and stable expected unique draws',()=>{
 A.equal(templateSupply(e,source,'1').selected.distinct_rows,8)
 A.equal(templateSupply(e,source,'all').global.distinct_rows,20)
 A.equal(expectedTemplates(2,2),1.5);A.equal(expectedTemplates(1,512),1)
 A.equal(expectedTemplates(0,24),null);A.equal(templateSupply(e,source,'invalid'),null)
})
test('draw evidence is not derived from generated clusters and raw origins are excluded',()=>{
 const choices={window:8,stride:4,requested:8,target:0,trainCounts:[2,1,1]}
 const audit={...geometry,target:0,candidate:pool(2,12),selected_draws:8,distinct_templates:2,reuse_draws:6,max_template_draws:4,
  drawn_distinct_rows:12,drawn_point_visits:64,mode_draws:[8,0,0],origin_rows:[32,44]}
 const out=templateFile(exactTemplateDraws(audit,choices),'job-1','source-1')
 A.deepEqual(out.mode_draws,[8,0,0]);A.equal('origin_rows' in out,false)
 A.equal(exactTemplateDraws({...audit,mode_draws:[0,8,0]},choices),null)
 A.equal(exactTemplateDraws({...audit,max_template_draws:3},choices),null)
})

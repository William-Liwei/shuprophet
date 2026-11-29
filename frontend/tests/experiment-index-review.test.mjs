import {test} from 'node:test'
import A from 'node:assert/strict'
import {indexPage,experimentIndexLink,readExperimentIndexLink,anonymousIndexCounts} from '../src/utils/experimentIndexReview.mjs'
test('curated index links ignore duplicate or arbitrary URL options',()=>{
 A.equal(readExperimentIndexLink({indexView:['1','1']}),null)
 A.deepEqual(readExperimentIndexLink({indexView:'1',indexKind:['discover','generate'],indexStatus:'unknown',indexSize:'999',indexSort:'oldest'}),{kind:'',status:'',sort:'oldest',pageSize:20})
 A.deepEqual(experimentIndexLink({kind:'secret',status:'queued',sort:'unknown',pageSize:10,token:'secret',query:'sensitive'}),{indexView:'1',indexKind:undefined,indexStatus:'queued',indexSort:'newest',indexSize:'10'})
})
test('bounds output rows without full-list DOM and releases previous page offset',()=>{
 const rows=Array.from({length:55},(_,i)=>i)
 A.deepEqual(indexPage(rows,99,20),{page:3,pages:3,items:rows.slice(40),first:41,last:55})
 A.deepEqual(indexPage([],2,40),{page:1,pages:1,items:[],first:0,last:0})
})
test('the all-page census cannot include provenance even from unknown identifiers',()=>{
 const out=anonymousIndexCounts([{kind:'generate',status:'completed',name:'private dataset'},{kind:'unknown-secret-name',status:'unknown-note',id:'personal-id'}])
 A.equal(out.records,2);A.equal(out.groups[1].by_status.completed,1);A.equal(out.groups[2].by_status.other,1)
 A.doesNotMatch(JSON.stringify(out),/private dataset|unknown-secret-name|unknown-note|personal-id/)
})

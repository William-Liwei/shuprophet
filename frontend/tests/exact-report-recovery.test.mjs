import {test} from 'node:test'
import A from 'node:assert/strict'
import {reportReadFailure,reportEmptyState} from '../src/utils/exactReportRecovery.mjs'
test('exact links bound to the original experiment get independent recovery directions',()=>{
 const base={pinned:true,valid:true,connected:true}
 for(const [status,state] of [[401,'auth'],[403,'forbidden'],[429,'busy'],[500,'retry'],[404,'missing']]){
  A.equal(reportReadFailure({response:{status}}),state)
  A.equal(reportEmptyState({...base,phase:state}).state,state)
 }
 A.equal(reportEmptyState({...base,valid:false,loading:true}).state,'invalid')
 A.equal(reportEmptyState({...base,job:{status:'running'}}).retry,true)
 A.equal(reportEmptyState({...base,job:{status:'failed'}}).record,true)
 A.equal(reportEmptyState({...base,phase:'forbidden'}).retry,false)
 A.equal(reportEmptyState({...base,connected:false}).help,true)
})

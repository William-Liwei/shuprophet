import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analysisVariables, patternPrototype, projectPatternPoints } from '../src/utils/discoveryPatternPlots.mjs'

test('channel choices follow result ordering, with a legacy selected-dataset fallback',()=>{
  const config={columns:['x','y']},result={columns:['y','x']},dataset={columns:['original']}
  assert.deepEqual(analysisVariables(config,result,dataset),[{name:'y',index:0},{name:'x',index:1}])
  assert.deepEqual(analysisVariables({}, {}, dataset),[{name:'original',index:0}])
  assert.deepEqual(analysisVariables({columns:['y',null]}, {}, dataset),[{name:'y',index:0},{name:'变量 2',index:1}])
})
test('projection groups finite data in one pass and supports named and mixed cluster IDs',()=>{
  const grouped=projectPatternPoints([{cluster:'A',x:0,y:2},{cluster:1,x:3,y:4},{cluster:'1',x:5,y:null},{cluster:'unknown',x:0,y:0}],['A','1','empty'])
  assert.deepEqual([...grouped],[['A',[[0,2]]],['1',[[3,4]]],['empty',[]]])
})
test('prototype plots keep coordinate alignment and missing gaps, including legacy single-channel vectors',()=>{
  assert.deepEqual(patternPrototype({representative:[[1,0],[2,null]],mean_curve:[[3,8]]},1),{mean:[8],example:[0,null],available:true,labels:[1,2]})
  assert.deepEqual(patternPrototype({mean_curve:[3,4]},0),{mean:[3,4],example:[],available:true,labels:[1,2]})
  assert.equal(patternPrototype({mean_curve:[3,4]},1).available,false)
  assert.equal(patternPrototype({},0).available,false)
})

test('projection origin is shown only for exact Basic training rows, leaving other coordinates displayable',async()=>{
 const {describeProjectionWindows}=await import('../src/utils/discoveryPatternPlots.mjs')
 const cluster=[{id:0,name:'group'}], config={window:8,stride:4}
 const result={projection_kind:'basic-first-signal-v1',columns:['signal','other'],
  selection:{policy:'chronological-prefix-v1',train:{first_row:1,last_row:12,analyzed_windows:2}},
  points:[{cluster:0,x:1,y:2,window_index:1,first_data_row:1,last_data_row:8},
          {cluster:0,x:0,y:3,window_index:2,first_data_row:5,last_data_row:12}]}
 const valid=describeProjectionWindows(result,config,cluster)
 assert.equal(valid.canSearch,true)
 assert.deepEqual(valid.records[1].window,{index:2,first:5,last:12})
 assert.equal(valid.records[1].x,0)
 const invalid=describeProjectionWindows({...result,points:[result.points[0],{...result.points[1],last_data_row:8}]},config,cluster)
 assert.equal(invalid.canSearch,false)
 assert.equal(invalid.records[1].window,null)
 const older=describeProjectionWindows({...result,projection_kind:undefined},config,cluster)
 assert.equal(older.basic,false);assert.equal(older.records.length,2);assert.equal(older.records[0].window,null)
})

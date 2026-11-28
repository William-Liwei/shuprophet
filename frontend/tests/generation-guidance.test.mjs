import assert from 'node:assert/strict'
import test from 'node:test'
import { generationGuidance } from '../src/utils/generationGuidance.mjs'
const source={config:{window:48,columns:['load']},result:{train_windows:28,clusters:[{id:0,count:12},{id:1,count:0},{id:2}]}}
const basic={engine:'basic'}
test('advice reports the selected eligible pool and only warns for known Basic exceedance',()=>{
 assert.deepEqual(generationGuidance(source,'all',96,basic),{basic:true,available:28,trial:16,overPool:true})
 assert.deepEqual(generationGuidance(source,'0',12,basic),{basic:true,available:12,trial:16,overPool:false})
 assert.equal(generationGuidance(source,'0',13,basic).overPool,true)
 assert.equal(generationGuidance(source,'0',13,{engine:'private'}).overPool,false)
 assert.equal(generationGuidance(source,'1',96,basic).available,null)
 assert.equal(generationGuidance(source,'2',96,basic).available,null)
})
test('the recommended setting honors reported dimensions without forcing an invalid minimum',()=>{
 const withCols=n=>({...source,config:{window:256,columns:Array.from({length:n},()=> 'example')}})
 assert.equal(generationGuidance(withCols(45),'all',24,basic).trial,13)
 assert.equal(generationGuidance(withCols(90),'all',24,basic).trial,null)
 assert.equal(generationGuidance(withCols(90),'all',24,{engine:'private'}).trial,16)
})

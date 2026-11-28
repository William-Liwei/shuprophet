import test from 'node:test'
import assert from 'node:assert/strict'
import { demoOptions, demoRecipe, reusableDemoRun } from '../src/utils/workspaceDemo.mjs'

test('only usable announced scenarios are offered; caps and column order are honored', () => {
  assert.deepEqual(demoOptions([{id:'energy', rows:1728}, null, {id:'bad id', name:'Bad'}, {id:'equipment'}, {id:'energy'}, {id:'other',name:'  实验数据  '}]), [
    {id:'energy',name:'能源负荷',rows:1728},{id:'equipment',name:'设备传感器',rows:null},{id:'other',name:'实验数据',rows:null},
  ])
  assert.deepEqual(demoRecipe({id:'energy',columns:['load','temp','wind']},2), {dataset_id:'energy',columns:['load','temp'],window:48,stride:48,seed:42})
  assert.equal(demoRecipe({id:'energy',columns:['a','a']}), null)
  assert.equal(demoRecipe({id:'energy',columns:[]}), null)
})
test('reopens exact current completed/queued recipe, never failed, altered, reversed or other dataset jobs', () => {
  const recipe = demoRecipe({id:'energy',columns:['load','temp']})
  const job = (status, config) => ({ kind:'discover',status,config:{...recipe,...config},result: status==='completed' ? {} : undefined })
  const mismatched = [job('failed'),job('completed',{columns:['temp','load']}),job('completed',{dataset_id:'equipment'}),job('completed',{seed:0}),job('completed',{stride:32}),job('completed',{window:64}),job('completed',{columns:['load','temp','wind']})]
  assert.equal(reusableDemoRun(mismatched, recipe), null)
  const pending = job('queued'), completed = job('completed')
  assert.equal(reusableDemoRun([...mismatched,pending], recipe), pending)
  assert.equal(reusableDemoRun([...mismatched,pending,completed], recipe), completed)
})

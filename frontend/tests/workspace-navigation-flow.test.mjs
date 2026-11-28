import test from 'node:test'
import assert from 'node:assert/strict'
import { ordinaryWorkspaceActivation, shellFocusOn, workspaceScrollGoal } from '../src/utils/workspaceNavigationFlow.mjs'
const at=(path,{hash='',name,query={}}={})=>({path,fullPath:path+hash,hash,name,query})
test('route scroll distinguishes content navigation, filters, browser history and owned anchors',()=>{
 assert.deepEqual(workspaceScrollGoal(at('/datasets'),at('/help'),null),{top:0,left:0})
 assert.deepEqual(workspaceScrollGoal(at('/help'),at('/datasets'),{top:330,left:0}),{top:330,left:0})
 assert.equal(workspaceScrollGoal(at('/experiments',{query:{source:'demo-id'}}),at('/experiments'),null),false)
 assert.equal(workspaceScrollGoal(at('/evaluate',{hash:'#quality-coverage'}),at('/datasets'),{top:0,left:0}),false)
 assert.equal(workspaceScrollGoal(at('/help',{hash:'#workflow-datasets'}),at('/datasets'),null),false)
})
test('keyboard shell focus does not override report/guide/missing landmarks or native modifier navigation',()=>{
 assert.equal(shellFocusOn(at('/help'),at('/datasets')),true)
 assert.equal(shellFocusOn(at('/help',{hash:'#workspace-pins'}),at('/datasets')),false)
 assert.equal(shellFocusOn(at('/evaluate',{query:{job:'exact-job'}}),at('/datasets')),false)
 assert.equal(shellFocusOn(at('/missing',{name:'workspace-missing'}),at('/datasets')),false)
 assert.equal(ordinaryWorkspaceActivation({button:0}),true)
 assert.equal(ordinaryWorkspaceActivation({button:1}),false)
 assert.equal(ordinaryWorkspaceActivation({button:0,metaKey:true}),false)
 assert.equal(ordinaryWorkspaceActivation({button:0,currentTarget:{getAttribute:()=> '_blank'}}),false)
})

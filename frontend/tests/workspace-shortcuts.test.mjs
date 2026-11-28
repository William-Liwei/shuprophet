import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesWorkspaceShortcut, SHORTCUTS } from '../src/utils/workspaceShortcuts.mjs'
import { parsePreferences } from '../src/utils/workspacePreferences.mjs'

test('default, alternate and disabled modes intercept only their exact key combinations',()=>{
  assert.equal(matchesWorkspaceShortcut({ctrlKey:true,key:'k'},'default'),true)
  assert.equal(matchesWorkspaceShortcut({metaKey:true,key:'K'},'default'),true)
  assert.equal(matchesWorkspaceShortcut({ctrlKey:true,key:'k'},'none'),false)
  assert.equal(matchesWorkspaceShortcut({ctrlKey:true,key:'k'},'alternate'),false)
  assert.equal(matchesWorkspaceShortcut({altKey:true,key:'÷',code:'Slash'},'alternate'),true)
  assert.equal(matchesWorkspaceShortcut({altKey:true,ctrlKey:true,key:'/',code:'Slash'},'alternate'),false)
  assert.equal(matchesWorkspaceShortcut({altKey:true,key:'/',getModifierState: x=>x==='AltGraph'},'alternate'),false)
  assert.equal(matchesWorkspaceShortcut({ctrlKey:true,key:'k',shiftKey:true},'default'),false)
  assert.equal(parsePreferences('{"shortcut":"none"}').shortcut,'none')
  assert.equal(parsePreferences('{"shortcut":"custom-command"}').shortcut,'default')
  assert.equal(SHORTCUTS.none.aria,undefined)
})
test('shortcuts never steal typing/selection, composing, autorepeat or prior listeners',()=>{
  const key={ctrlKey:true,key:'k'}
  assert.equal(matchesWorkspaceShortcut({...key, isComposing:true},'default'),false)
  assert.equal(matchesWorkspaceShortcut({...key, repeat:true},'default'),false)
  assert.equal(matchesWorkspaceShortcut({...key, defaultPrevented:true},'default'),false)
  assert.equal(matchesWorkspaceShortcut({...key,target:{isContentEditable:true}},'default'),false)
  assert.equal(matchesWorkspaceShortcut({...key, composedPath: ()=>[{closest:()=>({tagName:'TEXTAREA'})}]},'default'),false)
})

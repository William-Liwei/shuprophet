import {test} from 'node:test'
import A from 'node:assert/strict'
import {probeWorkspaceStorage, READINESS_PROBE_KEY} from '../src/utils/workspaceBrowserReadiness.mjs'
const key=READINESS_PROBE_KEY+'fixture', nonce=()=> 'fixture'
function create(initial={}) {
 const contents=new Map(Object.entries(initial))
 return { contents, getItem:k=>contents.get(k)??null, setItem:(k,v)=>contents.set(k,v), removeItem:k=>contents.delete(k) }
}
const probe=target=>probeWorkspaceStorage({localStorage:target},'localStorage',nonce)
test('workspace storage probe writes, reads and removes only its own fresh check',()=>{
 const target=create({'old-setting':'preserve'})
 A.equal(probe(target),'ok')
 A.deepEqual([...target.contents],[['old-setting','preserve']])
 target.setItem(key,'unrelated')
 A.equal(probe(target),'collision')
 A.equal(target.getItem(key),'unrelated')
})
test('workspace storage probe distinguishes quota, unavailable, blocked access and dropped writes',()=>{
 const denied=()=>{ throw new DOMException('blocked','SecurityError') }
 const limited=()=>{ throw new DOMException('full','QuotaExceededError') }
 A.equal(probeWorkspaceStorage({get sessionStorage(){return denied()}},'sessionStorage',nonce),'blocked-read')
 A.equal(probe(undefined),'unavailable')
 A.equal(probe({...create(),getItem:denied}),'blocked-read')
 A.equal(probe({...create(),setItem:limited}),'quota')
 A.equal(probe({...create(),setItem:denied}),'blocked-write')
 A.equal(probe({...create(),setItem:()=>{}}),'not-retained')
 A.equal(probe({...create(),removeItem:denied}),'cleanup')
 const partial=create()
 let calls=0
 A.equal(probe({...partial,getItem:k=> (++calls===2 ? denied() : partial.getItem(k))}),'verify-blocked')
 A.deepEqual([...partial.contents],[])

})

import test from 'node:test'
import assert from 'node:assert/strict'
import {receiptCapability, generationReceipt, storedGenerationReceipt, matchesReceiptJob} from '../src/utils/generationReceipt.mjs'
const envelope={id:'a'.repeat(32),process:'b'.repeat(32),issued:1,recipe:{discovery_id:'demo-123456789abc',count:8,seed:0,target:0,strength:.08}}
test('generation receipt sanitizes capability, shape, recipe, and matches exact jobs including zero',()=>{
  assert.equal(receiptCapability({engine:'private',generation_receipts:{version:1,process:envelope.process}}),'')
  assert.equal(receiptCapability({engine:'basic',generation_receipts:{version:1,process:envelope.process}}),envelope.process)
  assert.deepEqual(generationReceipt({...envelope, raw_csv:'x', recipe:{...envelope.recipe, token:'x'}}),envelope)
  assert.equal(storedGenerationReceipt('{bad'),null)
  assert.equal(generationReceipt({...envelope,recipe:{...envelope.recipe,target:'0'}}),null)
  const job={id:'demo-123456789abc',kind:'generate',status:'completed',config:{...envelope.recipe,dataset_id:'demo-a'}}
  assert.equal(matchesReceiptJob(job,envelope),true)
  assert.equal(matchesReceiptJob({...job,config:{...job.config,target:null}},envelope),false)
  assert.equal(matchesReceiptJob({...job,status:'failed'},envelope),false)
  assert.equal(matchesReceiptJob(null,envelope),false)
})

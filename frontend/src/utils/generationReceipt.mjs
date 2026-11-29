export const RECEIPT_KEY = 'studio-generation-receipt-v1'
const receiptId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const sourceId = value => typeof value === 'string' && /^demo-[0-9a-f]{12}$/.test(value)
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

export function receiptCapability(engine) {
  const cap = engine?.generation_receipts
  return engine?.engine === 'basic' && cap?.version === 1 && receiptId(cap.process) ? cap.process : ''
}

export function generationReceipt(candidate) {
  const { process, id, issued, recipe } = candidate || {}
  if (!receiptId(process) || !receiptId(id) || !int(issued, 1, Number.MAX_SAFE_INTEGER) || !recipe) return null
  const { discovery_id, count, seed, target, strength } = recipe
  if (!sourceId(discovery_id) || !int(count, 8, 512) || !int(seed, 0, 2147483647)
    || (target !== null && !int(target, 0, 2)) || typeof strength !== 'number' || strength < .01 || strength > .3
    || !Number.isFinite(strength)) return null
  return { process, id, issued, recipe: { discovery_id, count, seed, target, strength } }
}

export function newGenerationReceipt(process, recipe) {
  const bytes = globalThis.crypto?.getRandomValues?.(new Uint8Array(16))
  if (!bytes) return null
  return generationReceipt({ process, id: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''), issued: Date.now(), recipe })
}

export function storedGenerationReceipt(text) {
  try { return generationReceipt(JSON.parse(text)) } catch { return null }
}

export function matchesReceiptJob(job, receipt) {
  if (!sourceId(job?.id) || job?.kind !== 'generate' || job?.status !== 'completed' || !receipt?.recipe) return false
  return Object.entries(receipt.recipe).every(([key, value]) => job.config?.[key] === value)
}

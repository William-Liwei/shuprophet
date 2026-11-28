export async function isZip(blob) {
  if (!blob || typeof blob.slice !== 'function' || blob.size < 4) return false
  const tag = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  return tag[0] === 0x50 && tag[1] === 0x4b &&
    ((tag[2] === 3 && tag[3] === 4) || (tag[2] === 5 && tag[3] === 6) || (tag[2] === 7 && tag[3] === 8))
}
export function exportFilename(id) {
  const safe = String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40)
  return 'shuprophet-' + (safe || 'experiment') + '.zip'
}
export function saveDownload(data, name) {
  const url = URL.createObjectURL(data), link = document.createElement('a')
  link.href = url; link.download = name; link.hidden = true
  document.body.append(link)
  try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000) }
}

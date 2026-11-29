const MAX_BYTES = 10 * 1024 * 1024

// Inspect record boundaries without treating quoted commas or embedded newlines as delimiters.
function firstRecords(text, limit = 3) {
  const records = []
  let quoted = false, record = '', tabs = 0, semicolons = 0, commas = 0
  for (let i = 0; i <= text.length && records.length < limit; i++) {
    const ch = text[i]
    if (ch === '"') {
      record += ch
      if (quoted && text[i + 1] === '"') { record += '"'; i++ }
      else quoted = !quoted
    } else if (ch === undefined || (!quoted && (ch === '\n' || ch === '\r'))) {
      if (record.trim()) records.push({ record, tabs, semicolons, commas })
      record = ''; tabs = 0; semicolons = 0; commas = 0
      if (ch === '\r' && text[i + 1] === '\n') i++
    } else {
      record += ch
      if (!quoted) {
        if (ch === '\t') tabs++
        if (ch === ';') semicolons++
        if (ch === ',') commas++
      }
    }
  }
  return records
}

export async function checkDatasetCsv(file, maxBytes = MAX_BYTES) {
  if (!file || typeof file.name !== 'string' || !/\.csv$/i.test(file.name)) return { error: '请选择以 .csv 结尾的文件。' }
  if (!file.size) return { error: '这个文件为空。请上传包含表头和数据行的 CSV。' }
  const limit = Number.isSafeInteger(maxBytes) && maxBytes > 0 ? Math.min(MAX_BYTES,maxBytes) : MAX_BYTES
  if (file.size > limit) return { error: `文件超过 ${limit / 1024 / 1024} MB。请缩小时间范围或减少数据行后重试。` }
  let buffer
  try { buffer = await file.arrayBuffer() } catch { return { error: '无法读取这个文件。请重新选择文件后重试。' } }
  let text
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { return { error: '文件不是有效的 UTF-8。请重新导出为「CSV UTF-8」后重试。' } }
  if (text.includes('\0')) return { error: '文件包含二进制内容或使用了 UTF-16。请重新导出为「CSV UTF-8」。' }
  const rows = firstRecords(text)
  if (rows.length < 2) return { error: '未找到数据行。请确认文件包含一行表头及至少一行数据。' }
  const [header, row] = rows
  if (!header.commas && !row.commas && ((header.tabs && header.tabs === row.tabs) || (header.semicolons && header.semicolons === row.semicolons))) {
    return { error: '文件似乎用了制表符或分号。请将列分隔符改为英文逗号后重试。', code: 'alternate-delimiter' }
  }
  return { ok: true }
}

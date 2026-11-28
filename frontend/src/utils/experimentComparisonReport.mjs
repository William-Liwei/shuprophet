import { isJobId } from './studioLineage.mjs'

const controls = new Map([
  ['target','覆盖目标'], ['count','请求窗口数'], ['seed','随机种子'], ['strength','变化幅度'],
])
const metrics = new Map([
  ['wasserstein_mean','分布差异（Wasserstein）'], ['acf_mae','时间依赖差异（MAE）'],
  ['spectral_js_distance','频谱差异（JS）'], ['coverage.ratio','训练模式覆盖率'], ['utility.augmented_mae','混合训练预测误差（MAE）'],
])
const caveats = [
  '本文件只记录两个已完成实验的对照；不代表统计显著、预测改善或隐私安全。',
  '差值 B − A 只在来源、分析变量和方法有足够证据时显示；缺失项不补零。',
  '下游预测误差仅并列展示，因为历史记录未保留足够的预测器设置。',
]
const engineName = engine => ['鼠先知引擎-基础版','鼠先知引擎-私有版'].includes(engine?.name) ? engine.name : '引擎标签未附带'
const metricValue = value => Number.isFinite(value) ? +value.toPrecision(12) : null

export function portableComparison(comparison, left, right) {
  if (!comparison || comparison.error || !isJobId(left) || !isJobId(right) || left === right ||
    !isJobId(comparison.sourceId) || !Array.isArray(comparison.fields) || !Array.isArray(comparison.metrics)) return null
  return {
    format: 'shuprophet-generation-comparison-v1',
    left, right,
    discovery_id: comparison.sourceId,
    dataset_id: isJobId(comparison.datasetId) ? comparison.datasetId : null,
    engines: { a: engineName(comparison.leftEngine), b: engineName(comparison.rightEngine) },
    settings: comparison.fields.filter(row => controls.has(row.key)).map(row => ({
      key: row.key, aRecorded: Boolean(row.aValid), bRecorded: Boolean(row.bValid),
      a: row.aValid ? metricValue(row.a) : null, b: row.bValid ? metricValue(row.b) : null,
    })),
    metrics: comparison.metrics.filter(row => metrics.has(row.key)).map(row => ({
      key: row.key, a: metricValue(row.a), b: metricValue(row.b),
      delta: comparison.deltas && row.key !== 'utility.augmented_mae' && Number.isFinite(row.a) && Number.isFinite(row.b)
        ? metricValue(row.delta) : null,
    })),
    caveats: [...caveats],
  }
}
const formatNumber = value => Math.abs(value) > 0 && Math.abs(value) < 1e-7
  ? value.toExponential(4) : new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 7 }).format(Object.is(value, -0) ? 0 : value)
const settingText = (row, side) => row[side + 'Recorded']
  ? row.key === 'target' ? row[side] === null ? '整体分布' : `模式 ID ${row[side]}` : formatNumber(row[side])
  : '未提供'
const metricText = (row, side) => {
  const value = row[side]
  if (value === null) return side === 'delta' ? '不计算' : '未提供'
  const isRatio = row.key === 'coverage.ratio'
  return (side === 'delta' && value > 0 ? '+' : '') + formatNumber(isRatio ? value * 100 : value) +
    (isRatio ? side === 'delta' ? ' 个百分点' : '%' : '')
}
const settingRows = report => report.settings.map(row => [controls.get(row.key), settingText(row, 'a'), settingText(row, 'b')])
const metricRows = report => report.metrics.map(row => [metrics.get(row.key), metricText(row,'a'), metricText(row,'b'), metricText(row,'delta')])
const identities = report => [
  ['基线 A',report.left], ['对照 B',report.right], ['来源结构实验',report.discovery_id], ['数据集编号',report.dataset_id || '未附带'],
  ['A 引擎', report.engines.a], ['B 引擎', report.engines.b],
]
export function comparisonText(report) {
  const table = (headers, rows) => [
    '| ' + headers.join(' | ') + ' |',
    '| ' + headers.map(() => '---').join(' | ') + ' |',
    ...rows.map(row => '| ' + row.join(' | ') + ' |'),
  ].join('\n')
  return [
    '# 鼠先知生成实验对照',
    ...identities(report).map(([key,value]) => `- ${key}：${value}`),
    '', '## 生成配方', table(['记录设置','A','B'], settingRows(report)),
    '', '## 实验报告指标', table(['指标','A','B','B − A'], metricRows(report)),
    '', ...report.caveats.map(note => `- ${note}`), '',
  ].join('\n')
}
const esc = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
export function comparisonHtml(report) {
  const table = (heads, rows) => '<table><thead><tr>' + heads.map(h => `<th scope="col">${esc(h)}</th>`).join('') +
    '</tr></thead><tbody>' + rows.map(row => `<tr><th scope="row">${esc(row[0])}</th>${row.slice(1).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') + '</tbody></table>'
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>鼠先知生成实验对照</title><style>
  body{font:16px/1.65 system-ui,sans-serif;color:#1d342a;background:#f3f8f5;margin:0;padding:20px}
  main{max-width:60rem;margin:auto;background:white;padding:clamp(16px,4vw,44px);border-radius:12px;}
  h1,h2{line-height:1.15}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 12px}
  dt{font-weight:bold}dd{margin:0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;text-align:left}
  th,td{padding:8px;border-bottom:1px solid #cedbd2;vertical-align:top;overflow-wrap:anywhere}
  li{margin:8px 0} @media(print){body,main{background:white;padding:0}}
  </style></head><body><main><h1>鼠先知生成实验对照</h1>
  <dl>${identities(report).map(([key,value]) => `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
  <h2>生成配方</h2>${table(['记录设置','A','B'],settingRows(report))}
  <h2>实验报告指标</h2>${table(['指标','A','B','B − A'],metricRows(report))}
  <h2>阅读边界</h2><ul>${report.caveats.map(note => `<li>${esc(note)}</li>`).join('')}</ul>
  </main></body></html>`
}

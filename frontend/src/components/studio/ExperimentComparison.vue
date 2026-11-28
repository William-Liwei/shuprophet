<template>
  <section class="s-panel s-comparison" ref="panel" tabindex="-1" aria-label="生成实验对照">
    <div class="s-section-heading">
      <div>
        <p class="s-eyebrow">CONTROLLED COMPARISON</p>
        <h2>生成实验对照</h2>
      </div>
      <RouterLink class="s-button small" :to="{ name: 'experiments', query: withoutComparison() }">关闭对照</RouterLink>
    </div>
    <p class="s-muted">比较同一结构实验的两次生成。可以选近期记录，也可以填完整编号找回归档实验。</p>
    <form class="pair-entry" @submit.prevent="apply">
      <label class="s-field">基线实验 A
        <input v-model.trim="leftDraft" list="comparison-recent-runs" maxlength="128" placeholder="选择或输入完整编号" autocomplete="off" />
        <datalist id="comparison-recent-runs"><option v-for="job in recent" :key="job.id" :value="job.id" /></datalist>
      </label>
      <label class="s-field">对照实验 B
        <input v-model.trim="rightDraft" list="comparison-same-source" maxlength="128" placeholder="选择同源实验或输入编号" autocomplete="off" />
        <datalist id="comparison-same-source"><option v-for="job in candidates" :key="job.id" :value="job.id" /></datalist>
      </label>
      <button class="s-button primary" :disabled="!validDraft || !studio.connected" type="submit">查看对照</button>
    </form>
    <div v-if="pairReady" class="s-actions pair-tools">
      <button class="s-button small" type="button" @click="swap">交换 A / B</button>
      <button class="s-button small" type="button" @click="copyLink">复制对照链接</button>
      <span v-if="copyStatus" class="s-muted" role="status">{{ copyStatus }}</span>
    </div>
    <p v-if="state.error" role="status">{{ state.error }}</p>
    <p v-else-if="!studio.connected" role="status">连接当前工作区后读取实验，链接不会共享访问权限。</p>
    <p v-else-if="loading" role="status">正在按编号读取实验和来源…</p>
    <p v-else-if="pairError" role="status">{{ pairError }}</p>
    <p v-else-if="comparison?.error" role="status">{{ comparison.error }}</p>
    <p v-else-if="!comparison" class="s-muted">填入两个不同的生成实验编号，或在实验详情将记录加入对照。</p>
    <template v-else>
      <div class="s-info-note source-note">
        <div>
          <strong>共用来源结构实验</strong>
          <RouterLink :to="sourceRoute(comparison.sourceId)"><code>{{ comparison.sourceId }}</code></RouterLink>
          <p v-if="comparison.datasetId">数据集：{{ datasetLabel }}</p>
          <p v-if="!comparison.sourceRecorded" class="s-muted">原结构记录不可用；这里只核对可见的实验归属。</p>
        </div>
      </div>
      <div class="pair-records">
        <div v-for="(job, index) in pair" :key="job.id">
          <span class="s-eyebrow">{{ index === 0 ? 'A / 基线' : 'B / 对照' }}</span>
          <RouterLink :to="sourceRoute(job.id)"><code>{{ job.id }}</code></RouterLink>
          <small>{{ index === 0 ? comparison.leftEngine.name : comparison.rightEngine.name }}</small>
          <small>{{ (index === 0 ? comparison.leftColumns : comparison.rightColumns)?.join(' · ') || '分析变量未记录' }}</small>
          <RouterLink class="s-button small" :to="{ path: '/evaluate', query: { job: job.id } }">查看 {{ index === 0 ? 'A' : 'B' }} 的质量报告</RouterLink>
        </div>
      </div>
      <p class="s-muted control-note">{{ controlNote }}</p>
      <div class="s-table-wrap">
        <table class="s-table compare-table">
          <caption>生成配方</caption>
          <thead><tr><th scope="col">记录项目</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
          <tbody>
            <tr v-for="field in comparison.fields" :key="field.key" :class="{ changed: field.changed }">
              <th scope="row">{{ field.label }}<small v-if="field.changed">不同</small></th>
              <td>{{ recipeValue(field, 'a') }}</td><td>{{ recipeValue(field, 'b') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="comparison.reasons.length" class="s-muted delta-note" role="status">仅并列展示，不计算差值：{{ comparison.reasons.join(' ') }}</p>
      <div class="s-table-wrap">
        <table class="s-table compare-table">
          <caption>报告指标</caption>
          <thead><tr><th scope="col">报告指标</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>
          <tbody>
            <tr v-for="field in comparison.metrics" :key="field.key">
              <th scope="row">{{ field.label }}<small>{{ field.hint }}</small></th>
              <td>{{ metricValue(field, 'a') }}</td><td>{{ metricValue(field, 'b') }}</td><td>{{ metricValue(field, 'delta') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="s-muted compare-caution">差值只描述本次结果，不代表统计显著或总体质量。不用缺失指标补零；历史下游报告未保存足够的预测器配方，因此预测误差不计算差值。</p>
      <details v-if="snapshot" class="comparison-record">
        <summary>保存对照证据</summary>
        <p class="s-muted">保留这两次实验的编号、已记录参数、指标和阅读边界。不包含原始窗口、令牌或服务配置；分享前请确认可以公开实验编号和结果。</p>
        <div class="s-actions">
          <button class="s-button small" type="button" @click="saveEvidence('html')">下载离线对照报告</button>
          <button class="s-button small" type="button" @click="saveEvidence('json')">下载对照 JSON</button>
          <button class="s-button small" type="button" @click="copyEvidence">复制对照摘要</button>
          <span v-if="evidenceNotice" class="s-muted" role="status">{{ evidenceNotice }}</span>
        </div>
        <details><summary>查看要复制的内容</summary>
          <label class="s-field">对照摘要预览<textarea :value="evidenceText" rows="9" readonly @focus="$event.target.select()" /></label>
        </details>
      </details>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStudioStore } from '../../stores/studio'
import { isJobId } from '../../utils/studioLineage.mjs'
import { comparisonCandidates, comparisonKeys, comparisonQuery, generationComparison } from '../../utils/experimentComparison.mjs'
import { comparisonHtml, comparisonText, portableComparison } from '../../utils/experimentComparisonReport.mjs'

const studio = useStudioStore(), route = useRoute(), router = useRouter()
const panel = ref(null), localRecords = ref({}), loading = ref(false), pairError = ref(''), copyStatus = ref('')
const leftDraft = ref(''), rightDraft = ref(''), evidenceNotice = ref('')
const state = computed(() => comparisonQuery(route.query))
let controller
const withoutComparison = () => Object.fromEntries(Object.entries(route.query).filter(([key]) => !comparisonKeys.includes(key)))
const sourceRoute = job => ({ name: 'experiments', query: { ...route.query, job } })
const knownJob = id => studio.jobs.find(job => job.id === id)
const jobAt = id => id && (knownJob(id) || (Object.hasOwn(localRecords.value, id) ? localRecords.value[id] : null))
const pair = computed(() => studio.connected ? [jobAt(state.value.left), jobAt(state.value.right)] : [null, null])
const pairReady = computed(() => Boolean(state.value.left && state.value.right && !state.value.error))
const sourceId = computed(() => {
  const [a, b] = pair.value, id = a?.config?.discovery_id
  return isJobId(id) && id === b?.config?.discovery_id ? id : ''
})
const comparison = computed(() => pairReady.value && pair.value.every(Boolean)
  ? generationComparison(...pair.value, jobAt(sourceId.value)) : null)
const snapshot = computed(() => portableComparison(comparison.value, state.value.left, state.value.right))
const evidenceText = computed(() => snapshot.value ? comparisonText(snapshot.value) : '')
const datasetLabel = computed(() => studio.datasets.find(row => row.id === comparison.value?.datasetId)?.name || comparison.value?.datasetId)
const recent = computed(() => studio.jobs.filter(job => job.kind === 'generate' && job.status === 'completed' && isJobId(job.id)))
const candidates = computed(() => comparisonCandidates(recent.value, jobAt(leftDraft.value)))
const validDraft = computed(() => isJobId(leftDraft.value) && isJobId(rightDraft.value) && leftDraft.value !== rightDraft.value)
const controlNote = computed(() => {
  const result = comparison.value
  if (!result?.completeControls) return '至少一项生成参数未记录，不能将差异归因于单一设置。'
  if (result.changed.length === 0) return '两次记录的目标、窗口数、种子和变化幅度相同。'
  if (result.changed.length === 1) return `仅一项已记录的设置不同：${result.changed[0].label}。需要重复试跑，不能据此判定收益。`
  return `已记录的不同设置：${result.changed.map(item => item.label).join('、')}。无法隔离单项影响。`
})
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 7 })
function recipeValue(field, side) {
  if (!field[side + 'Valid']) return '未提供'
  const value = field[side]
  if (field.key === 'target') return value === null ? '整体分布' : `模式 ID ${value}`
  return number.format(value)
}
function metricValue(field, side) {
  const value = field[side]
  if (value === null) return side === 'delta' ? '不计算' : '未提供'
  if (side === 'delta') return (value > 0 ? '+' : '') + number.format(field.percent ? value * 100 : value) + (field.percent ? ' 个百分点' : '')
  return number.format(field.percent ? value * 100 : value) + (field.percent ? '%' : '')
}
function setPair(left, right) {
  return router.push({ name: 'experiments', query: { ...withoutComparison(), compareA: left, compareB: right } })
}
function apply() { if (validDraft.value) setPair(leftDraft.value, rightDraft.value) }
function swap() { if (pairReady.value) setPair(state.value.right, state.value.left) }
let copySeq = 0
async function copyLink() {
  if (!pairReady.value) return
  const seq = ++copySeq
  try {
    const href = router.resolve({ name: 'experiments', query: { compareA: state.value.left, compareB: state.value.right } }).href
    await navigator.clipboard.writeText(new URL(href, window.location.origin).href)
    if (seq === copySeq) copyStatus.value = '对照链接已复制；收件人仍需当前工作区权限。'
  } catch {
    if (seq === copySeq) copyStatus.value = '无法写入剪贴板，可从地址栏复制链接。'
  }
}
let evidenceSeq = 0
function saveEvidence(format) {
  const record = snapshot.value
  if (!record) return
  const isHtml = format === 'html'
  const blob = new Blob([isHtml ? comparisonHtml(record) : JSON.stringify(record, null, 2) + '\n'],
    { type: isHtml ? 'text/html;charset=utf-8' : 'application/json' })
  const url = URL.createObjectURL(blob), anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `shuprophet-${record.left.slice(0,36)}-vs-${record.right.slice(0,36)}.${format}`
  document.body.append(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
async function copyEvidence() {
  if (!snapshot.value) return
  const seq = ++evidenceSeq
  try {
    await navigator.clipboard.writeText(evidenceText.value)
    if (seq === evidenceSeq) evidenceNotice.value = '可复制摘要已保存到剪贴板。'
  } catch {
    if (seq === evidenceSeq) evidenceNotice.value = '无法自动复制；展开下方预览手动选择内容。'
  }
}
watch([() => state.value.left, () => state.value.right, () => state.value.error], ([left, right], previous) => {
  leftDraft.value = left; rightDraft.value = right
  copySeq++; copyStatus.value = ''; evidenceSeq++; evidenceNotice.value = ''
  if (previous && (left || right)) nextTick(() => panel.value?.focus({ preventScroll: true }))
}, { immediate: true })
watch([() => state.value.left, () => state.value.right, () => state.value.error, () => studio.connected, () => studio.workspaceEpoch],
  async ([left, right, error, connected]) => {
    controller?.abort()
    localRecords.value = {}; pairError.value = ''; loading.value = false
    if (!connected || error || !left) return
    const request = new AbortController()
    controller = request
    const get = id => knownJob(id) || studio.loadJob(id, { signal: request.signal })
    loading.value = true
    try {
      const [a, b] = await Promise.all([get(left), right ? get(right) : Promise.resolve(null)])
      if (request.signal.aborted) return
      if (!a || (right && !b)) { pairError.value = '找不到链接中的实验，或当前工作区无权限；不会用其他记录代替。'; return }
      const records = { [left]: a }
      if (b) records[right] = b
      localRecords.value = records
      const root = a.config?.discovery_id
      if (b && isJobId(root) && b.config?.discovery_id === root) {
        try {
          const upstream = await get(root)
          if (!request.signal.aborted && upstream) localRecords.value = { ...records, [root]: upstream }
        } catch { /* optional exact lineage details do not replace either pinned run */ }
      }
    } catch {
      if (!request.signal.aborted) pairError.value = '暂时无法读取指定实验。刷新或核对工作区后再试。'
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }, { immediate: true })
onBeforeUnmount(() => { controller?.abort(); copySeq++; evidenceSeq++ })
defineExpose({ focus: () => panel.value?.focus() })
</script>

<style scoped>
.pair-entry{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:10px;align-items:end}
.pair-entry .s-field{margin:0}.pair-tools{margin:12px 0 0}.source-note{margin:16px 0}
.source-note div{min-width:0;display:grid;gap:4px}.source-note p{margin:0}
.pair-records{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0}
.pair-records div{min-width:0;display:grid;justify-items:start;align-content:start;gap:5px;padding:12px;background:#f3f8f3;border-radius:8px}
code{overflow-wrap:anywhere}.control-note,.delta-note,.compare-caution{margin:14px 0}
.comparison-record{margin-top:18px;padding-top:12px;border-top:1px solid #dce7df}
.comparison-record summary{font-weight:700}
.comparison-record textarea{width:100%;font:inherit;resize:vertical}
.compare-caution{margin-bottom:0}.compare-table caption{text-align:start;font-weight:700;padding:10px}
.compare-table th small{display:block;color:#4f6355;font-weight:400}
.compare-table td,.compare-table th{padding:8px;font-variant-numeric:tabular-nums}
.compare-table .changed th{color:#1f5a44}.compare-table .changed th small{font-weight:700}
@media(max-width:690px){.pair-entry{grid-template-columns:1fr 1fr}.pair-entry button{grid-column:1/-1;justify-self:start}}
@media(max-width:400px){.pair-entry{grid-template-columns:1fr}}
</style>

<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">03 / EVALUATE</p><h1>让每一份合成数据，有据可依。</h1><p>用独立留出数据检验分布、结构与下游效用，把结果变成可审查的交付物。</p></div><button v-if="exportable" class="s-button primary" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '导出数据与报告' }}</button></div>
    <JobStatus :job="job" />
    <div v-if="!report" class="s-panel s-empty"><el-icon><CircleCheck /></el-icon><h3>{{ emptyTitle }}</h3><p>{{ emptyText }}</p><div class="s-actions"><RouterLink v-if="selection.pinned" class="s-button" :to="{ path: '/evaluate' }">查看当前实验</RouterLink><RouterLink class="s-button primary" to="/generate">前往数据生成 →</RouterLink></div></div>
    <template v-else><div class="s-panel s-report-header"><div><span class="s-eyebrow">DATA QUALITY REPORT</span><h2>{{ source?.dataset?.name || '源数据集名称不可用' }}</h2><p>实验 {{ job.id.slice(0, 8) }} · {{ date(job.created) }} · {{ engineName }}</p></div><label class="s-field">生成实验<select :value="job.id" @change="chooseJob($event.target.value)"><option v-for="job in selectable" :key="job.id" :value="job.id">{{ job.id.slice(0, 8) }} · {{ displayCount(job.config?.count, number) }} 个请求窗口 · {{ date(job.created) }}</option></select></label></div>
    <section class="s-panel">
      <div class="s-section-heading"><div><span class="s-eyebrow">EXPERIMENT PROVENANCE</span><h3>这份报告比较了什么？</h3></div><span class="s-pill"><el-icon><Lock /></el-icon> {{ splitName }}</span></div>
      <div class="s-key-values">
        <div><span>生成任务采用的结构实验</span><strong>{{ source?.discoveryId?.slice(0, 8) || '未提供' }}</strong></div>
        <div><span>训练 / 留出窗口</span><strong>{{ displayCount(source?.train, number) }} / {{ displayCount(source?.holdout, number) }}</strong></div>
        <div v-if="source?.recipeConfig"><span>窗口长度 / 步长</span><strong>{{ displayCount(source.recipeConfig.window, number) }} / {{ displayCount(source.recipeConfig.stride, number) }}</strong></div>
        <div v-if="split"><span>训练 / 留出行数</span><strong>{{ displayCount(split.train_rows, number) }} / {{ displayCount(split.holdout_rows, number) }}</strong></div>
        <div v-if="basic && result.frequency"><span>采样间隔</span><strong>{{ result.frequency }}</strong></div>
        <div><span>覆盖目标</span><strong>{{ targetName }}</strong></div>
        <div v-if="source?.dataset?.source"><span>源数据类型</span><strong>{{ ['user_upload','upload'].includes(source.dataset.source) ? '用户上传' : source.dataset.source === 'demo' ? '模拟示例' : source.dataset.source }}</strong></div>
      </div>
      <p class="s-chart-note">留出区间不参与结构发现或生成。留出窗口和合成窗口均不可拼接为连续时间线。</p>
      <p v-if="source?.discoveryId && !source.discovery && !source.embedded" class="s-chart-note">当前记录未提供该历史结构实验的窗口数，未使用其他结构实验的统计代替。</p>
      <p v-if="source?.dataset?.source === 'demo'" class="s-chart-note">留出数据来自该源数据集；内置模拟示例的结果不是外部真实场景的表现。</p>
    </section>
    <nav id="quality-navigation" tabindex="-1" class="s-panel evidence-navigation" aria-label="质量报告证据导航">
      <div class="s-section-heading"><h2>按证据查看报告</h2><span class="s-muted">仅表示报告中有哪些证据，不是质量分</span></div>
      <p class="s-muted">链接固定到本次实验和当前变量，不授予任何额外访问权限。</p>
      <ul><li v-for="item in evidenceNav" :key="item.id">
        <RouterLink :to="sectionLocation(item.id)" :aria-current="route.hash==='#'+item.id ? 'location' : undefined">
          <strong>{{ item.label }}</strong><small>{{ item.description }}</small>
        </RouterLink>
      </li></ul>
    </nav>
    <section class="s-metric-grid"><article v-for="metric in metrics" :key="metric.name" class="s-panel s-metric"><span>{{ metric.name }}</span><strong>{{ metric.value }}</strong><small>{{ metric.help }}</small></article></section>
    <section id="quality-coordinates" tabindex="-1" class="anchor-section" aria-labelledby="quality-coordinates-heading">
      <div class="s-section-heading"><h2 id="quality-coordinates-heading">分布与时间结构</h2><label v-if="columns.length" class="s-inline-field">评估变量<select v-model.number="channel" @change="chooseEvidenceChannel($event.target.value)"><option v-for="item in columns" :key="item.index" :value="item.index">{{ item.name }}</option></select></label></div>
      <p v-if="channelNotice" class="s-muted" role="status">此链接指定的变量未记录或无效，请核对后选择。实验编号保持不变。</p>
      <QualityCoordinatePanels :evaluation="report" :channel="activeChannel" :basic="basic" :window-length="source?.recipeConfig?.window" />
    </section>
    <RouterLink v-if="activeEvidenceSection==='quality-coordinates'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <ModeCoveragePanel id="quality-coverage" tabindex="-1" class="anchor-section" :evidence="report.coverage" :basic="basic" :target="typeof source?.target==='number' ? source.target : undefined"
      :clusters="source?.discovery?.result?.clusters" :train="source?.train" :holdout="source?.holdout" :synthetic="basic ? job.config?.count : undefined" />
    <RouterLink v-if="activeEvidenceSection==='quality-coverage'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <ForecastEvidencePanel id="quality-forecast" tabindex="-1" class="anchor-section" :utility="report.utility" :basic="basic" />
    <RouterLink v-if="activeEvidenceSection==='quality-forecast'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <div class="s-two-col"><section id="quality-copying" tabindex="-1" class="s-panel anchor-section"><span class="s-eyebrow">PRIVACY & ORIGINALITY</span><h2>检查复制风险</h2><div class="s-key-values"><div><span>{{ basic ? '与训练窗口完全相同（四位小数）' : '近乎相同的训练窗口' }}</span><strong>{{ measure(report.privacy?.exact_duplicate_rate, percent, 0, 1) }}</strong></div><div><span>更接近训练数据的窗口</span><strong>{{ measure(report.privacy?.close_to_train_rate, percent, 0, 1) }}</strong></div><div><span>最近训练邻居距离中位数</span><strong>{{ measure(report.privacy?.nearest_train_rms_median, number) }}</strong></div><div><span>成员推断评估</span><strong class="s-amber">未评估</strong></div><div><span>隐私认证</span><strong class="s-amber">未提供</strong></div></div><p class="s-chart-note">近邻距离仅用于诊断，不构成匿名性、差分隐私或数据安全的证明。</p></section><section class="s-panel s-export-panel"><span class="s-eyebrow">TAKE YOUR EVIDENCE WITH YOU</span><h2>数据与证据，一起交付。</h2><p>下载包含生成窗口、质量报告和实验清单的数据包，继续你的建模与验证工作。</p><p v-if="basic" class="s-chart-note">ZIP 不会带走界面中的原始留出曲线；合成数据和汇总统计仍可能反映源数据，分享前请检查。</p><div class="s-file-row"><el-icon><Document /></el-icon><span>synthetic.csv<small>独立窗口与变量值</small></span><span>CSV</span></div><div class="s-file-row"><el-icon><DocumentChecked /></el-icon><span>report.html / report.json<small>可阅读、可处理的质量报告</small></span><span>REPORT</span></div><div class="s-file-row"><el-icon><Tickets /></el-icon><span>manifest.json<small>来源、实验配置与内容校验值</small></span><span>PROVENANCE</span></div><button class="s-button primary full" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '下载完整数据包' }}</button></section></div>
    <RouterLink v-if="activeEvidenceSection==='quality-copying'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <details class="s-panel s-report-notes"><summary>评估解释与使用边界</summary><ul><li v-for="note in warnings" :key="note">{{ note }}</li><li>目标模式扩充与整体分布匹配是不同目标，请结合所选生成目的解读指标。</li><li>没有单一的“可信分数”。请综合质量、效用和具体领域要求审查。</li></ul></details></template>
  </div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Download, CircleCheck, Lock, Document, DocumentChecked, Tickets } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import QualityCoordinatePanels from '../../components/studio/QualityCoordinatePanels.vue'
import ModeCoveragePanel from '../../components/studio/ModeCoveragePanel.vue'
import ForecastEvidencePanel from '../../components/studio/ForecastEvidencePanel.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import { number, percent, date } from '../../components/studio/chartOptions'
import { channelOf, columnsOf, displayCount, generationProvenance, measure, record, reviewSelection } from '../../components/studio/experimentEvidence.mjs'
const studio = useStudioStore(), router = useRouter(), route = useRoute(), channel = ref(0), exporting = ref('')
import { isJobId, jobDatasetId } from '../../utils/studioLineage.mjs'
import { coverageDiagnostic } from '../../utils/coverageDiagnostic.mjs'
import { exactEvidenceChannel, qualityEvidenceNavigation, qualityHash } from '../../utils/qualityEvidenceNavigation.mjs'
const loadingExact = ref(false)
let exactRequest
const selection = computed(() => reviewSelection(route.query.job, studio.jobs, studio.generation))
const job = computed(() => selection.value.job)
const result = computed(() => job.value?.status === 'completed' ? record(job.value.result) : null)
const report = computed(() => record(result.value?.evaluation))
const source = computed(() => generationProvenance(job.value, studio.jobs, studio.datasets))
const basic = computed(() => job.value?.engine === '鼠先知引擎-基础版' || result.value?.method === 'basic-resample-noise-v1')
const engineName = computed(() => basic.value ? '鼠先知引擎-基础版' : job.value?.engine === '鼠先知引擎-私有版' || job.value?.engine === 'private' ? '鼠先知引擎-私有版' : '未记录引擎版本')
const split = computed(() => record(result.value?.split))
const splitName = computed(() => ({ ascending: '已验证时间升序', generated: '内置示例顺序', absent: '原始行序留出', unverified: '原始行序留出' })[split.value?.order] || '留出评估')
const selectable = computed(() => studio.jobs.filter(x => x.kind === 'generate' && x.status === 'completed' &&
  jobDatasetId(x, studio.jobs) === (jobDatasetId(job.value, studio.jobs) || studio.selectedId)))
const exportable = computed(() => job.value?.status === 'completed' && typeof job.value.id === 'string')
const emptyTitle = computed(() => (studio.loading || loadingExact.value) ? '正在加载实验记录' : selection.value.pinned && !job.value ? '找不到此生成实验' :
  exportable.value ? '此实验未提供可显示的评估报告' : '等待一份可检验的生成实验')
const emptyText = computed(() => (studio.loading || loadingExact.value) ? '加载完成后会核对链接中的实验。' : selection.value.pinned && !job.value ?
  '当前工作区未列出此实验。可能是链接失效、历史记录超出列表范围，或实验不属于此工作区。' :
  exportable.value ? '不会用其他报告代替；可以按实验编号尝试导出原始数据包。' : '完成数据生成后，评估结果会在这里显示。')
watch([() => route.query.job, () => studio.connected, () => studio.workspaceEpoch], async ([id, connected]) => {
  exactRequest?.abort()
  loadingExact.value = false
  if (!connected || !isJobId(id)) return
  const ctrl = new AbortController()
  exactRequest = ctrl
  const known = studio.jobs.find(row => row.id === id)
  const source = row => row?.kind === 'generate' && isJobId(row.config.discovery_id) ? row.config.discovery_id : ''
  if (known && (!source(known) || studio.jobs.some(row => row.id === source(known) && row.kind === 'discover'))) return
  loadingExact.value = true
  try {
    const result = known || await studio.loadJob(id, { signal: ctrl.signal })
    const from = source(result)
    if (from && !ctrl.signal.aborted && !studio.jobs.some(row => row.id === from && row.kind === 'discover')) {
      await studio.loadJob(from, { signal: ctrl.signal })
    }
  } catch { /* Never substitute a different report when the exact link cannot be read. */ }
  finally { if (!ctrl.signal.aborted) loadingExact.value = false }
}, { immediate: true })
onBeforeUnmount(() => { exactRequest?.abort(); focusRequest++ })
function chooseJob(id) {
  if (selectable.value.some(item => item.id === id)) router.replace({ query: { ...route.query, job: id } })
}
async function downloadReport() {
  if (!exportable.value || exporting.value) return
  const id = job.value.id
  exporting.value = id
  try { await studio.download(id) } finally { exporting.value = '' }
}
const targetName = computed(() => {
  const p = source.value
  if (p?.target === 'all') return '整体分布'
  if (typeof p?.target !== 'number') return '未提供'
  return p.cluster?.name || `模式 ID ${p.target}`
})
const columns = computed(() => columnsOf(result.value))
const channelNotice = ref(false)
watch([() => job.value?.id, () => route.query.channel, columns], ([id, query, items], previous) => {
  const exact = exactEvidenceChannel(query, items)
  const changed = !previous || id !== previous[0] || query !== previous[1]
  channel.value = exact ?? channelOf(items, changed ? 0 : channel.value) ?? 0
  channelNotice.value = query !== undefined && exact === null && items.length > 0
}, { immediate: true })
async function chooseEvidenceChannel(value) {
  const exact = exactEvidenceChannel(value, columns.value)
  if (exact === null || !job.value?.id) return
  channelNotice.value = false
  const y = window.scrollY, hash = route.hash, id = job.value.id
  await router.replace({ path: '/evaluate', hash, query: { ...route.query, job: id, channel: value } })
  await nextTick()
  if (route.path === '/evaluate' && route.hash === hash && route.query.job === id && route.query.channel === value)
    window.scrollTo(0, y)
}
const activeChannel = computed(() => channelOf(columns.value, channel.value))
const evidenceNav = computed(() => qualityEvidenceNavigation(report.value, activeChannel.value, {
  basic: basic.value, windowLength: source.value?.recipeConfig?.window,
}))
const activeEvidenceSection = computed(() => qualityHash(route.hash))
const sectionLocation = id => ({
  path: '/evaluate', query: { job: job.value?.id, ...(activeChannel.value===undefined ? {} : { channel: String(activeChannel.value) }) }, hash: `#${id}`,
})
let focusRequest = 0
watch([activeEvidenceSection, () => Boolean(report.value), () => job.value?.id], async ([id, ready]) => {
  const token = ++focusRequest
  if (!id || !ready) return
  await nextTick()
  if (token !== focusRequest) return
  const anchor = document.getElementById(id)
  anchor?.scrollIntoView({ block: 'start', behavior: 'instant' })
  anchor?.focus({ preventScroll: true })
}, { immediate: true, flush: 'post' })
const warnings = computed(() => Array.isArray(report.value?.warnings) ? report.value.warnings.filter(note => typeof note === 'string' && note.trim()) : [])
const coverageHeadline = computed(() => coverageDiagnostic(report.value?.coverage, { basic: basic.value }))
const metrics = computed(() => report.value ? [
  { name: '分布差异', value: measure(report.value.wasserstein_mean, number), help: 'Wasserstein · 越低越接近' },
  { name: '时间依赖差异', value: measure(report.value.acf_mae, number), help: '自相关 MAE · 越低越接近' },
  { name: '频谱差异', value: measure(report.value.spectral_js_distance, number, 0, 1), help: 'JS 距离 · 越低越接近' },
  { name: '模式覆盖率', value: coverageHeadline.value.reportedMismatch ? '待核对'
      : coverageHeadline.value.computed ? percent(coverageHeadline.value.computed.share) : measure(report.value.coverage?.ratio, percent, 0, 1),
    help: coverageHeadline.value.reportedMismatch ? '整体值与分组计数不一致'
      : coverageHeadline.value.computed ? `${coverageHeadline.value.computed.seen} / ${coverageHeadline.value.computed.eligible} 个训练模式 · 按分组计数`
        : `${displayCount(report.value.coverage?.generated_modes, number)} / ${displayCount(report.value.coverage?.training_modes, number)} 个训练模式 · 按报告` },
] : [])
</script>

<style scoped>
.evidence-navigation{margin:12px 0}.evidence-navigation ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:8px;margin:10px 0 0;padding:0;list-style:none}
.evidence-navigation a{display:grid;gap:4px;color:inherit;text-decoration:none;border:1px solid #d9e5dc;border-radius:8px;padding:10px;min-height:100%}
.evidence-navigation a:hover,.evidence-navigation a[aria-current]{background:#eef6ef}
.evidence-navigation small{color:#496452}.evidence-return{margin:10px 0}
.anchor-section,#quality-navigation{scroll-margin-top:16px}
</style>

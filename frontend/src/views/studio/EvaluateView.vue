<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">03 / EVALUATE</p><h1>让每一份合成数据，有据可依。</h1><p>用独立留出数据检验分布、结构与下游效用，把结果变成可审查的交付物。</p></div><button v-if="exportable" class="s-button primary" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '导出数据与报告' }}</button></div>
    <JobStatus :job="job" />
    <div v-if="!report" class="s-panel s-empty"><el-icon><CircleCheck /></el-icon><h3>{{ emptyTitle }}</h3><p>{{ emptyText }}</p><div class="s-actions"><RouterLink v-if="selection.pinned" class="s-button" :to="{ path: '/evaluate' }">查看当前实验</RouterLink><RouterLink class="s-button primary" to="/generate">前往数据生成 →</RouterLink></div></div>
    <template v-else><div class="s-panel s-report-header"><div><span class="s-eyebrow">DATA QUALITY REPORT</span><h2>{{ source?.dataset?.name || '源数据集名称不可用' }}</h2><p>实验 {{ job.id.slice(0, 8) }} · {{ date(job.created) }} · {{ job?.engine === '鼠先知引擎-基础版' || studio.capabilities?.engine === 'basic' ? '鼠先知引擎-基础版' : '鼠先知引擎-私有版' }}</p></div><label class="s-field">生成实验<select :value="job.id" @change="chooseJob($event.target.value)"><option v-for="job in selectable" :key="job.id" :value="job.id">{{ job.id.slice(0, 8) }} · {{ displayCount(job.config?.count, number) }} 个请求窗口 · {{ date(job.created) }}</option></select></label></div>
    <section class="s-panel">
      <div class="s-section-heading"><div><span class="s-eyebrow">EXPERIMENT PROVENANCE</span><h3>这份报告比较了什么？</h3></div><span class="s-pill"><el-icon><Lock /></el-icon> 时间留出评估</span></div>
      <div class="s-key-values">
        <div><span>生成任务采用的结构实验</span><strong>{{ source?.discoveryId?.slice(0, 8) || '未提供' }}</strong></div>
        <div><span>训练 / 留出窗口</span><strong>{{ displayCount(source?.train, number) }} / {{ displayCount(source?.holdout, number) }}</strong></div>
        <div><span>覆盖目标</span><strong>{{ targetName }}</strong></div>
        <div v-if="source?.dataset?.source"><span>源数据类型</span><strong>{{ source.dataset.source === 'user_upload' ? '用户上传' : source.dataset.source === 'demo' ? '模拟示例' : source.dataset.source }}</strong></div>
      </div>
      <p class="s-chart-note">留出区间不参与结构发现或生成；比较使用训练数据的归一化尺度。留出窗口和合成窗口均不可拼接为连续时间线。</p>
      <p v-if="source?.discoveryId && !source.discovery" class="s-chart-note">当前记录未提供该历史结构实验的窗口数，未使用其他结构实验的统计代替。</p>
      <p v-if="source?.dataset?.source && source.dataset.source !== 'user_upload'" class="s-chart-note">留出数据来自该源数据集；内置模拟示例的结果不是外部真实场景的表现。</p>
    </section>
    <section class="s-metric-grid"><article v-for="metric in metrics" :key="metric.name" class="s-panel s-metric"><span>{{ metric.name }}</span><strong>{{ metric.value }}</strong><small>{{ metric.help }}</small></article></section>
    <div class="s-section-heading"><h2>分布与时间结构</h2><label v-if="columns.length" class="s-inline-field">评估变量<select v-model.number="channel"><option v-for="item in columns" :key="item.index" :value="item.index">{{ item.name }}</option></select></label></div><div class="s-two-col"><section class="s-panel"><h3>数值分布</h3><StudioChart v-if="histogram" :option="histogram" :height="240" accessible-name="数值分布：留出集与合成数据" axis-label="归一化分箱中心" /><p v-else class="s-muted" role="status">本实验未提供此项可比较数据。</p><p class="s-chart-note">归一化值的频数占比；比较边缘分布。</p></section><section class="s-panel"><h3>时间依赖</h3><StudioChart v-if="acf" :option="acf" :height="240" accessible-name="时间依赖：留出集与合成数据" axis-label="滞后采样点数" /><p v-else class="s-muted" role="status">本实验未提供此项可比较数据。</p><p class="s-chart-note">窗口内自相关；横轴为滞后采样点数。</p></section><section class="s-panel"><h3>频谱结构</h3><StudioChart v-if="spectrum" :option="spectrum" :height="240" accessible-name="频谱结构：留出集与合成数据" axis-label="频率序号" /><p v-else class="s-muted" role="status">本实验未提供此项可比较数据。</p><p class="s-chart-note">去均值后的平均功率谱，占比归一化；横轴为频率序号。</p></section><section class="s-panel"><h3>模式覆盖</h3><StudioChart v-if="coverage" :option="coverage" :height="240" accessible-name="模式覆盖占比：留出集与合成数据" axis-label="训练模式" /><p v-else class="s-muted" role="status">本实验未提供此项可比较数据。</p><p class="s-chart-note">按训练结构归属后的占比。{{ job.config?.target != null ? '本实验定向扩充指定模式，总体分布差异需结合该目的解释。' : '覆盖训练模式并不代表捕获了所有未知模式。' }}</p></section></div>
    <section class="s-panel"><div class="s-section-heading"><div><span class="s-eyebrow">DOES THE DATA HELP?</span><h2>回到真实数据，检验下游效用。</h2></div><span class="s-pill">预测作为评估工具</span></div><p class="s-muted">相同预测任务、相同源数据留出集，对比三种训练数据来源。误差越低越好。</p><div class="s-utility-grid"><article><span>真实数据训练 · TRTR</span><strong>{{ measure(report.utility?.trtr_mae, number) }}</strong><small>作为参照的标准化 MAE</small></article><article><span>合成数据训练 · TSTR</span><strong>{{ measure(report.utility?.tstr_mae, number) }}</strong><small>在源数据留出集上测量</small></article><article class="s-utility-augmented"><span>真实 + 合成数据训练</span><strong>{{ measure(report.utility?.augmented_mae, number) }}</strong><small>{{ gainText }}</small></article></div><div class="s-info-note"><el-icon><InfoFilled /></el-icon><p>这是单次时间留出下的探索性比较，不代表统计显著性或生产性能。重复查看同一留出集可能产生选择偏差，确认性实验需要新的测试数据。持续值参照误差：{{ measure(report.utility?.persistence_mae, number) }}。</p></div></section>
    <div class="s-two-col"><section class="s-panel"><span class="s-eyebrow">PRIVACY & ORIGINALITY</span><h2>检查复制风险</h2><div class="s-key-values"><div><span>近乎相同的训练窗口</span><strong>{{ measure(report.privacy?.exact_duplicate_rate, percent, 0, 1) }}</strong></div><div><span>更接近训练数据的窗口</span><strong>{{ measure(report.privacy?.close_to_train_rate, percent, 0, 1) }}</strong></div><div><span>最近训练邻居距离中位数</span><strong>{{ measure(report.privacy?.nearest_train_rms_median, number) }}</strong></div><div><span>成员推断评估</span><strong class="s-amber">未评估</strong></div><div><span>隐私认证</span><strong class="s-amber">未提供</strong></div></div><p class="s-chart-note">近邻距离仅用于诊断，不构成匿名性、差分隐私或数据安全的证明。</p></section><section class="s-panel s-export-panel"><span class="s-eyebrow">TAKE YOUR EVIDENCE WITH YOU</span><h2>数据与证据，一起交付。</h2><p>下载包含生成窗口、质量报告和实验清单的数据包，继续你的建模与验证工作。</p><div class="s-file-row"><el-icon><Document /></el-icon><span>synthetic.csv<small>独立窗口与变量值</small></span><span>CSV</span></div><div class="s-file-row"><el-icon><DocumentChecked /></el-icon><span>report.html / report.json<small>可阅读、可处理的质量报告</small></span><span>REPORT</span></div><div class="s-file-row"><el-icon><Tickets /></el-icon><span>manifest.json<small>来源、实验配置与内容校验值</small></span><span>PROVENANCE</span></div><button class="s-button primary full" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '下载完整数据包' }}</button></section></div>
    <details class="s-panel s-report-notes"><summary>评估解释与使用边界</summary><ul><li v-for="note in warnings" :key="note">{{ note }}</li><li>目标模式扩充与整体分布匹配是不同目标，请结合所选生成目的解读指标。</li><li>没有单一的“可信分数”。请综合质量、效用和具体领域要求审查。</li></ul></details></template>
  </div>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Download, CircleCheck, Lock, InfoFilled, Document, DocumentChecked, Tickets } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import { base, lines, number, percent, date } from '../../components/studio/chartOptions'
import { channelOf, columnsOf, compareChannel, coverageComparison, displayCount, generationProvenance, histogramChannel, measure, record, relativeGain, reviewSelection } from '../../components/studio/experimentEvidence.mjs'
const studio = useStudioStore(), router = useRouter(), route = useRoute(), channel = ref(0), exporting = ref('')
import { isJobId, jobDatasetId } from '../../utils/studioLineage.mjs'
const loadingExact = ref(false)
let exactRequest
const selection = computed(() => reviewSelection(route.query.job, studio.jobs, studio.generation))
const job = computed(() => selection.value.job)
const result = computed(() => job.value?.status === 'completed' ? record(job.value.result) : null)
const report = computed(() => record(result.value?.evaluation))
const source = computed(() => generationProvenance(job.value, studio.jobs, studio.datasets))
const selectable = computed(() => studio.jobs.filter(x => x.kind === 'generate' && x.status === 'completed' &&
  jobDatasetId(x, studio.jobs) === (jobDatasetId(job.value, studio.jobs) || studio.selectedId)))
const exportable = computed(() => job.value?.status === 'completed' && typeof job.value.id === 'string')
const emptyTitle = computed(() => (studio.loading || loadingExact.value) ? '正在加载实验记录' : selection.value.pinned && !job.value ? '找不到此生成实验' :
  exportable.value ? '此实验未提供可显示的评估报告' : '等待一份可检验的生成实验')
const emptyText = computed(() => (studio.loading || loadingExact.value) ? '加载完成后会核对链接中的实验。' : selection.value.pinned && !job.value ?
  '当前工作区未列出此实验。可能是链接失效、历史记录超出列表范围，或实验不属于此工作区。' :
  exportable.value ? '不会用其他报告代替；可以按实验编号尝试导出原始数据包。' : '完成数据生成后，评估结果会在这里显示。')
watch(() => job.value?.id, () => { channel.value = 0 })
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
onBeforeUnmount(() => exactRequest?.abort())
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
watch(columns, items => { channel.value = channelOf(items, channel.value) ?? 0 })
const activeChannel = computed(() => channelOf(columns.value, channel.value))
const warnings = computed(() => Array.isArray(report.value?.warnings) ? report.value.warnings.filter(note => typeof note === 'string' && note.trim()) : [])
const metrics = computed(() => report.value ? [
  { name: '分布差异', value: measure(report.value.wasserstein_mean, number), help: 'Wasserstein · 越低越接近' },
  { name: '时间依赖差异', value: measure(report.value.acf_mae, number), help: '自相关 MAE · 越低越接近' },
  { name: '频谱差异', value: measure(report.value.spectral_js_distance, number, 0, 1), help: 'JS 距离 · 越低越接近' },
  { name: '模式覆盖率', value: measure(report.value.coverage?.ratio, percent, 0, 1),
    help: `${displayCount(report.value.coverage?.generated_modes, number)} / ${displayCount(report.value.coverage?.training_modes, number)} 个训练模式` },
] : [])
const linePair = p => p ? lines([{ name: '源数据留出集', data: p.real }, { name: '合成数据', data: p.synthetic }], p.labels) : null
const histogram = computed(() => linePair(histogramChannel(report.value?.histograms, activeChannel.value)))
const acf = computed(() => linePair(compareChannel(report.value?.acf, activeChannel.value)))
const spectrum = computed(() => linePair(compareChannel(report.value?.spectrum, activeChannel.value, true)))
const coverage = computed(() => {
  const data = coverageComparison(report.value?.coverage)
  return data ? { ...base, xAxis: { ...base.xAxis, boundaryGap: true, data: data.labels }, yAxis: { ...base.yAxis, name: '占比 %' },
    series: [{ name: '源数据留出集', type: 'bar', barMaxWidth: 28, data: data.real }, { name: '合成数据', type: 'bar', barMaxWidth: 28, data: data.synthetic }] } : null
})
const gainText = computed(() => relativeGain(report.value?.utility))
</script>

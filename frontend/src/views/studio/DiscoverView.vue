<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">01 / DISCOVER</p><h1>你的数据，藏着哪些模式？</h1><p>从代表曲线、样本分布与模式差异，理解每一段时间序列。</p></div><span class="s-engine-label"><span class="s-dot"></span> 鼠先知引擎</span></div>
    <div v-if="!studio.selected" class="s-panel s-empty"><el-icon><Aim /></el-icon><h3>先选择一份数据</h3><p>内置能源与工业场景示例，也支持上传你自己的 CSV。</p><RouterLink to="/datasets" class="s-button primary">前往数据集 →</RouterLink></div>
    <template v-else>
    <form class="s-panel s-control-bar" aria-describedby="discovery-config-note" @submit.prevent="run">
      <label class="s-field s-grow">数据集<select :value="studio.selectedId" @change="studio.select($event.target.value)"><option v-for="d in studio.datasets" :key="d.id" :value="d.id">{{ d.name }}</option></select></label>
      <label class="s-field">窗口长度<input v-model.number="windowSize" type="number" min="8" :max="Math.max(8, windowLimit)" step="1" required /></label>
      <label class="s-field">窗口步长<input v-model.number="stride" type="number" min="1" :max="Number.isInteger(windowSize) && windowSize > 0 ? windowSize : 1" step="1" required /></label>
      <label class="s-field">随机种子<input v-model.number="seed" type="number" min="0" max="2147483647" step="1" required /></label>
      <button class="s-button primary" :disabled="busy || running || !studio.connected || !configCheck.ok" type="submit"><el-icon><Aim /></el-icon>{{ running ? '正在探索…' : '发现数据结构' }}</button>
      <div class="s-variable-row" role="group" aria-label="分析变量">
        <span>分析变量 · {{ columns.length }}/{{ studio.selected.columns.length }}</span>
        <label v-for="column in studio.selected.columns" :key="column"><input v-model="columns" type="checkbox" :value="column" />{{ column }}</label>
      </div>
      <small id="discovery-config-note" class="s-muted" aria-live="polite">
        <template v-if="configCheck.error">{{ configCheck.error }}</template>
        <template v-else-if="configCheck.windows !== null">全序列最多可切分 {{ configCheck.windows }} 个窗口；实际训练与留出窗口以实验结果为准。</template>
        <template v-else>训练和留出数据分开处理；可用窗口数以实验结果为准。</template>
      </small>
    </form>
    <section v-if="studio.discoveries.length" class="s-result-banner" aria-label="结构实验历史">
      <span v-if="result"><el-icon><CircleCheck /></el-icon>结构实验已完成 · {{ activeJob.id.slice(0, 8) }}</span>
      <span v-else>结构实验记录</span>
      <label>查看历史实验<select :value="activeJob?.id" @change="chooseJob($event.target.value)">
        <option v-for="job in studio.discoveries" :key="job.id" :value="job.id">{{ date(job.created) }} · {{ job.id.slice(0, 8) }} · {{ jobLabels[job.status] || job.status }}</option>
      </select></label>
    </section>
    <JobStatus :job="activeJob" />
    <p v-if="running && !discoveryIsPending(activeJob)" class="s-chart-note" role="status">同一数据集已有实验在执行。可在「查看历史实验」中切换查看进度。</p>
    <div v-if="activeJob?.status === 'failed'" class="s-actions">
      <button type="button" class="s-button" @click="restoreFailedConfig">恢复上次配置</button>
      <span v-if="recoveryNote" class="s-muted" role="status">{{ recoveryNote }}</span>
    </div>
    <div v-if="!activeJob && !running" class="s-panel s-empty"><el-icon><DataAnalysis /></el-icon><h3>让模式自己浮现</h3><p>选择分析变量与窗口长度，鼠先知引擎将建立结构探索实验。</p><small>数据按时间划分，末尾 20% 预留给后续独立评估。</small></div>
    <template v-if="result"><section class="s-stats-row"><div><span>发现模式</span><strong>{{ result.clusters.length.toString().padStart(2, '0') }}</strong><small>由数据结构探索得到</small></div><div><span>训练窗口</span><strong>{{ result.train_windows }}</strong><small>用于结构发现与生成</small></div><div><span>独立留出窗口</span><strong>{{ result.holdout_windows }}</strong><small>仅用于后续质量评估</small></div><div><span>低覆盖模式</span><strong>{{ result.clusters.filter(c => c.underrepresented).length }}</strong><small>占比低于 15%，建议审查</small></div></section>
    <div class="s-two-col"><section class="s-panel"><div class="s-section-heading"><h2>模式分布</h2><span>二维结构投影</span></div><StudioChart :option="scatter" :height="310" /><p class="s-chart-note">每个点代表一个训练窗口；二维投影用于探索，不代表真实类别标签。</p></section><section class="s-panel"><div class="s-section-heading"><h2>数据覆盖</h2><span>{{ result.train_windows }} 个窗口</span></div><div v-for="cluster in result.clusters" :key="cluster.id" class="s-coverage-row"><div><span><i :style="{ background: colors[cluster.id] }"></i>{{ cluster.name }}</span><strong>{{ percent(cluster.share) }} <small>{{ cluster.count }} 个</small></strong></div><div class="s-progress-track"><span :style="{ width: percent(cluster.share), background: colors[cluster.id] }"></span></div><small v-if="cluster.underrepresented" class="s-amber">样本较少 · 可进一步检查覆盖需求</small></div><p class="s-chart-note">低占比不等于异常；是否需要补充，由具体下游任务决定。</p></section></div>
    <div class="s-section-heading"><h2>模式原型与代表曲线</h2><label class="s-inline-field">查看变量<select v-model.number="channel"><option v-for="(name, i) in activeJob.config.columns" :key="name" :value="i">{{ name }}</option></select></label></div><section class="s-prototype-grid"><article v-for="cluster in result.clusters" :key="cluster.id" class="s-panel s-prototype"><div class="s-section-heading"><h3><i class="s-color-dot" :style="{ background: colors[cluster.id] }"></i>{{ cluster.name }}</h3><span :class="['s-status', cluster.underrepresented ? 'planned' : 'completed']">{{ cluster.underrepresented ? '低覆盖' : '已识别' }}</span></div><StudioChart :option="prototype(cluster)" :height="170" /><div class="s-prototype-bottom"><span>{{ cluster.count }} 个窗口 · {{ percent(cluster.share) }}</span><RouterLink :to="{ path: '/generate', query: { target: cluster.id } }" class="s-text-link">扩充此模式 ↗</RouterLink></div></article></section><div class="s-bottom-callout"><div><strong>理解结构之后，创造新的可能。</strong><p>选择目标模式，构建候选数据，并验证它对下游任务是否有用。</p></div><RouterLink to="/generate" class="s-button primary">进入数据生成 →</RouterLink></div></template></template>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { Aim, DataAnalysis, CircleCheck } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import { base, colors, lines, percent, date } from '../../components/studio/chartOptions'
import { checkDiscoveryConfig, discoveryPreset, discoveryWindowLimit } from '../../utils/discoveryWindowChecks.mjs'
import { activeDiscoveryJob, discoveryIsPending, recoveryConfig } from '../../utils/discoveryHistoryControls.mjs'
const studio = useStudioStore(), windowSize = ref(48), stride = ref(48), seed = ref(42), columns = ref([]), channel = ref(0), busy = ref(false), recoveryNote = ref('')
watch(() => studio.selected?.id, () => {
  recoveryNote.value = ''
  const preset = discoveryPreset(studio.selected)
  columns.value = preset.columns; windowSize.value = preset.window; stride.value = preset.stride; channel.value = 0
}, { immediate: true })
const windowLimit = computed(() => discoveryWindowLimit(studio.selected))
const configCheck = computed(() => checkDiscoveryConfig(studio.selected, {
  window: windowSize.value, stride: stride.value, seed: seed.value, columns: columns.value,
}))
const jobLabels = { queued: '等待中', running: '执行中', failed: '失败', completed: '已完成' }
const activeJob = computed(() => activeDiscoveryJob(studio.discoveries, studio.discoveryId))
watch(() => activeJob.value?.id, () => { channel.value = 0; recoveryNote.value = '' })
const running = computed(() => studio.discoveries.some(discoveryIsPending))
const result = computed(() => activeJob.value?.status === 'completed' ? activeJob.value.result : null)
function chooseJob(id) {
  studio.discoveryId = id
  studio.generationId = ''
}
function restoreFailedConfig() {
  if (activeJob.value?.status !== 'failed') return
  const retry = recoveryConfig(studio.selected, activeJob.value.config)
  windowSize.value = retry.values.window; stride.value = retry.values.stride
  seed.value = retry.values.seed; columns.value = [...retry.values.columns]
  recoveryNote.value = retry.usedPreset ? '旧配置与当前数据不兼容，已恢复推荐设置，请调整后再提交。' : '已恢复此实验的配置。可调整后重新提交，不会自动运行。'
}
const scatter = computed(() => ({ ...base, grid: { left: 44, right: 16, top: 40, bottom: 38, containLabel: true }, tooltip: { ...base.tooltip, trigger: 'item' }, xAxis: { ...base.xAxis, type: 'value', name: '结构维度 1', nameLocation: 'middle', nameGap: 28 }, yAxis: { ...base.yAxis, name: '结构维度 2', nameLocation: 'middle', nameGap: 32 }, series: (result.value?.clusters || []).map(c => ({ name: c.name, type: 'scatter', symbolSize: 10, itemStyle: { opacity: 0.8, borderColor: '#ffffff', borderWidth: 1 }, data: result.value.points.filter(p => p.cluster === c.id).map(p => [p.x, p.y]) })) }))
function prototype(c) { return { ...lines([{ name: '代表窗口', data: c.representative.map(p => p[channel.value]), lineStyle: { width: 1, type: 'dashed' }, itemStyle: { color: '#bdc9c1' } }, { name: '模式均值', data: c.mean_curve.map(p => p[channel.value]), itemStyle: { color: colors[c.id] } }]), grid: { left: 6, right: 6, top: 28, bottom: 4, containLabel: true } } }
async function run() {
  if (busy.value || running.value || !studio.connected || !configCheck.value.ok) return
  busy.value = true
  try { await studio.submit('discover', configCheck.value.config) } catch { /* engine error banner */ } finally { busy.value = false }
}
</script>

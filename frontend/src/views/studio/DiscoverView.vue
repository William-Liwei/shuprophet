<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">01 / DISCOVER</p><h1>你的数据，藏着哪些模式？</h1><p>从代表曲线、样本分布与模式差异，理解每一段时间序列。</p></div><span class="s-engine-label"><span class="s-dot"></span> 鼠先知引擎</span></div>
    <div v-if="!studio.selected" class="s-panel s-empty"><el-icon><Aim /></el-icon><h3>先选择一份数据</h3><p>内置能源与工业场景示例，也支持上传你自己的 CSV。</p><RouterLink to="/datasets" class="s-button primary">前往数据集 →</RouterLink></div>
    <template v-else>
    <p v-if="['absent', 'unverified'].includes(studio.selected.time_order)" class="s-info-note">训练和留出按 CSV 原始行序切分；未验证时间先后。</p>
    <p v-if="studio.selected.cadence?.status === 'irregular'" class="s-info-note">采样间隔不均匀。窗口按原始步数构建，不会自动补点或重采样。</p>
    <form class="s-panel s-control-bar" aria-describedby="discovery-config-note" @submit.prevent="run">
      <label class="s-field s-grow">数据集<select :value="studio.selectedId" @change="studio.select($event.target.value)"><option v-for="d in studio.datasets" :key="d.id" :value="d.id">{{ d.name }}</option></select></label>
      <label class="s-field">窗口长度<input v-model.number="windowSize" type="number" min="8" :max="Math.max(8, windowLimit)" step="1" required /></label>
      <label class="s-field">窗口步长<input v-model.number="stride" type="number" min="1" :max="discoveryStrideLimit(windowSize, rules)" step="1" required /></label>
      <label class="s-field">随机种子<input v-model.number="seed" type="number" min="0" max="2147483647" step="1" required /></label>
      <button class="s-button primary" :disabled="busy || running || !studio.connected || !configCheck.ok" type="submit"><el-icon><Aim /></el-icon>{{ running ? '正在探索…' : '发现数据结构' }}</button>
      <div class="s-variable-row" role="group" aria-label="分析变量">
        <span>分析变量 · {{ columns.length }}/{{ columnLimit }}</span>
        <label v-for="column in studio.selected.columns" :key="column"><input v-model="columns" type="checkbox" :value="column" :disabled="!columns.includes(column) && columns.length >= columnLimit" />{{ column }}</label>
      </div>
      <small id="discovery-config-note" class="s-muted" aria-live="polite">
        <template v-if="configCheck.error">{{ configCheck.error }}</template>
        <template v-else-if="configCheck.split">预计 {{ configCheck.split.train }} 个训练窗口、{{ configCheck.split.holdout }} 个独立留出窗口。</template>
        <template v-else-if="configCheck.windows !== null">全序列最多可切分 {{ configCheck.windows }} 个窗口；实际训练与留出窗口以实验结果为准。</template>
        <template v-else>训练和留出数据分开处理；可用窗口数以实验结果为准。</template>
      </small>
    </form>
    <section v-if="configCheck.coverage" class="s-panel" aria-labelledby="discovery-coverage-title">
      <h2 id="discovery-coverage-title">运行前：窗口覆盖范围</h2>
      <p class="s-muted">基础版按原始行序，各取训练段和留出段前 {{ configCheck.coverage.max }} 个可用窗口。行号从 1 开始，范围内可能有间隔。</p>
      <ul aria-label="预计分析范围">
        <li v-for="[label, part] in [['训练', configCheck.coverage.train], ['留出', configCheck.coverage.holdout]]" :key="label">
          {{ label }}：分析 {{ part.analyzed }} / {{ part.available }} 个可用窗口，实际覆盖 {{ part.distinct }} / {{ part.rows }} 个不同数据行（第 {{ part.start }}–{{ part.end }} 行）。
        </li>
      </ul>
      <p v-if="configCheck.coverage.capped" class="s-amber">已触及上限。当前设置可能漏掉各段后部的数据。</p>
      <p v-if="stride > windowSize" class="s-muted">步长大于窗口长度，窗口之间会跳过部分数据行。</p>
      <button v-if="configCheck.coverage.suggestedStride" type="button" class="s-button"
        @click="stride = configCheck.coverage.suggestedStride">填入步长 {{ configCheck.coverage.suggestedStride }}（不运行）</button>
    </section>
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
    <template v-if="result">
      <BasicTrainRegime v-if="result.projection_kind==='basic-first-signal-v1'" :key="activeJob.id"
        :evidence="result.training_regime" :columns="result.columns"
        :job-id="activeJob.id" :discovery-id="activeJob.id" :window="activeJob.config?.window"
        :stride="activeJob.config?.stride" :train="result.train_windows" :split="result.split" />
      <section class="s-stats-row">
        <div><span>发现模式</span><strong>{{ clusters.length.toString().padStart(2, '0') }}</strong><small>由数据结构探索得到</small></div>
        <div><span>训练窗口</span><strong>{{ result.train_windows ?? '—' }}</strong><small>用于结构发现与生成</small></div>
        <div><span>独立留出窗口</span><strong>{{ result.holdout_windows ?? '—' }}</strong><small>仅用于后续质量评估</small></div>
        <div><span>低覆盖模式</span><strong>{{ clusters.filter(c => c.underrepresented).length }}</strong><small>占比低于 15%，建议审查</small></div>
      </section>
      <div class="s-two-col">
        <section class="s-panel" id="discovery-projection" :data-projection-selection="activePoint || undefined">
          <div class="s-section-heading">
            <h2>模式分布</h2>
            <label v-if="clusters.length" class="s-inline-field">投影模式<select v-model="pattern">
              <option :value="ALL_PATTERN_CLUSTERS">全部模式</option>
              <option v-for="cluster in clusters" :key="cluster.id" :value="String(cluster.id)">{{ cluster.name }}</option>
            </select></label>
          </div>
          <StudioChart v-if="pointCount" :option="scatter" :height="310" role="img" :aria-label="'二维结构投影，共 ' + pointCount + ' 个有效点'" />
          <p v-else class="s-muted" role="status">没有可显示的投影点。可查看数据覆盖或模式代表曲线。</p>
          <p class="s-chart-note">{{ pointCount }} 个有效投影点；每点代表一个训练窗口。二维投影用于探索，不代表真实类别标签。</p>
          <p v-if="projectionDetails.basic" class="s-chart-note">基础版仅用首个分析变量「{{ projectionDetails.firstSignal }}」绘图：横轴为窗内首个值，纵轴为窗内总体标准差（四舍五入至 3 位）。其余变量不会改变这个投影。</p>
          <DiscoveryProjectionInspector v-if="pointCount" :key="projectionPanelKey" :records="visiblePoints" :can-search="projectionDetails.canSearch"
            :max-source-row="maxSourceRow" :x-label="projectionLabels[0]" :y-label="projectionLabels[1]" @highlight="activePoint=$event" />
        </section>
        <section class="s-panel">
          <div class="s-section-heading"><h2>数据覆盖</h2><span>{{ result.train_windows ?? '—' }} 个窗口</span></div>
          <div v-for="cluster in clusters" :key="cluster.id" class="s-coverage-row">
            <div><span><i :style="{ background: clusterColor(cluster.id) }"></i>{{ cluster.name }}</span><strong>{{ percent(cluster.share) }} <small>{{ cluster.count ?? '—' }} 个</small></strong></div>
            <div class="s-progress-track"><span :style="{ width: percent(cluster.share ?? 0), background: clusterColor(cluster.id) }"></span></div>
            <small v-if="cluster.underrepresented" class="s-amber">样本较少 · 可进一步检查覆盖需求</small>
          </div>
          <p v-if="!clusters.length" class="s-muted">此实验没有返回可用的模式分类。</p>
          <p class="s-chart-note">低占比不等于异常；是否需要补充，由具体下游任务决定。</p>
        </section>
      </div>
      <div class="s-section-heading">
        <h2>模式原型与代表曲线</h2>
        <label v-if="variables.length" class="s-inline-field">查看变量<select v-model.number="channel">
          <option v-for="variable in variables" :key="variable.index" :value="variable.index">{{ variable.name }}</option>
        </select></label>
      </div>
      <section class="s-prototype-grid">
        <article v-for="item in prototypeRows" :key="item.cluster.id" class="s-panel s-prototype">
          <div class="s-section-heading"><h3><i class="s-color-dot" :style="{ background: clusterColor(item.cluster.id) }"></i>{{ item.cluster.name }}</h3><span :class="['s-status', item.cluster.underrepresented ? 'planned' : 'completed']">{{ item.cluster.underrepresented ? '低覆盖' : '已识别' }}</span></div>
          <StudioChart v-if="item.data.available && variables.length" :option="prototype(item)" :height="170" role="img" :aria-label="item.cluster.name + ' · ' + (variables[channel]?.name || '当前变量') + ' · 模式均值和代表窗口'" />
          <p v-else class="s-muted">此模式没有返回当前变量的可用代表曲线。</p>
          <div class="s-prototype-bottom"><span>{{ item.cluster.count ?? '—' }} 个窗口 · {{ percent(item.cluster.share) }}</span><RouterLink :to="{ path: '/generate', query: { target: item.cluster.id } }" class="s-text-link">扩充此模式 ↗</RouterLink></div>
        </article>
      </section>
      <div v-if="clusters.length" class="s-bottom-callout"><div><strong>理解结构之后，创造新的可能。</strong><p>选择目标模式，构建候选数据，并验证它对下游任务是否有用。</p></div><RouterLink to="/generate" class="s-button primary">进入数据生成 →</RouterLink></div>
    </template>
    </template>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { Aim, DataAnalysis, CircleCheck } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import DiscoveryProjectionInspector from '../../components/studio/DiscoveryProjectionInspector.vue'
import BasicTrainRegime from '../../components/studio/BasicTrainRegime.vue'
import { base, colors, lines, percent, date } from '../../components/studio/chartOptions'
import { checkDiscoveryConfig, discoveryPreset, discoveryRules, discoveryStrideLimit, discoveryWindowLimit } from '../../utils/discoveryWindowChecks.mjs'
import { activeDiscoveryJob, discoveryIsPending, recoveryConfig } from '../../utils/discoveryHistoryControls.mjs'
import { ALL_PATTERN_CLUSTERS, analysisVariables, patternPrototype, describeProjectionWindows } from '../../utils/discoveryPatternPlots.mjs'
const studio = useStudioStore(), windowSize = ref(48), stride = ref(48), seed = ref(42), columns = ref([]), channel = ref(0), busy = ref(false), recoveryNote = ref('')
const rules = computed(() => discoveryRules(studio.capabilities))
const columnLimit = computed(() => Math.min(rules.value?.max_columns ?? 16, studio.selected?.columns?.length ?? 0))
watch([() => studio.selected?.id, () => JSON.stringify(rules.value)], () => {
  recoveryNote.value = ''
  const preset = discoveryPreset(studio.selected, rules.value)
  columns.value = preset.columns; windowSize.value = preset.window; stride.value = preset.stride; channel.value = 0
}, { immediate: true })
const windowLimit = computed(() => discoveryWindowLimit(studio.selected, rules.value))
const configCheck = computed(() => checkDiscoveryConfig(studio.selected, {
  window: windowSize.value, stride: stride.value, seed: seed.value, columns: columns.value,
}, rules.value))
const pattern = ref(ALL_PATTERN_CLUSTERS), activePoint = ref(null)
const jobLabels = { queued: '等待中', running: '执行中', failed: '失败', completed: '已完成' }
const activeJob = computed(() => activeDiscoveryJob(studio.discoveries, studio.discoveryId))
watch(() => activeJob.value?.id, () => { channel.value = 0; pattern.value = ALL_PATTERN_CLUSTERS; recoveryNote.value = '' })
const running = computed(() => studio.discoveries.some(discoveryIsPending))
const result = computed(() => activeJob.value?.status === 'completed' ? activeJob.value.result : null)
function chooseJob(id) {
  studio.discoveryId = id
  studio.generationId = ''
}
function restoreFailedConfig() {
  if (activeJob.value?.status !== 'failed') return
  const retry = recoveryConfig(studio.selected, activeJob.value.config, rules.value)
  windowSize.value = retry.values.window; stride.value = retry.values.stride
  seed.value = retry.values.seed; columns.value = [...retry.values.columns]
  recoveryNote.value = retry.usedPreset ? '旧配置与当前数据不兼容，已恢复推荐设置，请调整后再提交。' : '已恢复此实验的配置。可调整后重新提交，不会自动运行。'
}
const clusters = computed(() => Array.isArray(result.value?.clusters) ? result.value.clusters.filter(c => c?.id != null) : [])
const variables = computed(() => analysisVariables(activeJob.value?.config, result.value, studio.selected))
const coloring = computed(() => new Map(clusters.value.map((c, i) => [String(c.id), colors[i % colors.length]])))
const clusterColor = id => coloring.value.get(String(id)) || colors[0]
const projectionDetails = computed(() => describeProjectionWindows(result.value, activeJob.value?.config, clusters.value))
const projectionLabels = computed(() => projectionDetails.value.basic ? ['窗内首值','总体标准差'] : ['结构维度 1','结构维度 2'])
const maxSourceRow = computed(() => {
  const n=result.value?.split?.train_rows, stop=result.value?.selection?.train?.last_row
  return Number.isSafeInteger(n) && n>=stop && n<=20000 ? n : stop
})
const projectionPanelKey = computed(() => (activeJob.value?.id || '')+':'+String(pattern.value))
watch(projectionPanelKey,()=>{activePoint.value=null})
const visibleClusters = computed(() => pattern.value === ALL_PATTERN_CLUSTERS ? clusters.value : clusters.value.filter(c => String(c.id) === pattern.value))
const visiblePoints = computed(() => pattern.value===ALL_PATTERN_CLUSTERS ? projectionDetails.value.records : projectionDetails.value.records.filter(p=>p.cluster===pattern.value))
const pointCount = computed(() => visiblePoints.value.length)
const pointsByCluster = computed(() => {
  const group = new Map()
  for (const p of visiblePoints.value) {
    if (!group.has(p.cluster)) group.set(p.cluster, [])
    group.get(p.cluster).push(p)
  }
  return group
})
const scatter = computed(() => ({
  ...base,
  grid: { left: 44, right: 16, top: 40, bottom: 38, containLabel: true },
  tooltip: { ...base.tooltip, trigger: 'item' },
  xAxis: { ...base.xAxis, type: 'value', name: projectionLabels.value[0], nameLocation: 'middle', nameGap: 28 },
  yAxis: { ...base.yAxis, name: projectionLabels.value[1], nameLocation: 'middle', nameGap: 32 },
  series: visibleClusters.value.map(c => ({
    name: c.name, type: 'scatter', symbolSize: 10,
    itemStyle: { color: clusterColor(c.id), opacity: 0.8, borderColor: '#ffffff', borderWidth: 1 },
    data: (pointsByCluster.value.get(String(c.id)) || []).map(p => p.key === activePoint.value
      ? { value:[p.x,p.y], symbolSize:18, itemStyle:{ color:clusterColor(c.id), borderColor:'#12213a', borderWidth:3, opacity:1 } }
      : [p.x,p.y]),
  })),
}))
const prototypeRows = computed(() => clusters.value.map(cluster => ({ cluster, data: patternPrototype(cluster, channel.value) })))
function prototype({ cluster, data }) {
  return {
    ...lines([
      { name: '代表窗口', data: data.example, lineStyle: { width: 1, type: 'dashed' }, itemStyle: { color: '#bdc9c1' } },
      { name: '模式均值', data: data.mean, itemStyle: { color: clusterColor(cluster.id) } },
    ], data.labels),
    grid: { left: 6, right: 6, top: 28, bottom: 4, containLabel: true },
  }
}
async function run() {
  if (busy.value || running.value || !studio.connected || !configCheck.value.ok) return
  busy.value = true
  try { await studio.submit('discover', configCheck.value.config) } catch { /* engine error banner */ } finally { busy.value = false }
}
</script>

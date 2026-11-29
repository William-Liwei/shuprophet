<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">03 / EVALUATE</p><h1>让每一份合成数据，有据可依。</h1><p>用独立留出数据检验分布、结构与下游效用，把结果变成可审查的交付物。</p></div><button v-if="exportable" class="s-button primary" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '导出数据与报告' }}</button></div>
    <JobStatus :job="job" />
    <QualityShelf :process="receiptCapability(studio.capabilities)" :connected="studio.connected" :job="job" :channel="activeChannel"
      :anchor="activeEvidenceSection" :nav="evidenceNav" :read="studio.loadJob" />
    <section v-if="!report" class="s-panel s-empty" aria-labelledby="report-recovery-title">
      <el-icon aria-hidden="true"><CircleCheck /></el-icon>
      <h3 id="report-recovery-title" ref="recoveryTitle" tabindex="-1">{{ emptyState.title }}</h3><p role="status">{{ emptyState.detail }}</p>
      <div class="s-actions">
        <button v-if="emptyState.retry" type="button" class="s-button primary" @click="readExact(true)">重试读取此报告</button>
        <RouterLink v-if="emptyState.help" class="s-button" to="/help">检查工作区连接</RouterLink>
        <RouterLink v-if="emptyState.record" class="s-button" :to="{path:'/experiments',query:{job:route.query.job}}">查看此实验记录</RouterLink>
        <RouterLink v-if="selection.pinned" class="s-button" :to="{ path: '/evaluate' }">查看当前实验</RouterLink>
        <RouterLink v-else class="s-button primary" to="/generate">前往数据生成 →</RouterLink>
      </div>
    </section>
    <template v-else><div class="s-panel s-report-header"><div><span class="s-eyebrow">DATA QUALITY REPORT</span><h2 ref="reportTitle" tabindex="-1">{{ source?.dataset?.name || '源数据集名称不可用' }}</h2><p>实验 {{ job.id.slice(0, 8) }} · {{ date(job.created) }} · {{ engineName }}</p></div><label class="s-field">生成实验<select :value="job.id" @change="chooseJob($event.target.value)"><option v-for="job in selectable" :key="job.id" :value="job.id">{{ job.id.slice(0, 8) }} · {{ displayCount(job.config?.count, number) }} 个请求窗口 · {{ date(job.created) }}</option></select></label></div>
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
      <div v-if="lineageRead.state!=='idle'&&lineageRead.forJob===job.id" class="s-info-note report-lineage-status" aria-label="原结构核对">
        <p role="status">{{ lineageRead.state==='loading' ? '正在按编号读取原结构记录；报告已可查看。' :
          lineageRead.state==='missing' ? '原结构记录未能核对。仅展示此生成报告已保存的证据，不会换用其他来源。' :
          lineageRead.state==='forbidden' ? '当前权限不足以核对原结构记录；不影响这份已读取的报告。' :
          '暂时无法读取原结构记录；可重试同一来源，报告仍可查看。' }}</p>
        <button v-if="lineageRead.state!=='loading'&&studio.connected" type="button" class="s-button small" @click="readLineage(true)">重新核对原结构</button>
      </div>
    </section>
    <EvaluationSupportPanel id="quality-sample-support" tabindex="-1" class="anchor-section" :support="sampleSupport" />
    <BasicBlockStress v-if="result.method===BASIC_CRITERIA_METHOD" :key="'block:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.block_stress" :columns="result.columns" :channel="activeChannel" :job-id="job.id"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride" :split="split"
      :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-block-stress'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicTrainRegime v-if="result.method===BASIC_CRITERIA_METHOD && result.training_regime" :key="'train:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.training_regime" :columns="result.columns" :job-id="job.id" :discovery-id="source?.discoveryId"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride" :train="source?.train" :split="split" />
    <RouterLink v-if="activeEvidenceSection==='quality-sample-support'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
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
    <BasicTemplateDraws v-if="result.method===BASIC_CRITERIA_METHOD"
      :evidence="result.template_draws" :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride"
      :target="job.config?.target" :requested="job.config?.count" :train-counts="report.coverage?.train_counts"
      :job-id="job.id" :discovery-id="source?.discoveryId" />
    <RouterLink v-if="activeEvidenceSection==='quality-template-draws'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicQualityCriteria v-if="result.method===BASIC_CRITERIA_METHOD" :key="studio.workspaceEpoch+':'+job.id"
      :job-id="job.id" :method="result.method" :report="report" :train="source?.train" :synthetic="job.config?.count" :section-location="sectionLocation" />
    <section id="quality-coordinates" tabindex="-1" class="anchor-section" aria-labelledby="quality-coordinates-heading">
      <div class="s-section-heading"><h2 id="quality-coordinates-heading">分布与时间结构</h2><label v-if="columns.length" class="s-inline-field">评估变量<select v-model.number="channel" @change="chooseEvidenceChannel($event.target.value)"><option v-for="item in columns" :key="item.index" :value="item.index">{{ item.name }}</option></select></label></div>
      <p v-if="channelNotice" class="s-muted" role="status">此链接指定的变量未记录或无效，请核对后选择。实验编号保持不变。</p>
      <QualityCoordinatePanels :evaluation="report" :channel="activeChannel" :basic="basic" :window-length="source?.recipeConfig?.window" />
    </section>
    <RouterLink v-if="activeEvidenceSection==='quality-coordinates'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicEmpiricalW1 v-if="result.method===BASIC_CRITERIA_METHOD"
      :evidence="result.empirical_w1" :columns="result.columns" :channel="activeChannel" :job-id="job.id"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride"
      :holdout="source?.holdout" :synthetic="job.config?.count" :legacy="report.histograms?.[activeChannel]?.wasserstein" />
    <RouterLink v-if="activeEvidenceSection==='quality-empirical-w1'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicIncrements v-if="result.method===BASIC_CRITERIA_METHOD" :key="'inc:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.window_increments" :columns="result.columns" :job-id="job.id" :channel="activeChannel"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride" :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-increments'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicPairwisePanel v-if="result.method===BASIC_CRITERIA_METHOD" :evidence="result.paired_correlation" :columns="result.columns" />
    <BasicJointStates v-if="result.method===BASIC_CRITERIA_METHOD" :key="'joint:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.joint_states" :columns="result.columns" :job-id="job.id" :window="source?.recipeConfig?.window"
      :stride="source?.recipeConfig?.stride" :train="source?.train" :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-joint-states'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicJointDynamics v-if="result.method===BASIC_CRITERIA_METHOD" :key="'dynamics:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.joint_dynamics" :occupancy="result.joint_states" :columns="result.columns" :job-id="job.id"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride" :train="source?.train"
      :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-joint-dynamics'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicWindowPhases v-if="result.method===BASIC_CRITERIA_METHOD" :key="studio.workspaceEpoch+':'+job.id"
      :evidence="result.window_phases" :columns="result.columns" :job-id="job.id" :window="source?.recipeConfig?.window"
      :stride="source?.recipeConfig?.stride" :holdout="source?.holdout" :synthetic="job.config?.count" :channel="activeChannel" />
    <RouterLink v-if="activeEvidenceSection==='quality-window-phases'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicTailRuns v-if="result.method===BASIC_CRITERIA_METHOD" :key="'tail:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.tail_runs" :columns="result.columns" :job-id="job.id" :channel="activeChannel"
      :window="source?.recipeConfig?.window" :stride="source?.recipeConfig?.stride" :train="source?.train"
      :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-tail-runs'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <ModeCoveragePanel id="quality-coverage" tabindex="-1" class="anchor-section" :evidence="report.coverage" :basic="basic" :target="typeof source?.target==='number' ? source.target : undefined"
      :clusters="source?.discovery?.result?.clusters" :train="source?.train" :holdout="source?.holdout" :synthetic="basic ? job.config?.count : undefined" />
    <RouterLink v-if="activeEvidenceSection==='quality-coverage'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <ForecastEvidencePanel id="quality-forecast" tabindex="-1" class="anchor-section" :utility="report.utility" :basic="basic" :basic-probe="result.forecast_probe" :channel="activeChannel" :columns="columns" @pick-channel="chooseEvidenceChannel" />
    <RouterLink v-if="activeEvidenceSection==='quality-forecast'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <div class="s-two-col"><section id="quality-copying" tabindex="-1" class="s-panel anchor-section"><span class="s-eyebrow">PRIVACY & ORIGINALITY</span><h2>检查复制风险</h2><div class="s-key-values"><div><span>{{ basic ? '与训练窗口完全相同（四位小数）' : '近乎相同的训练窗口' }}</span><strong>{{ measure(report.privacy?.exact_duplicate_rate, percent, 0, 1) }}</strong></div><div><span>更接近训练数据的窗口</span><strong>{{ measure(report.privacy?.close_to_train_rate, percent, 0, 1) }}</strong></div><div><span>最近训练邻居距离中位数</span><strong>{{ measure(report.privacy?.nearest_train_rms_median, number) }}</strong></div><div><span>成员推断评估</span><strong class="s-amber">未评估</strong></div><div><span>隐私认证</span><strong class="s-amber">未提供</strong></div></div><p class="s-chart-note">近邻距离仅用于诊断，不构成匿名性、差分隐私或数据安全的证明。</p></section><section class="s-panel s-export-panel"><span class="s-eyebrow">TAKE YOUR EVIDENCE WITH YOU</span><h2>数据与证据，一起交付。</h2><p>下载包含生成窗口、质量报告和实验清单的数据包，继续你的建模与验证工作。</p><p v-if="basic" class="s-chart-note">ZIP 不会带走界面中的原始留出曲线；合成数据和汇总统计仍可能反映源数据，分享前请检查。</p><div class="s-file-row"><el-icon><Document /></el-icon><span>synthetic.csv<small>独立窗口与变量值</small></span><span>CSV</span></div><div class="s-file-row"><el-icon><DocumentChecked /></el-icon><span>report.html / report.json<small>可阅读、可处理的质量报告</small></span><span>REPORT</span></div><div class="s-file-row"><el-icon><Tickets /></el-icon><span>manifest.json<small>来源、实验配置与内容校验值</small></span><span>PROVENANCE</span></div><button class="s-button primary full" :disabled="Boolean(exporting)" @click="downloadReport"><el-icon><Download /></el-icon>{{ exporting ? '正在请求数据包…' : '下载完整数据包' }}</button></section></div>
    <RouterLink v-if="activeEvidenceSection==='quality-copying'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <BasicNearCopy v-if="result.method===BASIC_CRITERIA_METHOD" :key="'near:'+studio.workspaceEpoch+':'+job.id"
      :evidence="result.near_copy" :columns="result.columns" :job-id="job.id" :window="source?.recipeConfig?.window"
      :stride="source?.recipeConfig?.stride" :train="source?.train" :holdout="source?.holdout" :synthetic="job.config?.count" />
    <RouterLink v-if="activeEvidenceSection==='quality-near-copy'" :to="sectionLocation('quality-navigation')" class="s-button small evidence-return">返回证据导航</RouterLink>
    <details class="s-panel s-report-notes"><summary>评估解释与使用边界</summary><ul><li v-for="note in warnings" :key="note">{{ note }}</li><li>目标模式扩充与整体分布匹配是不同目标，请结合所选生成目的解读指标。</li><li>没有单一的“可信分数”。请综合质量、效用和具体领域要求审查。</li></ul></details></template>
  </div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Download, CircleCheck, Lock, Document, DocumentChecked, Tickets } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import QualityCoordinatePanels from '../../components/studio/QualityCoordinatePanels.vue'
import BasicQualityCriteria from '../../components/studio/BasicQualityCriteria.vue'
import BasicPairwisePanel from '../../components/studio/BasicPairwisePanel.vue'
import BasicWindowPhases from '../../components/studio/BasicWindowPhases.vue'
import BasicTailRuns from '../../components/studio/BasicTailRuns.vue'
import BasicNearCopy from '../../components/studio/BasicNearCopy.vue'
import BasicIncrements from '../../components/studio/BasicIncrements.vue'
import BasicJointStates from '../../components/studio/BasicJointStates.vue'
import BasicJointDynamics from '../../components/studio/BasicJointDynamics.vue'
import BasicTrainRegime from '../../components/studio/BasicTrainRegime.vue'
import BasicTemplateDraws from '../../components/studio/BasicTemplateDraws.vue'
import BasicBlockStress from '../../components/studio/BasicBlockStress.vue'
import BasicEmpiricalW1 from '../../components/studio/BasicEmpiricalW1.vue'
import { BASIC_CRITERIA_METHOD } from '../../utils/basicQualityCriteria.mjs'
import ModeCoveragePanel from '../../components/studio/ModeCoveragePanel.vue'
import EvaluationSupportPanel from '../../components/studio/EvaluationSupportPanel.vue'
import { evaluationSupport } from '../../utils/evaluationSupport.mjs'
import ForecastEvidencePanel from '../../components/studio/ForecastEvidencePanel.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import QualityShelf from '../../components/studio/QualityShelf.vue'
import { receiptCapability } from '../../utils/generationReceipt.mjs'
import { number, percent, date } from '../../components/studio/chartOptions'
import { channelOf, columnsOf, displayCount, generationProvenance, measure, record, reviewSelection } from '../../components/studio/experimentEvidence.mjs'
const studio = useStudioStore(), router = useRouter(), route = useRoute(), channel = ref(0), exporting = ref('')
import { isJobId, jobDatasetId } from '../../utils/studioLineage.mjs'
import { coverageDiagnostic } from '../../utils/coverageDiagnostic.mjs'
import { exactEvidenceChannel, qualityEvidenceNavigation, qualityHash } from '../../utils/qualityEvidenceNavigation.mjs'
import { blockedReportStates, reportReadFailure, reportEmptyState } from '../../utils/exactReportRecovery.mjs'
const exactState=ref({id:'',phase:'idle'}), lineageRead=ref({forJob:'',state:'idle'}), recoveryTitle=ref(null), reportTitle=ref(null)
let exactRequest, lineageRequest
const selection = computed(() => reviewSelection(route.query.job, studio.jobs, studio.generation))
const job = computed(() => {
  if(selection.value.pinned&&(!isJobId(route.query.job)||!studio.connected||
    exactState.value.id===route.query.job&&blockedReportStates.has(exactState.value.phase)))return null
  return selection.value.job
})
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
const emptyState=computed(()=>reportEmptyState({
  pinned:selection.value.pinned,valid:isJobId(route.query.job),loading:studio.loading,
  connected:studio.connected,authRequired:studio.authRequired,job:job.value,
  phase:exactState.value.id===route.query.job?exactState.value.phase:'idle',
}))
async function readExact(force=false) {
  exactRequest?.abort();exactRequest=null
  const id=route.query.job, epoch=studio.workspaceEpoch
  exactState.value={id,phase:'idle'}
  if(!studio.connected||!isJobId(id))return
  const known=studio.jobs.find(row=>row.id===id)
  if(known&&!force){exactState.value={id,phase:known.kind==='generate'?'ready':'wrong'};return}
  const request=new AbortController()
  exactRequest=request;exactState.value={id,phase:'loading'}
  const still=()=>!request.signal.aborted&&route.query.job===id&&studio.workspaceEpoch===epoch
  try{
    const row=await studio.loadJob(id,{signal:request.signal,isolatedRead:true})
    if(!still())return
    exactState.value={id,phase:!row?'missing':row.kind==='generate'?'ready':'wrong'}
  }catch(e){if(still())exactState.value={id,phase:reportReadFailure(e)}}
  finally{
    if(exactRequest===request)exactRequest=null
    if(force&&still()){
      await nextTick()
      if(still()&&(!report.value||!activeEvidenceSection.value)){
        const heading=report.value?reportTitle.value:recoveryTitle.value
        heading?.focus({preventScroll:true})
      }
    }
  }
}
async function readLineage(force=false) {
  lineageRequest?.abort();lineageRequest=null
  const forJob=job.value?.id, id=source.value?.discoveryId, epoch=studio.workspaceEpoch
  lineageRead.value={forJob,state:'idle'}
  if(!selection.value.pinned||!report.value||!studio.connected||!isJobId(id)||!forJob||(!force&&source.value?.discovery))return
  const request=new AbortController()
  lineageRequest=request;lineageRead.value={forJob,state:'loading'}
  const still=()=>!request.signal.aborted&&job.value?.id===forJob&&source.value?.discoveryId===id&&studio.workspaceEpoch===epoch
  try{
    await studio.loadJob(id,{signal:request.signal,isolatedRead:true})
    if(still())lineageRead.value={forJob,state:source.value?.discovery?'idle':'missing'}
  }catch(e){
    if(still()){
      const phase=reportReadFailure(e)
      lineageRead.value={forJob,state:['auth','forbidden'].includes(phase)?'forbidden':'retry'}
    }
  }finally{if(lineageRequest===request)lineageRequest=null}
}
watch([()=>route.query.job,()=>studio.connected,()=>studio.workspaceEpoch],()=>readExact(),{immediate:true})
watch([()=>job.value?.id,()=>source.value?.discoveryId,()=>Boolean(report.value),()=>studio.connected,()=>studio.workspaceEpoch],()=>readLineage(),{immediate:true})
onBeforeUnmount(() => { exactRequest?.abort();lineageRequest?.abort();focusRequest++ })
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
const sampleSupport = computed(() => evaluationSupport(result.value, source.value, job.value?.config))
const evidenceNav = computed(() => [
  ...qualityEvidenceNavigation(report.value, activeChannel.value, { basic: basic.value, basicProbe:result.value?.forecast_probe, windowLength: source.value?.recipeConfig?.window }),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-window-phases', label:'按窗口阶段比较',
    description:result.value.window_phases ? '前、中、后段的变化方向与重复行次' : '本实验未保存阶段证据'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-tail-runs', label:'检查尾部持续性',
    description:result.value.tail_runs ? '用训练阈值核对极端比例、持续与截断' : '本实验未保存尾部证据'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-near-copy', label:'比较与训练数据的接近程度',
    description:result.value.near_copy ? '对照留出基线，区分近似与完全重合' : '本实验未保存近邻统计'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-increments', label:'比较不同跨度的波动',
    description:result.value.window_increments ? '原始与去趋势变化、较大幅度和点对覆盖' : '本实验未保存跨步证据'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-joint-states', label:'查看两个变量的组合',
    description:result.value.joint_states ? '区分单变量匹配与组合缺失' : '本实验未保存联合状态证据'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-joint-dynamics', label:'核对相同起点的下一状态',
    description:result.value.joint_dynamics ? '状态占比一样也可有不同转移；核对支持和频次' : '本实验未保存转移证据'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD && result.value.training_regime ? [{id:'quality-train-regime', label:'复核训练前后段基线',
    description:'在比较留出与合成前，核对训练段自身的实际覆盖和变化'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-template-draws', label:'核对真实抽中的训练模板',
    description:result.value.template_draws ? '实际抽中数、重用与源行覆盖' : '本实验未保存抽样凭证'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-block-stress', label:'核对留出分段敏感性',
    description:result.value.block_stress ? '留出按固定分段去重，比较删掉一段会怎样' : '本实验未记录分段敏感性'}] : []),
  ...(result.value?.method===BASIC_CRITERIA_METHOD ? [{id:'quality-empirical-w1', label:'核对完整分布距离',
    description:result.value.empirical_w1 ? '精确原单位距离、标准化尺度和范围外计数' : '历史档只记录原近似'}] : []),
  { id:'quality-sample-support', label:'核对评估样本', description:sampleSupport.value.status==='verified'
    ? '按原实验核对参与行数与重复行次' : '查看本次记录缺少哪些切分证据' },
])
const activeEvidenceSection = computed(() => ['#quality-sample-support','#quality-window-phases','#quality-tail-runs','#quality-near-copy','#quality-increments','#quality-joint-states','#quality-joint-dynamics','#quality-train-regime','#quality-template-draws','#quality-block-stress','#quality-empirical-w1'].includes(route.hash) ? route.hash.slice(1) : qualityHash(route.hash))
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
  { name: '分布差异', value: measure(report.value.wasserstein_mean, number), help: basic.value ? '原 128 分位近似 · 见完整分布距离' : 'Wasserstein · 越低越接近' },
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
.anchor-section,#quality-navigation{scroll-margin-top:16px}.report-lineage-status{margin-top:10px;display:flex;gap:5px 12px;flex-wrap:wrap;align-items:center}.report-lineage-status p{margin:0}
</style>

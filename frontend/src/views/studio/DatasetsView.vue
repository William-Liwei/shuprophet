<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">DATASETS / YOUR DATA FOUNDATION</p><h1>每一份数据，都有来处。</h1><p>管理源数据、生成资产与实验记录，从这里开始下一次探索。</p></div><button v-if="canUpload" class="s-button primary" :disabled="busy || !studio.connected" @click="fileInput?.click()"><el-icon><Upload /></el-icon>{{ busy ? '正在导入…' : '导入 CSV' }}</button><input ref="fileInput" type="file" accept=".csv,text/csv" hidden aria-label="选择要导入的 CSV 文件" @change="upload" /></div>
    <div class="s-import-grid"><button v-if="canUpload" class="s-upload-zone" :disabled="busy || !studio.connected" @click="fileInput?.click()" @dragover.prevent @drop.prevent="drop"><el-icon><UploadFilled /></el-icon><strong>拖入 CSV，开始理解数据</strong><span>UTF-8 · 最多 {{ uploadMax / 1024 / 1024 }} MB · 1–16 个数值变量</span><small>支持时间列自动识别；单一实体的连续序列</small></button><p v-else class="s-info-note">当前工作区只接受内置示例。要导入自己的 CSV，请在本机运行鼠先知。</p><div class="s-demo-options"><span class="s-eyebrow">START WITH A DATASET</span><button v-for="demo in studio.demos" :key="demo.id"  :disabled="busy || !studio.connected" @click="addDemo(demo.id)"><span class="s-demo-icon"><el-icon><component :is="demo.id === 'energy' ? Lightning : Cpu" /></el-icon></span><span><strong>{{ demo.name }}</strong><small>{{ number(demo.rows) }} 行 · {{ demo.channels }} 变量 · 模拟示例</small></span><span>＋</span></button><p v-if="!studio.connected" class="s-muted">连接鼠先知引擎后，可载入示例。</p></div></div>
    <p v-if="quota" class="s-muted">本机已上传 {{ uploadCount }} / {{ quota }} 份 CSV。相同文件不会占用新名额。</p>
    <p v-if="intakeStatus" class="s-info-note" role="status">{{ intakeStatus }}</p>
    <p v-if="uploadError" id="csv-intake-error" class="s-info-note" role="alert">{{ uploadError }}</p>
    <div class="s-section-heading"><h2>数据资产 <span class="s-count">{{ studio.datasets.length }}</span></h2><input v-model="search" class="s-search" aria-label="搜索数据集" placeholder="搜索数据集…" /></div>
    <div v-if="!filtered.length" class="s-panel s-empty"><el-icon><Coin /></el-icon><h3>{{ search ? '没有匹配的数据集' : '数据工作区已就绪' }}</h3><p>{{ search ? '尝试其他关键词。' : '上传自己的数据，或选择一个内置示例。' }}</p></div>
    <div v-else class="s-table-wrap"><table class="s-table"><thead><tr><th>数据集</th><th>来源</th><th>规模</th><th>采样间隔</th><th>创建时间</th><th></th></tr></thead><tbody><tr v-for="dataset in filtered" :key="dataset.id" :class="{ selected: dataset.id === studio.selectedId }"><td><button class="s-table-name" @click="studio.select(dataset.id)"><el-icon><Coin /></el-icon><span>{{ dataset.name }}<small>{{ dataset.source_sha256?.slice?.(0, 12) || '未提供指纹' }}</small></span></button></td><td><span class="s-status" :class="isUploaded(dataset) ? 'completed' : 'planned'">{{ isUploaded(dataset) ? '用户上传' : dataset.source === 'demo' ? '模拟示例' : '未记录' }}</span></td><td>{{ number(dataset.rows) }} 行<small>{{ dataset.columns?.length ?? 0 }} 变量</small></td><td>{{ dataset.sampling || dataset.frequency || '未提供' }}</td><td>{{ date(dataset.created) }}</td><td><button class="s-button small" @click="explore(dataset.id)">探索 →</button> <button v-if="dataset.removable" class="s-button small" type="button" :disabled="busy" :aria-label="'移除 ' + dataset.name" @click="requestRemove(dataset)">移除</button></td></tr></tbody></table></div>
    <el-dialog v-model="removalVisible" title="移除本机导入" width="min(440px,92vw)" :close-on-click-modal="!busy" :close-on-press-escape="!busy">
      <p>从当前工作台移除「{{ removal?.name }}」？磁盘上的原文件不会被删除。已用于实验的文件不能移除。</p>
      <template #footer><button type="button" class="s-button" :disabled="busy" @click="removalVisible = false">取消</button> <button type="button" class="s-button primary" :disabled="busy" @click="confirmRemove">确认移除</button></template>
    </el-dialog>
    <section v-if="studio.selected" class="s-panel" aria-label="所选数据集预览"><div class="s-section-heading"><div><span class="s-eyebrow">DATA PROFILE</span><h2>{{ studio.selected.name }}</h2></div><span class="s-pill">缺失率 {{ percent(studio.selected.missing_ratio) }}</span></div><div v-if="previewData.series.length && previewData.labels.length">
      <div class="s-section-heading">
        <span>数据预览 · {{ number(previewData.labels.length) }} 个采样点</span>
        <label class="s-inline-field">预览变量<select v-model="previewVariable">
          <option v-for="column in studio.selected.columns" :key="column" :value="column">{{ column }}</option>
          <option v-if="studio.selected.columns.length > 1" :value="ALL_PREVIEW_VARIABLES">全部变量</option>
        </select></label>
      </div>
      <StudioChart :option="preview" :height="260" />
      <p v-if="previewVariable === ALL_PREVIEW_VARIABLES" class="s-chart-note">使用同一原始刻度；单位或量级不同的变量建议分开查看。空缺不会补零。</p>
    </div>
    <p v-else class="s-muted" role="status">此数据集暂未提供可用的采样预览，可查看下方列统计。</p>
    <details v-if="sourceEvidence" class="s-source-proof">
      <summary>数据来源凭证</summary>
      <p class="s-chart-note">两个文件同名不代表内容相同。指纹可用于核验，不是署名或匿名证明。</p>
      <div class="s-key-values">
        <div v-for="item in displayedProof" :key="item.key">
          <span>{{ item.label }}</span>
          <code class="s-proof-digest">{{ item.digest }}</code>
          <button v-if="item.digest && hasClipboard" type="button" class="s-button small" :aria-label="'复制' + item.label" @click="copyProof(item)">复制</button>
        </div>
      </div>
      <p class="s-chart-note">凭证 JSON 不包含原始观测值、文件名、访问令牌与工作区地址；包含变量名，分享前请检查。</p>
      <button type="button" class="s-button small" @click="downloadProof">下载数据凭证 JSON</button>
      <p class="s-chart-note" role="status">{{ proofStatus }}</p>
    </details>
    <div v-if="studio.selected.warnings?.length" class="s-info-note"><el-icon><InfoFilled /></el-icon><div><p v-for="note in studio.selected.warnings" :key="note">{{ note }}</p></div></div><div class="s-table-wrap"><table class="s-table"><thead><tr><th>变量</th><th>均值</th><th>标准差</th><th>最小值</th><th>最大值</th><th>缺失</th></tr></thead><tbody><tr v-for="column in studio.selected.statistics" :key="column.name"><td>{{ column.name }}</td><td>{{ number(column.mean) }}</td><td>{{ number(column.std) }}</td><td>{{ number(column.min) }}</td><td>{{ number(column.max) }}</td><td>{{ column.missing }}</td></tr></tbody></table></div></section>
    <details v-if="studio.selected && otherDatasets.length" class="s-panel s-profile-compare">
      <summary>对照两份数据概况</summary>
      <label class="s-field">对照数据集<select v-model="referenceId" aria-label="对照数据集">
        <option value="">请选择一份数据集</option>
        <option v-for="item in otherDatasets" :key="item.id" :value="item.id">{{ item.name }} · {{ item.id }}</option>
      </select></label>
      <template v-if="profileComparison">
        <p class="s-muted">当前：{{ studio.selected.name }} · 对照：{{ referenceDataset.name }} · 严格同名变量 {{ profileComparison.matching }} 个</p>
        <dl class="s-key-values">
          <div><dt>数据行（当前 / 对照）</dt><dd>{{ number(profileComparison.rows[0]) }} / {{ number(profileComparison.rows[1]) }}</dd></div>
          <div><dt>采样间隔（当前 / 对照）</dt><dd>{{ profileComparison.sampling[0] || '未提供' }} / {{ profileComparison.sampling[1] || '未提供' }}</dd></div>
          <div><dt>{{ studio.capabilities?.engine === 'basic' ? '数值矩阵指纹' : '引擎来源指纹' }}</dt><dd>{{ comparisonLabel(profileComparison.sourceDiff) }}</dd></div>
          <div><dt>原始 CSV 字节指纹</dt><dd>{{ comparisonLabel(profileComparison.byteDiff) }}</dd></div>
        </dl>
        <div class="s-table-wrap"><table class="s-table"><caption>严格按列名对齐的均值与分布范围</caption>
          <thead><tr><th scope="col">变量</th><th scope="col">当前均值</th><th scope="col">对照均值</th><th scope="col">均值差（对照−当前）</th><th scope="col">当前 / 对照范围</th></tr></thead>
          <tbody><tr v-for="row in profileComparison.columns" :key="row.name"><th scope="row">{{ row.name }}</th>
            <td>{{ row.inLeft ? number(row.base?.mean) : '当前无此列' }}</td>
            <td>{{ row.inRight ? number(row.reference?.mean) : '对照无此列' }}</td>
            <td>{{ number(row.meanChange) }}</td>
            <td>{{ range(row.base) }} / {{ range(row.reference) }}</td>
          </tr></tbody>
        </table></div>
        <p class="s-chart-note">这是汇总统计对照，不会对齐时间、推断单位或改变数据。比较前请确认同名变量的单位和统计范围一致。</p>
      </template>
    </details>
    <section class="s-panel"><div class="s-section-heading"><h2>实验与生成资产</h2><span>配置、来源和结果一起保存</span></div><div v-if="!studio.jobs.length" class="s-empty compact"><p>结构发现与生成任务完成后，会显示在这里。</p></div><div v-else class="s-table-wrap"><table class="s-table"><thead><tr><th>实验</th><th>源数据</th><th>状态</th><th>时间</th><th></th></tr></thead><tbody><tr v-for="job in studio.jobs" :key="job.id"><td>{{ job.kind === 'discover' ? '结构发现' : '合成数据集' }}<small>{{ job.id.slice(0, 8) }} · seed {{ job.config.seed }}</small></td><td>{{ studio.datasets.find(d => d.id === job.config.dataset_id)?.name || '—' }}</td><td><span :class="['s-status', job.status]">{{ status[job.status] }}</span></td><td>{{ date(job.created) }}</td><td><div class="s-actions"><button class="s-button small" @click="openJob(job)">查看</button><button v-if="job.kind === 'generate' && job.status === 'completed'" class="s-button small" @click="studio.download(job.id)">导出</button></div></td></tr></tbody></table></div></section>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Upload, UploadFilled, Lightning, Cpu, Coin, InfoFilled } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import { lines, number, percent, date } from '../../components/studio/chartOptions'
import { datasetProfileCompare } from '../../utils/datasetProfileCompare.mjs'
import { datasetEvidence } from '../../utils/datasetEvidence.mjs'
import { checkDatasetCsv } from '../../utils/datasetIntakeChecks.mjs'
import { ALL_PREVIEW_VARIABLES, datasetPreviewSeries } from '../../utils/datasetPreviewSeries.mjs'
const studio = useStudioStore(), router = useRouter(), fileInput = ref(null), busy = ref(false), search = ref(''), uploadError = ref(''), previewVariable = ref('')
const referenceId = ref('')
const otherDatasets = computed(() => studio.datasets.filter(item => item.id !== studio.selectedId))
const referenceDataset = computed(() => otherDatasets.value.find(item => item.id === referenceId.value))
const profileComparison = computed(() => datasetProfileCompare(studio.selected,referenceDataset.value,studio.capabilities?.engine))
watch(otherDatasets, items => { if (referenceId.value && !items.some(item=>item.id===referenceId.value)) referenceId.value='' })
const comparisonLabel = unequal => unequal === null ? '缺少可比指纹' : unequal ? '不同' : '相同'
const range = item => Number.isFinite(item?.min) && Number.isFinite(item?.max) && item.min<=item.max
  ? number(item.min) + ' 至 ' + number(item.max) : '—'
const removal = ref(null), removalVisible = ref(false), intakeStatus = ref('')
const quota = computed(() => Number.isInteger(studio.capabilities?.dataset_upload?.max_datasets) ? studio.capabilities.dataset_upload.max_datasets : null)
const uploadCount = computed(() => studio.datasets.filter(isUploaded).length)
function requestRemove(dataset) {
  if (busy.value || !dataset?.removable) return
  removal.value = dataset; removalVisible.value = true
}
async function confirmRemove() {
  const requested = removal.value
  if (busy.value || !requested?.id) return
  intakeStatus.value = ''; busy.value = true
  try {
    if (await studio.removeUpload(requested.id)) {
      removalVisible.value = false
      intakeStatus.value = '已从工作台移除「' + requested.name + '」，原文件未更改。'
    }
  } catch { removalVisible.value = false }
  finally { busy.value = false }
}
const canUpload = computed(() => studio.capabilities?.dataset_upload?.available !== false)
const uploadMax = computed(() => {
  const max = studio.capabilities?.dataset_upload?.max_file_bytes
  return Number.isSafeInteger(max) && max > 0 ? Math.min(max, 10 * 1024 * 1024) : 10 * 1024 * 1024
})
const isUploaded = dataset => ['upload', 'user_upload'].includes(dataset.source)
const proofStatus = ref('')
const sourceEvidence = computed(() => datasetEvidence(studio.selected, studio.capabilities?.engine))
const hasClipboard = Boolean(globalThis.navigator?.clipboard)
const displayedProof = computed(() => {
  const e = sourceEvidence.value
  if (!e) return []
  const rows = [{ key:'source', label:e.engine === 'basic' ? '数值矩阵指纹' : '引擎来源指纹', digest:e.source_sha256 ?? '' }]
  if (e.source_csv_sha256) rows.push({ key:'csv', label:'原始 CSV 字节指纹', digest:e.source_csv_sha256 })
  return rows.filter(item => item.digest)
})
watch(() => studio.selectedId, () => { proofStatus.value = '' })
async function copyProof(item) {
  const id = studio.selectedId
  if (!item?.digest) return
  try {
    await navigator.clipboard.writeText(item.digest)
    if (id === studio.selectedId) proofStatus.value = '已复制' + item.label + '。'
  } catch {
    if (id === studio.selectedId) proofStatus.value = '未能自动复制；可以选中完整指纹后手动复制。'
  }
}
function downloadProof() {
  const evidence = sourceEvidence.value
  if (!evidence) return
  const payload = new Blob([JSON.stringify(evidence, null, 2) + '\n'],{type:'application/json;charset=UTF-8'})
  const url = URL.createObjectURL(payload), link = document.createElement('a')
  link.href = url; link.download = 'shuprophet-data-evidence.json'
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url),1000)
  proofStatus.value = '已下载本机数据凭证。'
}
const status = { completed: '已完成', failed: '失败', queued: '等待中', running: '运行中' }
const filtered = computed(() => studio.datasets.filter(d => d.name.toLowerCase().includes(search.value.toLowerCase())))
watch(() => [studio.selected?.id, studio.selected?.columns], ([id, columns], previous) => {
  if (id !== previous?.[0] || (!columns?.includes(previewVariable.value) && previewVariable.value !== ALL_PREVIEW_VARIABLES)) {
    previewVariable.value = columns?.[0] || ''
  }
}, { immediate: true })
const previewData = computed(() => datasetPreviewSeries(studio.selected, previewVariable.value))
const preview = computed(() => lines(previewData.value.series, previewData.value.labels))
async function addDemo(id) {
  if (!studio.connected || busy.value) return
  uploadError.value = ''; busy.value = true
  try { await studio.addDemo(id) } catch { /* engine error banner */ } finally { busy.value = false }
}
async function accept(files) {
  if (!files?.length || busy.value || !canUpload.value) return
  uploadError.value = ''; intakeStatus.value = ''
  if (!studio.connected) { uploadError.value = '请先连接鼠先知引擎，再导入文件。'; return }
  if (files.length !== 1) { uploadError.value = '请一次导入一个 CSV 文件。'; return }
  busy.value = true
  try {
    const check = await checkDatasetCsv(files[0], uploadMax.value)
    if (check.error) { uploadError.value = check.error; return }
    const uploaded = await studio.upload(files[0])
    if (uploaded?.duplicate) intakeStatus.value = '已复用相同文件「' + uploaded.name + '」，未占用新名额。'
  } catch { /* engine error banner */ } finally { busy.value = false }
}
function upload(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = '' // Let the same file be chosen again after a failed check or request.
  return accept(files)
}
const drop = event => accept(Array.from(event.dataTransfer?.files || []))
function explore(id) { studio.select(id); router.push('/discover') }
function openJob(job) { studio.openJob(job); router.push(job.kind === 'discover' ? '/discover' : '/evaluate') }
</script>

<style scoped>
.s-source-proof{margin:1rem 0;padding:.75rem 0;border-block:1px solid var(--s-line,#ccd9d2)}
.s-profile-compare summary, .s-source-proof summary{cursor:pointer;font-weight:650}
.s-proof-digest{display:block;overflow-wrap:anywhere;font-size:.82rem;margin:.35rem 0}
</style>

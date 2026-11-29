<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">DATASETS / YOUR DATA FOUNDATION</p><h1>每一份数据，都有来处。</h1><p>管理源数据、生成资产与实验记录，从这里开始下一次探索。</p></div><button v-if="canUpload" class="s-button primary" :disabled="busy || !studio.connected" @click="fileInput?.click()"><el-icon><Upload /></el-icon>{{ busy ? '正在导入…' : '导入 CSV' }}</button><input ref="fileInput" type="file" :accept="timeRepairEnabled ? '.csv,.tsv,text/csv,text/tab-separated-values' : '.csv,text/csv'" hidden aria-label="选择要导入的 CSV 文件" @change="upload" /></div>
    <div class="s-import-grid"><button v-if="canUpload" class="s-upload-zone" :disabled="busy || !studio.connected" @click="fileInput?.click()" @dragover.prevent @drop.prevent="drop"><el-icon><UploadFilled /></el-icon><strong>拖入 CSV，开始理解数据</strong><span>UTF-8 · 最多 {{ uploadMax / 1024 / 1024 }} MB · 1–16 个数值变量</span><small>支持时间列自动识别；单一实体的连续序列</small></button><p v-else class="s-info-note">当前工作区只接受内置示例。要导入自己的 CSV，请在本机运行鼠先知。</p><div class="s-demo-options"><span class="s-eyebrow">START WITH A DATASET</span><button v-for="demo in studio.demos" :key="demo.id"  :disabled="busy || !studio.connected" @click="addDemo(demo.id)"><span class="s-demo-icon"><el-icon><component :is="demo.id === 'energy' ? Lightning : Cpu" /></el-icon></span><span><strong>{{ demo.name }}</strong><small>{{ number(demo.rows) }} 行 · {{ demo.channels }} 变量 · 模拟示例</small></span><span>＋</span></button><p v-if="!studio.connected" class="s-muted">连接鼠先知引擎后，可载入示例。</p></div></div>
    <p v-if="quota" class="s-muted">本机已上传 {{ uploadCount }} / {{ quota }} 份 CSV。相同文件不会占用新名额。</p>
    <p v-if="intakeStatus" class="s-info-note" role="status">{{ intakeStatus }}</p>
    <p v-if="uploadError" id="csv-intake-error" class="s-info-note" role="alert">{{ uploadError }}</p>
    <DatasetSchemaDrift v-if="sliceAvailable && studio.capabilities?.dataset_upload?.schema_drift_ui === true && studio.datasets.some(canReviewSchema)"
      :key="'drift'+studio.workspaceEpoch" :assets="studio.datasets" :inspect="studio.previewDatasetIntake" />
    <DatasetSchemaIntake v-if="timeRepairEnabled && studio.capabilities?.dataset_upload?.time_column_ui === true" :key="'schema'+studio.workspaceEpoch"
      :max-bytes="uploadMax" :inspect="studio.previewDatasetIntake" :save="studio.upload" />
    <CsvNumericIntegrity v-if="sliceAvailable" :key="'numeric'+studio.workspaceEpoch" :routed="numericRouted" />
    <CsvDelimiterCopy v-if="timeRepairEnabled" :key="'delimiter'+studio.workspaceEpoch" :max-bytes="uploadMax" :routed="delimiterRouted" />
    <CsvTimeRepair v-if="timeRepairEnabled" :key="studio.workspaceEpoch" :max-bytes="uploadMax" :rejected="timeRejected" />
    <DatasetBookmark :result="bookmark" :checking="bookmarkChecking" @use="useBookmarkedDataset" @explore="exploreBookmarkedDataset" @dismiss="closeBookmark" />
    <DatasetWorkingSet v-if="basicWorkingSet" :key="studio.workspaceEpoch" :rows="shortlistRows" :connected="studio.connected"
      :limit="WORKING_SET_LIMIT" :write-blocked="shortlistWriteBlocked" @locate="showDatasetRow" @move="moveShortlist" @remove="removeShortlist">
      <WorkingSetPortability :marks="shortlist" :registry="studio.datasets" :connected="studio.connected" :recover="recoverShortlist" />
    </DatasetWorkingSet>
    <section class="s-panel s-asset-index" aria-labelledby="asset-index-heading">
      <div class="s-section-heading"><h2 id="asset-index-heading">数据资产 <span class="s-count">{{ studio.datasets.length }}</span></h2></div>
      <div class="s-asset-controls">
        <label>查找数据集<input v-model="search" class="s-search" aria-label="搜索数据集" placeholder="名称、变量或指纹…" aria-describedby="asset-search-hint" /></label>
        <label>来源<select v-model="sourceFilter" aria-label="数据集来源"><option value="all">所有来源</option><option value="upload">用户上传</option><option value="demo">模拟示例</option><option value="other">其他或未记录</option></select></label>
        <label>排序<select v-model="sortOrder" aria-label="数据集排序"><option value="newest">最新优先</option><option value="name">名称顺序</option><option value="rows">行数由多到少</option></select></label>
      </div>
      <p v-if="basicWorkingSet" class="s-chart-note">用「加入清单」暂存待对照的来源，不影响当前实验。{{ shortlist.length >= WORKING_SET_LIMIT ? '清单已满，可先移出一项。' : '' }}</p>
      <p id="asset-search-hint" class="s-chart-note">指纹可输入原始 CSV 或数值矩阵 SHA-256 的前 6 位以上。</p>
      <div class="s-section-heading">
        <p class="s-muted" role="status">显示 {{ number(filtered.length) }} / {{ number(studio.datasets.length) }} 份数据集</p>
        <button v-if="hasFilters || sortOrder !== 'newest'" type="button" class="s-button small" @click="resetFinder">重置查找条件</button>
      </div>
      <p v-if="activeOutOfView" class="s-chart-note">当前仍使用「{{ studio.selected.name }}」。筛选不会切换数据。
        <button type="button" class="s-button small" @click="showActiveDataset">显示当前数据集</button>
      </p>
    </section>
    <div v-if="!filtered.length" class="s-panel s-empty"><el-icon><Coin /></el-icon><h3>{{ hasFilters ? '没有匹配的数据集' : '数据工作区已就绪' }}</h3><p>{{ hasFilters ? '尝试其他关键词或来源。' : '上传自己的数据，或选择一个内置示例。' }}</p></div>
    <div v-else class="s-table-wrap"><table class="s-table"><thead><tr><th>数据集</th><th>来源</th><th>规模</th><th>采样间隔</th><th>创建时间</th><th></th></tr></thead><tbody><tr v-for="dataset in filtered" :key="dataset.id" :class="{ selected: dataset.id === studio.selectedId }"><td><button class="s-table-name" :aria-current="dataset.id === studio.selectedId ? 'true' : undefined" :data-dataset-id="dataset.id" @click="chooseDataset(dataset.id)"><el-icon><Coin /></el-icon><span>{{ dataset.name }}<small>{{ dataset.source_sha256?.slice?.(0, 12) || '未提供指纹' }}</small></span></button></td><td><span class="s-status" :class="isUploaded(dataset) ? 'completed' : 'planned'">{{ isUploaded(dataset) ? '用户上传' : dataset.source === 'demo' ? '模拟示例' : '未记录' }}</span></td><td>{{ number(dataset.rows) }} 行<small>{{ dataset.columns?.length ?? 0 }} 变量</small></td><td>{{ dataset.sampling || dataset.frequency || '未提供' }}</td><td>{{ date(dataset.created) }}</td><td><button class="s-button small" @click="explore(dataset.id)">探索 →</button> <button v-if="basicWorkingSet && workingIdentity(dataset)" class="s-button small" type="button" :disabled="!studio.connected || (shortlistConflict(dataset) || (!isShortlisted(dataset) && shortlist.length >= WORKING_SET_LIMIT))" :aria-label="(shortlistConflict(dataset) ? '已有不可核对的清单项 ' : isShortlisted(dataset) ? '从清单移出 ' : '加入清单 ') + dataset.name" @click="toggleShortlist(dataset)">{{ shortlistConflict(dataset) ? '需核对原项' : isShortlisted(dataset) ? '清单✓' : '加入清单' }}</button> <button v-if="dataset.removable" class="s-button small" type="button" :disabled="busy" :aria-label="'移除 ' + dataset.name" @click="requestRemove(dataset)">移除</button></td></tr></tbody></table></div>
    <DatasetIntakeReview v-model="reviewVisible" :review="review" :busy="busy" :issue="reviewIssue"
      @clear="clearReview" @existing="openReviewedDataset" @retain="retainReviewedDataset" />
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
    <p v-if="studio.selected.source_schema" class="s-info-note" role="note">
      原始 CSV 手动时间列：第 {{ studio.selected.source_schema.time_column }} 列 · {{ studio.selected.source_schema.header }}。已核验时间升序；此列不是生成变量。
    </p>
    <DatasetCsvCopy v-if="csvCopyAvailable" :key="[studio.workspaceEpoch, studio.selected.id, studio.selected.source_csv_sha256].join(':')"
      :dataset="studio.selected" :load-preview="studio.previewDatasetCsvCopy" />
    <DatasetContiguousSlice v-if="sliceAvailable && canSliceAsset(studio.selected)"
      :key="'slice:'+studio.workspaceEpoch+':'+studio.selected.id+':'+studio.selected.source_csv_sha256" :asset="studio.selected" />
    <DatasetTimeOverlap v-if="sliceAvailable && canAlignAsset(studio.selected) && studio.datasets.some(d=>d.id!==studio.selected.id && canAlignAsset(d))"
      :key="'overlap:'+studio.workspaceEpoch+':'+studio.selected.id+':'+studio.selected.source_csv_sha256" :asset="studio.selected" :registry="studio.datasets" />
    <DatasetCadenceReview v-if="studio.capabilities?.engine==='basic' && isUploaded(studio.selected)"
      :key="studio.selected.id" :dataset="studio.selected" />
    <DatasetLagAlignment v-if="studio.capabilities?.engine==='basic' && studio.capabilities.dataset_lag_alignment?.max_radius > 0 && studio.selected.columns?.length > 1 && studio.selected.source_sha256"
      :key="studio.workspaceEpoch + ':' + studio.selected.id" :dataset="studio.selected" :connected="studio.connected"
      :max-radius="studio.capabilities.dataset_lag_alignment.max_radius" :load="studio.loadLagAlignment" />
    <details v-if="bookmarkLink" class="s-source-proof">
      <summary>这份数据集的书签</summary>
      <p class="s-chart-note">链接只含本工作区的数据集标识，不含文件名、观测值或令牌。记录若被移除或本机基础版重启，链接可能失效。</p>
      <label class="s-field">数据集书签地址<input ref="bookmarkInput" type="url" :value="bookmarkLink" readonly /></label>
      <button v-if="hasClipboard" type="button" class="s-button small" @click="copyBookmark">复制数据集书签</button>
      <p v-if="bookmarkStatus" class="s-chart-note" role="status">{{ bookmarkStatus }}</p>
    </details>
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
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Upload, UploadFilled, Lightning, Cpu, Coin, InfoFilled } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import DatasetIntakeReview from '../../components/studio/DatasetIntakeReview.vue'
import DatasetSchemaDrift from '../../components/studio/DatasetSchemaDrift.vue'
import { canReviewSchema } from '../../utils/csvSchemaDrift.mjs'
import DatasetSchemaIntake from '../../components/studio/DatasetSchemaIntake.vue'
import CsvNumericIntegrity from '../../components/studio/CsvNumericIntegrity.vue'
import CsvDelimiterCopy from '../../components/studio/CsvDelimiterCopy.vue'
import CsvTimeRepair from '../../components/studio/CsvTimeRepair.vue'
import DatasetBookmark from '../../components/studio/DatasetBookmark.vue'
import DatasetContiguousSlice from '../../components/studio/DatasetContiguousSlice.vue'
import { canSliceAsset } from '../../utils/contiguousCsvSlice.mjs'
import DatasetTimeOverlap from '../../components/studio/DatasetTimeOverlap.vue'
import { canAlignAsset } from '../../utils/csvTimeOverlap.mjs'
import DatasetCadenceReview from '../../components/studio/DatasetCadenceReview.vue'
import DatasetCsvCopy from '../../components/studio/DatasetCsvCopy.vue'
import { eligibleCsvCopy } from '../../utils/datasetCsvCopy.mjs'
import { workspaceAddressScope } from '../../utils/workspaceConnection.mjs'
import DatasetWorkingSet from '../../components/studio/DatasetWorkingSet.vue'
import WorkingSetPortability from '../../components/studio/WorkingSetPortability.vue'
import { previewWorkingSet } from '../../utils/workingSetPortability.mjs'
import DatasetLagAlignment from '../../components/studio/DatasetLagAlignment.vue'
import { lines, number, percent, date } from '../../components/studio/chartOptions'
import { datasetAssetIndex, datasetSource } from '../../utils/datasetAssetIndex.mjs'
import { datasetProfileCompare } from '../../utils/datasetProfileCompare.mjs'
import { datasetEvidence } from '../../utils/datasetEvidence.mjs'
import { checkDatasetCsv } from '../../utils/datasetIntakeChecks.mjs'
import { intakeReview } from '../../utils/datasetIntakeReview.mjs'
import { datasetBookmark, exactDatasetRoute } from '../../utils/datasetBookmark.mjs'
import { WORKING_SET_KEY, WORKING_SET_LIMIT, workingIdentity, workingRows, readWorkingSet } from '../../utils/datasetWorkingSet.mjs'
import { ALL_PREVIEW_VARIABLES, datasetPreviewSeries } from '../../utils/datasetPreviewSeries.mjs'
const studio = useStudioStore(), route = useRoute(), router = useRouter(), fileInput = ref(null), busy = ref(false), search = ref(''), uploadError = ref(''), previewVariable = ref('')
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
const timeRejected = shallowRef(null), delimiterRouted = shallowRef(null), numericRouted = shallowRef(null)
const timeRepairEnabled = computed(() => studio.connected && studio.capabilities?.engine === 'basic' &&
  studio.capabilities?.dataset_upload?.available === true && workspaceAddressScope(window.location.hostname) === 'loopback')
const sliceAvailable = computed(() => timeRepairEnabled.value && Boolean(globalThis.crypto?.subtle))
const isUploaded = dataset => datasetSource(dataset) === 'upload'
const csvCopyAvailable = computed(() => studio.connected && studio.capabilities?.engine === 'basic' &&
  studio.capabilities?.dataset_upload?.copy_preview === true && workspaceAddressScope(window.location.hostname) === 'loopback' &&
  eligibleCsvCopy(studio.selected))

const proofStatus = ref('')
const sourceEvidence = computed(() => datasetEvidence(studio.selected, studio.capabilities?.engine))
const hasClipboard = Boolean(globalThis.navigator?.clipboard)
const bookmarkStatus = ref(''), bookmarkInput = ref(null)
const bookmark = computed(() => datasetBookmark(route.query.asset, studio.datasets,
  { connected:studio.connected, loading:studio.loading && !studio.connected }))
const bookmarkLink = computed(() => {
  const target = exactDatasetRoute(studio.selected?.id)
  return target ? new URL(router.resolve(target).href, window.location.origin).href : ''
})
watch(bookmarkLink, () => { bookmarkStatus.value = '' })
async function copyBookmark() {
  const url = bookmarkLink.value
  try {
    await navigator.clipboard.writeText(url)
    if (bookmarkLink.value === url) bookmarkStatus.value = '已复制当前数据集的工作区书签。'
  } catch {
    if (bookmarkLink.value !== url) return
    bookmarkInput.value?.focus(); bookmarkInput.value?.select()
    bookmarkStatus.value = '无法自动复制，已选中地址，可以手动复制。'
  }
}
const bookmarkChecking = ref(false)
function closeBookmark() { return router.replace('/datasets') }
async function acceptBookmark(id, explore) {
  if (bookmarkChecking.value || bookmark.value.state !== 'found' || bookmark.value.dataset.id !== id) return
  const epoch = studio.workspaceEpoch
  bookmarkChecking.value = true
  try {
    await studio.refresh()
    if (route.path !== '/datasets' || studio.workspaceEpoch !== epoch ||
      bookmark.value.state !== 'found' || bookmark.value.dataset.id !== id) return
    chooseDataset(id)
    if (explore) await router.push('/discover')
    else { await closeBookmark(); await showActiveDataset() }
  } finally { bookmarkChecking.value = false }
}
const useBookmarkedDataset = id => acceptBookmark(id, false)
const exploreBookmarkedDataset = id => acceptBookmark(id, true)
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
const sourceFilter = ref('all'), sortOrder = ref('newest')
const hasFilters = computed(() => Boolean(search.value.trim() || sourceFilter.value !== 'all'))
const filtered = computed(() => datasetAssetIndex(studio.datasets, { search: search.value, source: sourceFilter.value, sort: sortOrder.value }))
const activeOutOfView = computed(() => studio.selected && !filtered.value.some(dataset => dataset.id === studio.selectedId))
function resetFinder() { search.value = ''; sourceFilter.value = 'all'; sortOrder.value = 'newest' }
function chooseDataset(id) { if (id !== studio.selectedId) studio.select(id) }
const basicWorkingSet = computed(()=>studio.capabilities?.engine==='basic')
const shortlist = ref([]), shortlistWriteBlocked = ref(false)
try { shortlist.value = readWorkingSet(sessionStorage.getItem(WORKING_SET_KEY)) }
catch { shortlistWriteBlocked.value = true }
function saveShortlist(items) {
  shortlist.value = items
  try { sessionStorage.setItem(WORKING_SET_KEY, JSON.stringify(items)); shortlistWriteBlocked.value = false }
  catch { shortlistWriteBlocked.value = true }
}
function recoverShortlist(manifest,stamp) {
  if (!studio.connected || !basicWorkingSet.value) return false
  const plan=previewWorkingSet(manifest,shortlist.value,studio.datasets)
  if(plan.stamp!==stamp || plan.over || plan.same || !plan.eligible)return false
  try {
    const stored=readWorkingSet(sessionStorage.getItem(WORKING_SET_KEY))
    if(JSON.stringify(stored)!==JSON.stringify(shortlist.value)) return false
    sessionStorage.setItem(WORKING_SET_KEY,JSON.stringify(plan.after))
  } catch { return false }
  shortlist.value=plan.after;shortlistWriteBlocked.value=false
  return true
}
watch(()=>studio.workspaceEpoch,()=>saveShortlist([]),{flush:'sync'})
const shortlistRows = computed(()=>workingRows(shortlist.value,studio.datasets))
const isShortlisted = dataset => shortlist.value.some(row=>row.id===dataset.id && row.evidence===workingIdentity(dataset)?.evidence)
const shortlistConflict = dataset => !isShortlisted(dataset) && shortlist.value.some(row=>row.id===dataset.id)
function removeShortlist(id) { saveShortlist(shortlist.value.filter(row=>row.id!==id)) }
function toggleShortlist(dataset) {
  const mark = workingIdentity(dataset)
  if (!studio.connected || !basicWorkingSet.value || !mark) return
  if (shortlistConflict(dataset)) return
  if (isShortlisted(dataset)) return removeShortlist(mark.id)
  if (shortlist.value.length<WORKING_SET_LIMIT) saveShortlist([...shortlist.value,mark])
}
function moveShortlist(index, delta) {
  if (index+delta<0 || index>=shortlist.value.length || index+delta>=shortlist.value.length) return
  const list=[...shortlist.value]
  ;[list[index],list[index+delta]]=[list[index+delta],list[index]]
  saveShortlist(list)
}
async function showDatasetRow(id) {
  search.value = ''; sourceFilter.value = 'all'
  await nextTick()
  Array.from(document.querySelectorAll('[data-dataset-id]')).find(el => el.dataset.datasetId === id)?.focus()
}
function showActiveDataset() { return showDatasetRow(studio.selectedId) }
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
const reviewVisible = ref(false), review = shallowRef(null), pendingFile = shallowRef(null), reviewIssue = ref('')
let previewController = null, intakeOperation = 0
function clearReview() {
  if (reviewVisible.value) return
  review.value = null; pendingFile.value = null; reviewIssue.value = ''
}
function invalidateIntake() {
  intakeOperation++; timeRejected.value = null; delimiterRouted.value = null; numericRouted.value = null
  previewController?.abort(); previewController = null
  busy.value = false; reviewVisible.value = false; clearReview()
}
watch(() => studio.workspaceEpoch, invalidateIntake, { flush:'sync' })
onBeforeUnmount(invalidateIntake)
async function openReviewedDataset(id) {
  if (busy.value || !review.value?.matches.some(x => x.id === id)) return
  const op = ++intakeOperation
  busy.value = true; reviewIssue.value = ''
  try {
    await studio.refresh()
    if (op !== intakeOperation) return
    if (!studio.connected || !studio.datasets.some(item => item.id === id)) {
      reviewIssue.value = '找不到这条记录，可能已由另一标签页移除；可取消后重新核对。'
      return
    }
    chooseDataset(id); reviewVisible.value = false
    intakeStatus.value = '已打开已有记录，没有导入新文件。'
  } finally { if (op === intakeOperation) busy.value = false }
}
async function retainReviewedDataset() {
  if (busy.value || !pendingFile.value || !review.value || review.value.matches.some(x => x.match === 'bytes')
    || review.value.quota.used >= review.value.quota.limit) return
  const op = ++intakeOperation
  busy.value = true; reviewIssue.value = ''
  try {
    const uploaded = await studio.upload(pendingFile.value, { selectDuplicate:false })
    if (op !== intakeOperation) return
    if (uploaded?.duplicate) {
      reviewIssue.value = '另一标签页已导入完全相同的文件。没有创建副本；可取消后重新核对。'
      return
    }
    reviewVisible.value = false
    intakeStatus.value = '已单独保留新文件，没有覆盖此前的记录或实验。'
  } catch (error) {
    if (op === intakeOperation) reviewIssue.value = error.response?.data?.error || '当前无法导入，文件未确认加入。'
  } finally { if (op === intakeOperation) busy.value = false }
}
async function accept(files) {
  if (!files?.length || busy.value || reviewVisible.value || !canUpload.value) return
  uploadError.value = ''; intakeStatus.value = ''; timeRejected.value = null; delimiterRouted.value = null; numericRouted.value = null
  if (!studio.connected) { uploadError.value = '请先连接鼠先知引擎，再导入文件。'; return }
  if (files.length !== 1) { uploadError.value = '请一次导入一个 CSV 文件。'; return }
  const op = ++intakeOperation
  if(timeRepairEnabled.value && /\.tsv$/iu.test(files[0].name)){
    delimiterRouted.value=files[0];intakeStatus.value='TSV 已交给本机结构转换工具，不会上传。';return
  }
  const localPreview = studio.capabilities?.engine === 'basic' && studio.capabilities.dataset_upload?.intake_preview === true
  busy.value = true
  try {
    const check = await checkDatasetCsv(files[0], uploadMax.value)
    if (op !== intakeOperation) return
    if (check.error) {
      if(timeRepairEnabled.value && check.code==='alternate-delimiter'){
        delimiterRouted.value=files[0];intakeStatus.value='检测到制表符或分号，可先核对转换副本；未上传。'
      } else uploadError.value=check.error
      return
    }
    if (localPreview) {
      previewController = new AbortController()
      const inspected = intakeReview(await studio.previewDatasetIntake(files[0], { signal:previewController.signal }))
      if (op !== intakeOperation) return
      if (!inspected) { uploadError.value = '本机预检结果不完整；没有导入文件。请重新核对。'; return }
      if (inspected.matches.length || inspected.quota.used >= inspected.quota.limit) {
        reviewIssue.value = ''; pendingFile.value = files[0]; review.value = inspected; reviewVisible.value = true
        return
      }
    }
    const uploaded = await studio.upload(files[0], { selectDuplicate:!localPreview })
    if (op !== intakeOperation) return
    if (uploaded?.duplicate) intakeStatus.value = localPreview
      ? '另一标签页已导入完全相同的文件。没有创建副本，也没有切换数据集。'
      : '已复用相同文件「' + uploaded.name + '」，未占用新名额。'
  } catch (error) {
    if (op === intakeOperation && localPreview) {
      const message=error.response?.data?.error
      uploadError.value=message || '本机校验未完成。请确认引擎已连接后重试。'
      if(timeRepairEnabled.value && typeof message==='string' && message.startsWith('时间列必须从早到晚严格递增。'))timeRejected.value=files[0]
      if(sliceAvailable.value && typeof message==='string' &&
        (/^(基础版要求数值列完整|数值超出基础版支持范围)/u.test(message) || /^CSV 第 \d+ 行有 \d+ 列/u.test(message)))numericRouted.value=files[0]
    }
  } finally { if (op === intakeOperation) { previewController = null; busy.value = false } }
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
.s-asset-controls{display:grid;grid-template-columns:minmax(0,2fr) repeat(2,minmax(0,1fr));gap:.85rem}
.s-asset-controls label{display:grid;gap:.35rem;align-content:start}
.s-asset-controls input,.s-asset-controls select{min-width:0;width:100%;min-height:44px}
.s-asset-index .s-section-heading:last-child{margin-bottom:0}
@media(max-width:650px){.s-asset-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.s-asset-controls label:first-child{grid-column:1/-1}}
.s-source-proof{margin:1rem 0;padding:.75rem 0;border-block:1px solid var(--s-line,#ccd9d2)}
.s-profile-compare summary, .s-source-proof summary{cursor:pointer;font-weight:650}
.s-proof-digest{display:block;overflow-wrap:anywhere;font-size:.82rem;margin:.35rem 0}
</style>

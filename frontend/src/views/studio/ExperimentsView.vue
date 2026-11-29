<template>
  <div class="s-page">
    <div class="s-page-heading">
      <div><p class="s-eyebrow">EXPERIMENT LOG</p><h1>实验记录</h1><p>找回结构实验、生成配方和质量报告。记录较早时，可通过实验编号查看。</p></div>
      <div class="s-actions experiment-heading-actions">
        <button v-if="!comparisonOpen" type="button" class="s-button" @click="openComparison">对照生成实验</button>
        <RouterLink to="/discover" class="s-button">开启结构实验 →</RouterLink>
      </div>
    </div>
    <aside v-if="studio.jobQuota" class="s-panel lifecycle-capacity" aria-label="基础版实验名额">
      <h2>基础版实验名额</h2>
      <p role="status"><strong>已用 {{ studio.jobQuota.used }} / {{ studio.jobQuota.limit }}</strong> · 剩余 {{ studio.jobQuota.remaining }} 个<span v-if="!studio.jobQuota.remaining"> · 新实验暂停提交</span></p>
      <progress :value="studio.jobQuota.used" :max="studio.jobQuota.limit" aria-label="基础版实验名额用量"></progress>
      <p class="s-muted">含所有数据集和内置示例，不受列表筛选影响。记录仅保存在当前服务进程里，重启会清空。</p>
      <p class="s-muted">{{ studio.jobQuota.removable ? '打开单条记录可先核对影响、保存结果，再决定是否移除。' : '当前试玩仅支持读取实验记录，不可移除。' }}</p>
    </aside>
    <p v-if="removalNotice" class="s-panel" role="status">{{ removalNotice }}</p>
    <section v-if="selectedId" ref="detailPanel" class="s-panel s-experiment-detail" aria-label="实验详情" tabindex="-1">
      <div class="s-section-heading"><h2>实验详情</h2><RouterLink :to="closeDetailLocation" class="s-button small">关闭详情</RouterLink></div>
      <p v-if="detailBusy" role="status">正在读取实验详情…</p>
      <div v-else-if="detailError" class="detail-message">
        <p role="status">{{ detailError }}</p>
        <button v-if="retryable" type="button" class="s-button small" @click="getDetails(true)">重试读取此记录</button>
      </div>
      <template v-else-if="record">
        <div class="s-key-values">
          <div><span>编号</span><strong><code>{{ record.id }}</code></strong></div>
          <div><span>类型与状态</span><strong>{{ typeLabel(record.kind) }} · {{ statuses[record.status] }}</strong></div>
          <div><span>数据集</span><strong>{{ experimentDataset(record) }}</strong></div>
          <div><span>创建时间</span><strong>{{ timestamp(record.created) }}</strong></div>
          <div v-if="sourceId"><span>来源结构实验</span><RouterLink :to="jobLocation(sourceId)">{{ sourceId }} →</RouterLink></div>
        </div>
        <JobStatus :job="record" />
        <details>
          <summary>查看实验配方</summary>
          <pre>{{ configPreview }}</pre>
          <button v-if="recipeArtifact" type="button" class="s-button small" @click="downloadRecipe">保存配方 JSON</button>
          <p class="s-muted s-index-note">仅保存记录中的公开参数，不包含数据、模型密钥或质量报告。</p>
        </details>
        <div class="s-actions">
          <button type="button" class="s-button primary" :disabled="!canOpen" @click="openExact">{{ exactLabel }}</button>
          <button v-if="record.kind === 'generate' && record.status === 'completed'" class="s-button" @click="studio.download(record.id)">下载本次数据包</button>
          <button v-if="canCompare" type="button" class="s-button" @click="startFromRecord">{{ compareAction }}</button>
          <button v-if="lineageFilterForDetail" type="button" class="s-button" @click="showRelated">查找同源生成记录</button>
          <button v-if="canCompare && !replayOpen" type="button" class="s-button" @click="replayOpen = true">从记录复跑</button>
          <button type="button" class="s-button" @click="copyRecordLink">复制实验记录链接</button>
          <button v-if="studio.jobQuota?.removable && record.status === 'completed'" type="button" class="s-button lifecycle-open" @click="beginRemoval(record.id)">预览移除这条记录</button>
          <button v-if="record.status === 'queued' || record.status === 'running'" class="s-button" @click="getDetails()">刷新本条状态</button>
        </div>
        <ExperimentReplay v-if="replayOpen && canCompare" :key="record.id" :job="record" @close="replayOpen = false" />
        <ExperimentAnnotations v-if="annotationIdentityForDetail && localAnnotationProcess" :key="localAnnotationProcess+':'+annotationIdentityForDetail.id+':'+annotationIdentityForDetail.created"
          :identity="annotationIdentityForDetail" :saved="matchingAnnotation(annotations,record)" :write="writeAnnotation" />
        <BasicSeedSensitivity v-if="studio.connected && studio.capabilities?.engine==='basic'" :key="studio.workspaceEpoch + ':' + record.id" :anchor="record" :jobs="studio.jobs" />
        <p v-if="copyNotice" class="s-muted s-index-note" role="status">{{ copyNotice }}</p>
        <label v-if="manualLink" class="s-field">手动复制链接<input :value="manualLink" readonly @focus="$event.target.select()" /></label>
        <p v-if="!sourceDatasetVisible" class="s-muted">原始数据不在当前可见的数据集中。已归档的报告或配方仍以服务器返回的这条记录为准。</p>
      </template>
      <p v-else class="s-muted">连接工作区后读取此编号；页面不会把无法访问的实验当成可用结果。</p>
    </section>
    <el-dialog v-model="removalOpen" title="移除本机实验记录" width="min(520px,92vw)"
      :show-close="!removalBusy && !savingArchive" :close-on-click-modal="false" :close-on-press-escape="!removalBusy && !savingArchive"
      @closed="closeRemoval">
      <p v-if="removalLoading" role="status">正在核对这条记录和引用关系…</p>
      <template v-if="removalPreview">
        <dl class="lifecycle-preview">
          <dt>实验编号</dt><dd><code>{{ removalPreview.id }}</code></dd>
          <dt>数据集</dt><dd>{{ removalPreview.datasetName }}</dd>
          <dt>数据集编号</dt><dd><code>{{ removalPreview.datasetId }}</code></dd>
          <dt>类型</dt><dd>{{ typeLabel(removalPreview.kind) }}</dd>
          <dt>创建时间</dt><dd>{{ timestamp(removalPreview.created) }}</dd>
        </dl>
        <template v-if="removalPreview.dependents.length">
          <p>以下 {{ removalPreview.dependents.length }} 条生成记录仍引用它。为保留来源和复跑能力，不能移除此结构实验。</p>
          <ul class="lifecycle-links"><li v-for="id in removalPreview.dependents" :key="id"><RouterLink :to="jobLocation(id)" @click="removalOpen = false"><code>{{ id }}</code> →</RouterLink></li></ul>
        </template>
        <template v-else>
          <p>只移除此记录，释放 1 个实验名额。不会移除数据集或磁盘文件。此操作无法撤销；之后此记录的链接将不可用。</p>
          <p v-if="removalPreview.kind === 'generate'">如需留存合成数据、报告和复现信息，请先下载 ZIP。留存 ZIP 不会恢复在线实验记录。</p>
          <p v-else>可先保存结构实验的参数配方。配方不包含分组结果或原始数据，也不能恢复在线实验记录。</p>
          <button v-if="removalPreview.kind === 'generate'" type="button" class="s-button small" :disabled="savingArchive || removalBusy" @click="saveBeforeRemoval">先下载本次数据包</button>
          <button v-else-if="recipeArtifact" type="button" class="s-button small" :disabled="removalBusy" @click="saveBeforeRemoval">先保存配方 JSON</button>
          <p v-if="archiveNotice" role="status">{{ archiveNotice }}</p>
        </template>
      </template>
      <p v-if="removalError" role="alert">{{ removalError }}</p>
      <template #footer>
        <button type="button" class="s-button" :disabled="removalBusy || savingArchive" @click="removalOpen = false">取消</button>
        <button v-if="!removalPreview && !removalLoading" type="button" class="s-button" @click="beginRemoval(selectedId)">重新核对</button>
        <button v-if="removalPreview?.token" type="button" class="s-button lifecycle-confirm"
          :disabled="removalBusy || savingArchive" @click="confirmRemoval">{{ removalBusy ? '正在移除…' : '确认移除这条记录' }}</button>
      </template>
    </el-dialog>
    <ExperimentWorkspaceHandoff v-if="studio.capabilities?.engine==='basic'" :key="'handoff:'+studio.workspaceEpoch"
      :jobs="studio.jobs" :connected="studio.connected" :read-exact="studio.loadJob" />
    <ExperimentComparison v-if="comparisonOpen" ref="comparisonPanel" />
    <section ref="indexPanel" class="s-panel s-experiments" aria-label="实验索引" tabindex="-1">
      <div class="s-section-heading"><h2>工作区实验</h2><span class="s-muted" role="status">{{ filtered.length }} 条匹配 · {{ studio.pending.length }} 条进行中</span></div>
      <div class="s-experiment-filters">
        <label class="s-field">搜索编号或数据集<input type="search" v-model.trim="query" maxlength="128" placeholder="实验编号、数据集名称" aria-describedby="experiment-search-help" /></label>
        <label class="s-field">实验类型<select v-model="kind"><option value="">全部</option><option value="discover">结构发现</option><option value="generate">数据生成</option></select></label>
        <label class="s-field">状态<select v-model="status" aria-label="状态"><option value="">全部</option><option v-for="(name, key) in statuses" :key="key" :value="key">{{ name }}</option></select></label>
        <label class="s-field">数据集<select v-model="dataset"><option value="">所有数据</option><option v-for="data in studio.datasets" :key="data.id" :value="data.id">{{ data.name }}</option></select></label>
      </div>
      <div class="s-index-controls">
        <label class="s-field">排序
          <select v-model="sort" aria-label="排序"><option value="newest">最新创建</option><option value="oldest">最早创建</option><option value="active">进行中优先</option></select>
        </label>
        <label class="s-field">每页数量<select v-model.number="pageSize">
          <option v-for="size in PAGE_SIZES" :key="size" :value="size">{{ size }} 条</option>
        </select></label>
        <label v-if="visibleTags.length" class="s-field">个人实验标签
          <select v-model="annotationTag"><option value="">全部标签</option><option v-for="tag in visibleTags" :key="tag.id" :value="tag.id">{{ tag.label }}（{{ tag.count }}）</option></select>
        </label>
        <p v-if="sourceFilter" class="s-source-chip">
          同源生成 · <RouterLink :to="jobLocation(sourceFilter)"><code>{{ sourceFilter }}</code></RouterLink>
          <button type="button" class="s-button small" @click="removeSource">移除来源筛选</button>
        </p>
        <button v-if="hasFilters" type="button" class="s-button small" @click="resetFilters">清空筛选</button>
      </div>
      <ExperimentIndexReview :safe-link="safeIndexLink" :rows="filtered" :connected="studio.connected" />
      <p id="experiment-search-help" class="s-muted s-index-note">可用空格组合关键词，例如数据集名和实验编号。较早记录不一定出现在列表中，可按完整编号查询。</p>
      <form class="s-actions s-experiment-lookup" @submit.prevent="lookup">
        <label class="s-field">打开旧实验<input ref="lookupField" v-model.trim="lookupId" maxlength="2048" placeholder="粘贴实验编号" aria-describedby="exact-experiment-help" /></label>
        <button type="submit" class="s-button" :disabled="!lookupCandidate">打开记录</button>
      </form>
      <p id="exact-experiment-help" class="s-muted s-index-note">{{ lookupId && !lookupCandidate
        ? '请使用完整实验编号，或当前工作区的实验记录链接。'
        : '支持实验编号或当前工作区的实验记录链接；链接不会授予权限。' }}</p>
      <p v-if="!studio.connected" class="s-muted">{{ studio.loading ? '正在读取工作区记录…' : '连接工作区后即可查看实验记录。' }}</p>
      <p v-else-if="!filtered.length" class="s-muted">{{ sourceFilter
        ? '近期列表没有匹配的同源生成记录。可按完整编号查找更早的实验。'
        : studio.jobs.length ? '没有匹配的记录，试试清空筛选。' : '这里还没有实验，先导入数据并运行结构发现。' }}</p>
      <ul v-else ref="indexList" class="s-experiment-list" tabindex="-1" aria-label="本页实验记录">
        <li v-for="job in pageData.items" :key="job.id">
          <RouterLink :to="jobLocation(job.id)" @click="rememberTrigger" :aria-current="selectedId === job.id ? 'true' : undefined">
            <span><strong>{{ typeLabel(job.kind) }} · {{ experimentDataset(job) }}</strong><small>{{ job.id }}</small>
              <small v-if="job.kind === 'generate' && isJobId(job.config.discovery_id)">来源：{{ job.config.discovery_id }}</small>
              <small v-if="tagsFor(job).length" class="review-index-tags">我的标签：{{ tagsFor(job).join(' · ') }}</small></span>
            <span><b>{{ statuses[job.status] }}</b><small>{{ timestamp(job.created) }}</small></span>
          </RouterLink>
        </li>
      </ul>
      <p v-if="filtered.length" class="s-muted s-index-note" role="status">已显示 {{ pageData.items.length }} / {{ filtered.length }} 条匹配记录<span v-if="pageData.pages>1"> · 第 {{ pageData.first }}–{{ pageData.last }} 条</span></p>
      <nav v-if="pageData.pages>1" aria-label="实验列表分页" class="s-actions experiment-pagination">
        <button type="button" class="s-button small" :disabled="pageData.page===1" @click="turnPage(1)">首页</button>
        <button type="button" class="s-button small" :disabled="pageData.page===1" @click="turnPage(pageData.page-1)">上一页</button>
        <span>第 {{ pageData.page }} / {{ pageData.pages }} 页</span>
        <button type="button" class="s-button small" :disabled="pageData.page===pageData.pages" @click="turnPage(pageData.page+1)">下一页</button>
        <button type="button" class="s-button small" :disabled="pageData.page===pageData.pages" @click="turnPage(pageData.pages)">末页</button>
      </nav>
    </section>

  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import JobStatus from '../../components/studio/JobStatus.vue'
import ExperimentWorkspaceHandoff from '../../components/studio/ExperimentWorkspaceHandoff.vue'
import ExperimentIndexReview from '../../components/studio/ExperimentIndexReview.vue'
import ExperimentComparison from '../../components/studio/ExperimentComparison.vue'
import ExperimentReplay from '../../components/studio/ExperimentReplay.vue'
import ExperimentAnnotations from '../../components/studio/ExperimentAnnotations.vue'
import BasicSeedSensitivity from '../../components/studio/BasicSeedSensitivity.vue'
import { useStudioStore } from '../../stores/studio'
import { jobDatasetId, isJobId } from '../../utils/studioLineage.mjs'
import { indexExperiments } from '../../utils/experimentIndex.mjs'
import { PAGE_SIZES, INDEX_QUERY_KEYS, experimentIndexLink, readExperimentIndexLink, indexPage } from '../../utils/experimentIndexReview.mjs'
import { exactExperimentInput, portableRecipe } from '../../utils/experimentHandoff.mjs'
import { browserStore } from '../../utils/studioRecords.mjs'
import { ANNOTATIONS_KEY, annotationProcess, annotationIdentity, identityEqual, annotationMap, matchingAnnotation, replaceAnnotation, tagKey } from '../../utils/experimentAnnotations.mjs'
import { comparisonQuery, comparisonKeys } from '../../utils/experimentComparison.mjs'
const studio = useStudioStore(), route = useRoute(), router = useRouter()
const statuses = { queued: '排队', running: '运行中', completed: '已完成', failed: '未完成' }
const query = ref(''), kind = ref(''), status = ref(''), dataset = ref(''), pageSize = ref(20), page = ref(1), sort = ref('newest'), indexList=ref(null)
const lookupId = ref(''), detailBusy = ref(false), detailError = ref(''), detailPanel = ref(null), lookupField = ref(null), retryable = ref(false)
const removalOpen = ref(false), removalPreview = ref(null), removalLoading = ref(false), removalBusy = ref(false)
const archiveNotice = ref(''), savingArchive = ref(false), removalError = ref(''), removalNotice = ref('')
let removalSequence = 0, removalController
const retained = ref(null), comparisonPanel = ref(null), indexPanel = ref(null), copyNotice = ref(''), manualLink = ref(''), replayOpen = ref(false)
let controller, copySequence = 0, entryTrigger = null, focusSequence = 0
const selectedId = computed(() => typeof route.query.job === 'string' ? route.query.job : '')
const selectedRemoved = computed(() => studio.removedJobs.has(selectedId.value))
const record = computed(() => selectedRemoved.value ? null : studio.jobs.find(j => j.id === selectedId.value) ?? (retained.value?.id === selectedId.value ? retained.value : null))
const localAnnotationProcess = computed(() => studio.connected ? annotationProcess(studio.capabilities) : '')
const annotations = ref([]), annotationTag = ref('')
const annotationIdentityForDetail = computed(() => annotationIdentity(record.value))
watch([localAnnotationProcess, () => studio.workspaceEpoch], ([process]) => {
  annotations.value = annotationMap(browserStore('sessionStorage',ANNOTATIONS_KEY),process)
  annotationTag.value = ''
}, {immediate:true})
const tagsFor = job => matchingAnnotation(annotations.value,job)?.tags || []
function writeAnnotation(key, value) {
  const process=localAnnotationProcess.value
  if (!process || !identityEqual(key,annotationIdentityForDetail.value)) return false
  const next=replaceAnnotation(annotations.value,key,value)
  const text=JSON.stringify({process,items:next})
  browserStore('sessionStorage',ANNOTATIONS_KEY,text)
  if(browserStore('sessionStorage',ANNOTATIONS_KEY)!==text)return false
  annotations.value=next
  return true
}
const visibleTags=computed(()=>{
  const found=new Map()
  for (const job of studio.jobs) for (const label of tagsFor(job)) {
    const id=tagKey(label), previous=found.get(id)
    found.set(id,{id,label:previous?.label || label,count:(previous?.count || 0)+1})
  }
  return Array.from(found.values()).sort((a,b)=>a.label.localeCompare(b.label,'zh-CN'))
})
watch(visibleTags, options=>{ if (!options.some(option=>option.id===annotationTag.value)) annotationTag.value='' })
const sourceId = computed(() => record.value?.kind === 'generate' && isJobId(record.value.config.discovery_id) ? record.value.config.discovery_id : '')
const sourceDatasetVisible = computed(() => studio.datasets.some(d => d.id === jobDatasetId(record.value, studio.jobs)))
const canOpen = computed(() => record.value?.kind === 'generate' && record.value.status === 'completed' || sourceDatasetVisible.value)
const exactLabel = computed(() => record.value?.kind === 'discover' ? '查看结构实验' : record.value?.status === 'completed' ? '查看质量报告' : '打开生成实验')
const recipeArtifact = computed(() => portableRecipe(record.value))
const configPreview = computed(() => JSON.stringify(recipeArtifact.value?.config || {}, null, 2))
const lookupCandidate = computed(() => exactExperimentInput(lookupId.value, window.location.origin, router.resolve({ name: 'experiments' }).href))
const sourceFilter = computed(() => isJobId(route.query.source) ? route.query.source : '')
const lineageFilterForDetail = computed(() => record.value?.kind === 'discover' ? record.value.id : sourceId.value)
const hasFilters = computed(() => Boolean(query.value || kind.value || status.value || dataset.value || sourceFilter.value || annotationTag.value || sort.value !== 'newest'))
const filtered = computed(() => indexExperiments(studio.jobs, studio.datasets, {
  query: query.value, kind: kind.value, status: status.value, dataset: dataset.value, source: sourceFilter.value, sort: sort.value,
}).filter(job=>!annotationTag.value || tagsFor(job).some(tag=>tagKey(tag)===annotationTag.value)))
const pageData=computed(()=>indexPage(filtered.value,page.value,pageSize.value))
const safeIndexLink=computed(()=>{
  const query=experimentIndexLink({kind:kind.value,status:status.value,sort:sort.value,pageSize:pageSize.value})
  return new URL(router.resolve({name:'experiments',query}).href,window.location.origin).href
})
async function turnPage(next){
  if(next===pageData.value.page || next<1 || next>pageData.value.pages)return
  page.value=next
  await nextTick()
  indexList.value?.focus()
}
const indexLinkSignal=computed(()=>JSON.stringify(readExperimentIndexLink(route.query)))
watch(indexLinkSignal,text=>{
  const parsed=JSON.parse(text)
  if(!parsed)return
  kind.value=parsed.kind;status.value=parsed.status;sort.value=parsed.sort;pageSize.value=parsed.pageSize
  page.value=1
},{immediate:true})
const comparisonState = computed(() => comparisonQuery(route.query))
const comparisonOpen = computed(() => comparisonState.value.open)
const canCompare = computed(() => record.value?.kind === 'generate' && record.value.status === 'completed' && Boolean(sourceId.value))
const compareAction = computed(() => comparisonState.value.left && comparisonState.value.left !== selectedId.value ? '加入对照为 B' : '设为对照基线 A')
const restQuery = keys => Object.fromEntries(Object.entries(route.query).filter(([key]) => !keys.includes(key)))
const closeDetailLocation = computed(() => ({ name: 'experiments', query: restQuery(['job']) }))
const jobLocation = id => ({ name: 'experiments', query: { ...route.query, job: id } })
function clearLocalFilters() {
  query.value = ''; kind.value = ''; status.value = ''; dataset.value = ''; sort.value = 'newest'; annotationTag.value = ''
}
function removeSource() { return router.replace({ name: 'experiments', query: restQuery(['source']) }) }
function resetFilters() {
  clearLocalFilters()
  if(sourceFilter.value||route.query.indexView) router.replace({ name:'experiments',query:restQuery(['source',...INDEX_QUERY_KEYS]) })
}
async function showRelated() {
  if (!isJobId(lineageFilterForDetail.value)) return
  clearLocalFilters()
  await router.push({ name: 'experiments', query: { ...restQuery(['job',...INDEX_QUERY_KEYS]), source: lineageFilterForDetail.value } })
  await nextTick(); indexPanel.value?.focus()
}
async function openComparison() {
  await router.push({ name: 'experiments', query: { ...route.query, compare: '1' } })
  await nextTick(); comparisonPanel.value?.focus()
}
async function startFromRecord() {
  const baseline = comparisonState.value.left
  const pair = baseline && baseline !== selectedId.value ? { compareA: baseline, compareB: selectedId.value } : { compareA: selectedId.value }
  await router.push({ name: 'experiments', query: { ...restQuery(comparisonKeys), ...pair } })
  await nextTick(); comparisonPanel.value?.focus()
}
const typeLabel = kind => kind === 'discover' ? '结构发现' : '数据生成'
function timestamp(value) {
  const date = new Date(value)
  return value && Number.isFinite(+date) ? date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }) : '时间未记录'
}
function experimentDataset(job) {
  const id = jobDatasetId(job, studio.jobs)
  return studio.datasets.find(d => d.id === id)?.name || id || '来源未记录'
}
function rememberTrigger(event) {
  if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) entryTrigger = event.currentTarget
}
function lookup() {
  if (!lookupCandidate.value) return
  entryTrigger = lookupField.value
  router.push(jobLocation(lookupCandidate.value))
}
async function copyRecordLink() {
  if (!record.value) return
  const sequence = ++copySequence
  const href = router.resolve({ name: 'experiments', query: { job: record.value.id } }).href
  const link = new URL(href, window.location.origin).href
  manualLink.value = ''
  try {
    await navigator.clipboard.writeText(link)
    if (sequence === copySequence) copyNotice.value = '实验链接已复制；收件人仍需当前工作区权限。'
  } catch {
    if (sequence === copySequence) {
      copyNotice.value = '无法自动复制，请选择下方链接。'
      manualLink.value = link
    }
  }
}
function downloadRecipe() {
  const recipe = recipeArtifact.value
  if (!recipe) return
  const url = URL.createObjectURL(new Blob([JSON.stringify(recipe, null, 2) + '\n'], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = `shuprophet-${recipe.experiment_id}-recipe.json`
  document.body.append(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function closeRemoval() {
  // The dialog transition can finish after reopening another record.
  if (removalOpen.value) return
  removalSequence++; removalController?.abort(); removalPreview.value = null
  removalLoading.value = false; removalBusy.value = false; savingArchive.value = false
  removalError.value = ''; archiveNotice.value = ''
}
async function beginRemoval(id) {
  if (!isJobId(id) || selectedId.value !== id) return
  removalSequence++; removalController?.abort()
  const sequence = removalSequence, request = new AbortController()
  removalController = request
  removalOpen.value = true; removalPreview.value = null; removalNotice.value = ''; removalError.value = ''; archiveNotice.value = ''
  removalLoading.value = true
  try {
    const preview = await studio.previewJobRemoval(id, { signal: request.signal })
    if (sequence !== removalSequence || !removalOpen.value) return
    if (!preview || !record.value || preview.kind !== record.value.kind || preview.created !== record.value.created ||
        preview.datasetId !== jobDatasetId(record.value, studio.jobs)) removalError.value = '未能核对这条记录，本次不会移除。'
    else removalPreview.value = preview
  } catch (err) {
    if (sequence === removalSequence && removalOpen.value) removalError.value = err.response?.data?.error || '暂时无法核对这条记录。'
  } finally { if (sequence === removalSequence) removalLoading.value = false }
}
async function saveBeforeRemoval() {
  const draft = removalPreview.value, sequence = removalSequence
  if (!draft || draft.id !== selectedId.value || savingArchive.value) return
  if (draft.kind === 'discover') {
    if (recipeArtifact.value?.experiment_id !== draft.id) return
    downloadRecipe(); archiveNotice.value = '已请求下载配方；请先确认文件已保存。'
    return
  }
  savingArchive.value = true
  try {
    const ok = await studio.download(draft.id)
    if (sequence === removalSequence) archiveNotice.value = ok ? '已请求下载 ZIP；请先确认文件已保存。' : '未能下载 ZIP。记录仍保留，请重试。'
  } finally { if (sequence === removalSequence) savingArchive.value = false }
}
async function confirmRemoval() {
  const draft = removalPreview.value, sequence = removalSequence
  if (!draft?.token || draft.id !== selectedId.value || removalBusy.value || savingArchive.value) return
  removalBusy.value = true; removalError.value = ''
  try {
    if (!await studio.removeJob(draft.id, draft.token)) throw new Error('Unverified deletion')
    if (sequence !== removalSequence || draft.id !== selectedId.value) return
    removalNotice.value = `已移除 ${draft.id}，释放 1 个实验名额。`
    removalOpen.value = false
    await router.replace({ name: 'experiments', query: restQuery(['job', ...Object.entries(route.query).filter(([, value]) => value === draft.id).map(([key]) => key)]) })
    await nextTick(); indexPanel.value?.focus()
  } catch (err) {
    if (sequence !== removalSequence || draft.id !== selectedId.value) return
    removalPreview.value = null
    removalError.value = err.response?.data?.error || '未能确认移除结果。请重新核对；不要重复确认旧预览。'
  } finally { if (sequence === removalSequence) removalBusy.value = false }
}
function openExact() {
  const row = record.value
  if (!row) return
  if (row.kind === 'generate' && row.status === 'completed') {
    router.push({ path: '/evaluate', query: { job: row.id } })
    return
  }
  if (studio.openJob(row)) router.push(row.kind === 'discover' ? '/discover' : '/generate')
}
async function getDetails(force = true) {
  controller?.abort()
  const id = selectedId.value
  retained.value = null; detailError.value = ''; detailBusy.value = false; retryable.value = false
  if (!id) return
  if (!isJobId(id)) { detailError.value = '实验编号格式不正确。'; return }
  if (selectedRemoved.value) { detailError.value = '此实验已从本机工作台移除，原链接不再可用。'; return }
  if (!studio.connected) return
  if (!force && record.value && (record.value.kind !== 'generate' || jobDatasetId(record.value, studio.jobs))) return
  const request = new AbortController()
  controller = request; detailBusy.value = true
  try {
    const row = !force && record.value ? record.value : await studio.loadJob(id, { signal: request.signal })
    if (request.signal.aborted) return
    if (!row) { detailError.value = '没有找到此实验，或当前工作区无法访问。'; return }
    retained.value = row
    if (row.kind === 'generate' && sourceId.value && !jobDatasetId(row, studio.jobs)) {
      try { await studio.loadJob(sourceId.value, { signal: request.signal }) } catch { /* still show the generation record */ }
    }
  } catch {
    if (!request.signal.aborted) {
      retryable.value = true
      detailError.value = '暂时无法读取此实验。可以只重试这个编号，不会切换记录。'
    }
  } finally { if (!request.signal.aborted) detailBusy.value = false }
}
watch([query,kind,status,dataset,sourceFilter,sort,annotationTag,pageSize],()=>{page.value=1})
watch(()=>pageData.value.pages,n=>{if(page.value>n)page.value=n})
watch([selectedId, selectedRemoved, () => studio.connected, () => studio.workspaceEpoch], () => getDetails(false), { immediate: true })
watch([selectedId, () => studio.workspaceEpoch], () => { removalOpen.value = false; closeRemoval(); copySequence++; copyNotice.value = ''; manualLink.value = ''; replayOpen.value = false })
watch(selectedId, async (id, prior) => {
  const requested = ++focusSequence
  if (id) lookupId.value = id
  await nextTick()
  if (requested !== focusSequence) return
  if (id && detailPanel.value) {
    detailPanel.value.scrollIntoView({ block: 'start', behavior: 'instant' })
    detailPanel.value.focus({ preventScroll: true })
  } else if (prior) {
    const destination = entryTrigger?.isConnected ? entryTrigger : lookupField.value
    entryTrigger = null
    destination?.focus()
  }
}, { immediate: true })
onBeforeUnmount(() => { removalOpen.value = false; closeRemoval(); controller?.abort(); copySequence++; focusSequence++ })
</script>

<style scoped>
.review-index-tags{overflow-wrap:anywhere;color:#3d6952}
.s-experiment-detail + .s-experiments,.s-experiment-detail + .s-comparison,.s-comparison + .s-experiments { margin-top: 20px; }
.lifecycle-capacity{margin-bottom:16px}
.lifecycle-capacity h2,.lifecycle-capacity p{margin:0 0 6px}
.lifecycle-capacity progress{width:min(100%,300px);height:10px;accent-color:#287451;margin-bottom:6px}
.lifecycle-preview{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:5px 12px;margin-top:0}
.lifecycle-preview dd{margin:0;overflow-wrap:anywhere}
.lifecycle-links{padding-inline-start:22px;max-height:160px;overflow:auto}
.lifecycle-open,.lifecycle-confirm{color:#922e27;border-color:#c07870}
.s-experiment-detail{scroll-margin-top:16px}
.detail-message p{margin-top:0}
.experiment-heading-actions{margin:0}
.s-experiment-filters { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.s-experiment-lookup { align-items: end; padding: 8px 0 14px; }
.s-experiment-lookup label { margin: 0; flex: 1; }
.s-index-controls{display:flex;flex-wrap:wrap;gap:10px;align-items:end}
.s-index-controls .s-field{margin:0}.s-index-controls .s-button{margin-bottom:2px}
.s-source-chip{margin:0;display:flex;align-items:center;flex-wrap:wrap;gap:8px;background:#f1f7f2;padding:5px 8px;border-radius:8px;min-width:0}
.s-source-chip a{overflow-wrap:anywhere;min-width:0}
.s-index-note{margin:8px 0;font-size:.85em}
.s-experiment-list { list-style: none; padding: 0; margin: 0 0 14px; }
.s-experiment-list a { display: flex; justify-content: space-between; gap: 12px; padding: 11px 8px; border-bottom: 1px solid #dce7df; color: inherit; text-decoration: none; }
.s-experiment-list a[aria-current] { background: #ebf4ed; }
.s-experiment-list a:hover { background: #f2f7f2; }
.s-experiment-list a > span { display: grid; min-width: 0; gap: 3px; }
.s-experiment-list a > span:last-child { text-align: end; flex: 0 0 auto; }
.s-experiment-list small, code { overflow-wrap: anywhere; }
.s-experiment-detail details { margin: 16px 0; }
.s-experiment-detail pre { white-space: pre-wrap; overflow-wrap: anywhere; padding: 10px; background: #f1f5ef; border-radius: 6px; }
@media (max-width: 720px) { .s-experiment-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.s-experiment-list:focus-visible{outline:2px solid #176a54;outline-offset:3px}.experiment-pagination{gap:6px 9px;flex-wrap:wrap}.experiment-pagination button{min-height:42px}.experiment-pagination span{font-size:.85rem;color:#345849}
</style>

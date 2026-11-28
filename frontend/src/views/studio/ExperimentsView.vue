<template>
  <div class="s-page">
    <div class="s-page-heading">
      <div><p class="s-eyebrow">EXPERIMENT LOG</p><h1>实验记录</h1><p>找回结构实验、生成配方和质量报告。记录较早时，可通过实验编号查看。</p></div>
      <RouterLink to="/discover" class="s-button">开启结构实验 →</RouterLink>
    </div>
    <section class="s-panel s-experiments" aria-label="实验索引">
      <div class="s-section-heading"><h2>工作区实验</h2><span class="s-muted" role="status">{{ filtered.length }} 条匹配 · {{ studio.pending.length }} 条进行中</span></div>
      <div class="s-experiment-filters">
        <label class="s-field">搜索编号或数据集<input type="search" v-model.trim="query" placeholder="实验编号、数据集名称" /></label>
        <label class="s-field">实验类型<select v-model="kind"><option value="">全部</option><option value="discover">结构发现</option><option value="generate">数据生成</option></select></label>
        <label class="s-field">状态<select v-model="status"><option value="">全部</option><option v-for="(name, key) in statuses" :key="key" :value="key">{{ name }}</option></select></label>
        <label class="s-field">数据集<select v-model="dataset"><option value="">所有数据</option><option v-for="data in studio.datasets" :key="data.id" :value="data.id">{{ data.name }}</option></select></label>
      </div>
      <form class="s-actions s-experiment-lookup" @submit.prevent="lookup">
        <label class="s-field">按完整编号打开旧实验<input v-model.trim="lookupId" maxlength="128" placeholder="粘贴实验编号" /></label>
        <button type="submit" class="s-button" :disabled="!isJobId(lookupId)">打开记录</button>
      </form>
      <p v-if="!studio.connected" class="s-muted">{{ studio.loading ? '正在读取工作区记录…' : '连接工作区后即可查看实验记录。' }}</p>
      <p v-else-if="!filtered.length" class="s-muted">{{ studio.jobs.length ? '没有匹配的记录，试试清空筛选。' : '这里还没有实验，先导入数据并运行结构发现。' }}</p>
      <ul v-else class="s-experiment-list">
        <li v-for="job in filtered.slice(0, limit)" :key="job.id">
          <RouterLink :to="jobLocation(job.id)" :aria-current="selectedId === job.id ? 'true' : undefined">
            <span><strong>{{ typeLabel(job.kind) }} · {{ experimentDataset(job) }}</strong><small>{{ job.id }}</small></span>
            <span><b>{{ statuses[job.status] }}</b><small>{{ timestamp(job.created) }}</small></span>
          </RouterLink>
        </li>
      </ul>
      <button v-if="filtered.length > limit" class="s-button small" type="button" @click="limit += 20">显示更多记录</button>
    </section>
    <section v-if="selectedId" ref="detailPanel" class="s-panel s-experiment-detail" aria-label="实验详情" tabindex="-1">
      <div class="s-section-heading"><h2>实验详情</h2><RouterLink :to="{ name: 'experiments' }" class="s-button small">关闭详情</RouterLink></div>
      <p v-if="detailBusy" role="status">正在读取实验详情…</p>
      <p v-else-if="detailError" role="status">{{ detailError }}</p>
      <template v-else-if="record">
        <div class="s-key-values">
          <div><span>编号</span><strong><code>{{ record.id }}</code></strong></div>
          <div><span>类型与状态</span><strong>{{ typeLabel(record.kind) }} · {{ statuses[record.status] }}</strong></div>
          <div><span>数据集</span><strong>{{ experimentDataset(record) }}</strong></div>
          <div><span>创建时间</span><strong>{{ timestamp(record.created) }}</strong></div>
          <div v-if="sourceId"><span>来源结构实验</span><RouterLink :to="jobLocation(sourceId)">{{ sourceId }} →</RouterLink></div>
        </div>
        <JobStatus :job="record" />
        <details><summary>查看实验配方</summary><pre>{{ configPreview }}</pre></details>
        <div class="s-actions">
          <button type="button" class="s-button primary" :disabled="!canOpen" @click="openExact">{{ exactLabel }}</button>
          <button v-if="record.kind === 'generate' && record.status === 'completed'" class="s-button" @click="studio.download(record.id)">下载本次数据包</button>
          <button v-if="record.status === 'queued' || record.status === 'running'" class="s-button" @click="getDetails()">刷新本条状态</button>
        </div>
        <p v-if="!canOpen" class="s-muted">此实验的原始数据不在当前可见的数据集中，但仍可查阅服务器返回的配方。</p>
      </template>
      <p v-else class="s-muted">连接工作区后读取此编号；页面不会把无法访问的实验当成可用结果。</p>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import JobStatus from '../../components/studio/JobStatus.vue'
import { useStudioStore } from '../../stores/studio'
import { filterJobs, jobDatasetId, isJobId } from '../../utils/studioLineage.mjs'
const studio = useStudioStore(), route = useRoute(), router = useRouter()
const statuses = { queued: '排队', running: '运行中', completed: '已完成', failed: '未完成' }
const query = ref(''), kind = ref(''), status = ref(''), dataset = ref(''), limit = ref(20)
const lookupId = ref(''), detailBusy = ref(false), detailError = ref(''), detailPanel = ref(null)
const retained = ref(null)
let controller
const selectedId = computed(() => typeof route.query.job === 'string' ? route.query.job : '')
const record = computed(() => studio.jobs.find(j => j.id === selectedId.value) ?? (retained.value?.id === selectedId.value ? retained.value : null))
const sourceId = computed(() => record.value?.kind === 'generate' && isJobId(record.value.config.discovery_id) ? record.value.config.discovery_id : '')
const canOpen = computed(() => studio.datasets.some(d => d.id === jobDatasetId(record.value, studio.jobs)))
const exactLabel = computed(() => record.value?.kind === 'discover' ? '查看结构实验' : record.value?.status === 'completed' ? '查看质量报告' : '打开生成实验')
const configPreview = computed(() => {
  const config = record.value?.config
  if (!config) return ''
  const publicKeys = ['dataset_id', 'discovery_id', 'columns', 'window', 'stride', 'seed', 'count', 'target', 'strength']
  return JSON.stringify(Object.fromEntries(publicKeys.filter(key => Object.hasOwn(config, key)).map(key => [key, config[key]])), null, 2)
})
const filtered = computed(() => filterJobs(studio.jobs, studio.datasets, { query: query.value, kind: kind.value, status: status.value, dataset: dataset.value }))
const jobLocation = id => ({ name: 'experiments', query: { job: id } })
const typeLabel = kind => kind === 'discover' ? '结构发现' : '数据生成'
function timestamp(value) {
  const date = new Date(value)
  return value && Number.isFinite(+date) ? date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }) : '时间未记录'
}
function experimentDataset(job) {
  const id = jobDatasetId(job, studio.jobs)
  return studio.datasets.find(d => d.id === id)?.name || id || '来源未记录'
}
function lookup() { if (isJobId(lookupId.value)) router.push(jobLocation(lookupId.value)) }
function openExact() {
  const row = record.value
  if (!row || !studio.openJob(row)) return
  if (row.kind === 'discover') router.push('/discover')
  else if (row.status === 'completed') router.push({ path: '/evaluate', query: { job: row.id } })
  else router.push('/generate')
}
async function getDetails(force = true) {
  controller?.abort()
  const id = selectedId.value
  retained.value = null; detailError.value = ''; detailBusy.value = false
  if (!id) return
  if (!isJobId(id)) { detailError.value = '实验编号格式不正确。'; return }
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
    if (!request.signal.aborted) detailError.value = '暂时无法读取此实验，请刷新后重试。'
  } finally { if (!request.signal.aborted) detailBusy.value = false }
}
watch([query, kind, status, dataset], () => { limit.value = 20 })
watch([selectedId, () => studio.connected, () => studio.workspaceEpoch], () => getDetails(false), { immediate: true })
watch(selectedId, async id => {
  if (id) { lookupId.value = id; await nextTick(); detailPanel.value?.focus({ preventScroll: true }) }
})
onBeforeUnmount(() => controller?.abort())
</script>

<style scoped>
.s-experiments + .s-experiment-detail { margin-top: 20px; }
.s-experiment-filters { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.s-experiment-lookup { align-items: end; padding: 8px 0 14px; }
.s-experiment-lookup label { margin: 0; flex: 1; }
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
</style>

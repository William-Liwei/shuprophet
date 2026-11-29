import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import axios from 'axios'
import { isZip, exportFilename, saveDownload } from '../utils/studioDownload.mjs'
import { ANNOTATIONS_KEY } from '../utils/experimentAnnotations.mjs'
import { isJobId, jobDatasetId } from '../utils/studioLineage.mjs'
import { WORKING_SET_KEY } from '../utils/datasetWorkingSet.mjs'
import { generationReceipt, matchesReceiptJob, RECEIPT_KEY } from '../utils/generationReceipt.mjs'
import { basicJobQuota, exactRemovalPreview } from '../utils/experimentLifecycle.mjs'
import { browserStore, datasetRecords, jobRecord, mergeJobs, rememberJob, refreshRememberedJobs, combineJobLists } from '../utils/studioRecords.mjs'

let workspaceToken = browserStore('sessionStorage', 'studio-access-token')
const api = axios.create({ baseURL: '/api/studio', timeout: 30000 })
api.interceptors.request.use(config => {
  if (workspaceToken) config.headers['X-Studio-Token'] = workspaceToken
  return config
})

export const useStudioStore = defineStore('studio', () => {
  const datasets = ref([]), demos = ref([]), recentJobs = ref([]), capabilities = ref(null)
  const rememberedJobs = ref(new Map()), jobQuota = ref(null), removedJobs = ref(new Set())
  // Old history responses must never restore a successfully removed job or its pins.
  let jobWrite = 0, jobRead = 0
  function forgetJobs(ids) {
    if (!ids.length) return
    removedJobs.value = new Set([...removedJobs.value, ...ids])
    recentJobs.value = recentJobs.value.filter(job => !removedJobs.value.has(job.id))
    rememberedJobs.value = new Map([...rememberedJobs.value].filter(([id]) => !removedJobs.value.has(id)))
    if (removedJobs.value.has(discoveryId.value)) discoveryId.value = ''
    if (removedJobs.value.has(generationId.value)) generationId.value = ''
  }
  function acceptJobIndex(body, basic) {
    const quota = basic && body.jobs.every(jobRecord) ? basicJobQuota(body.quota, body.jobs) : null
    if (!quota) { jobQuota.value = null; acceptRecent(body.jobs); return }
    const incoming = new Set(body.jobs.map(job => job.id))
    forgetJobs(jobs.value.filter(job => !incoming.has(job.id)).map(job => job.id))
    acceptRecent(body.jobs)
    jobQuota.value = quota
  }
  const jobs = computed(() => combineJobLists(recentJobs.value, rememberedJobs.value))
  function acceptRecent(rows, newlySubmitted = false) {
    rows = rows.filter(row => !removedJobs.value.has(row?.id))
    recentJobs.value = newlySubmitted ? mergeJobs(rows, recentJobs.value) : mergeJobs(recentJobs.value, rows)
    if (rememberedJobs.value.size) rememberedJobs.value = refreshRememberedJobs(rememberedJobs.value, rows)
  }
  function remember(row) { if (!removedJobs.value.has(row?.id)) rememberedJobs.value = rememberJob(rememberedJobs.value, row) }
  const selectedId = ref(browserStore('localStorage', 'studio-dataset'))
  const discoveryId = ref(''), generationId = ref(''), error = ref('')
  const loading = ref(false), connected = ref(false), authRequired = ref(false)
  const selected = computed(() => datasets.value.find(d => d.id === selectedId.value))
  const discoveries = computed(() => jobs.value.filter(j => j.kind === 'discover' && j.config.dataset_id === selectedId.value))
  const discovery = computed(() => discoveries.value.find(j => j.id === discoveryId.value) || discoveries.value.find(j => j.status === 'completed'))
  const generations = computed(() => jobs.value.filter(j => j.kind === 'generate' && jobDatasetId(j, jobs.value) === selectedId.value))
  const generation = computed(() => generations.value.find(j => j.id === generationId.value) || generations.value.find(j => j.status === 'completed'))
  const pending = computed(() => jobs.value.filter(j => ['queued', 'running'].includes(j.status)))
  const workspaceEpoch = ref(0)
  const downloads = new Map()
  let timer = null, polling = false, refreshSeq = 0
  function clearWorkspace() {
    workspaceEpoch.value++; refreshSeq++; jobWrite++
    jobQuota.value = null; removedJobs.value = new Set()
    datasets.value = []; demos.value = []; recentJobs.value = []; rememberedJobs.value = new Map(); capabilities.value = null; downloads.clear()
    select(''); connected.value = false; loading.value = false
    browserStore('sessionStorage', 'studio-llm-conversation-v1', null)
    browserStore('sessionStorage', WORKING_SET_KEY, null)
    browserStore('sessionStorage', RECEIPT_KEY, null)
    browserStore('sessionStorage', ANNOTATIONS_KEY, null)
  }
  function setAccessToken(value) {
    const next = String(value ?? '').trim()
    if (workspaceToken !== next) { workspaceToken = next; clearWorkspace() }
    browserStore('sessionStorage', 'studio-access-token', next || null)
    return refresh()
  }
  function fail(err) {
    authRequired.value = err.response?.status === 401
    if (authRequired.value) clearWorkspace()
    error.value = err.response?.data?.error || '无法连接鼠先知引擎。请启动本地服务后重试。'
  }
  function select(id) {
    selectedId.value = id
    browserStore('localStorage', 'studio-dataset', id)
    discoveryId.value = ''; generationId.value = ''
  }
  async function refresh() {
    const seq = ++refreshSeq, write = jobWrite, read = ++jobRead
    loading.value = true; error.value = ''
    try {
      const [library, experiments, engines] = await Promise.all([api.get('/datasets'), api.get('/jobs'), api.get('/capabilities')])
      if (seq !== refreshSeq) return
      if (!Array.isArray(library.data?.datasets) || !Array.isArray(experiments.data?.jobs) ||
          !engines.data || typeof engines.data !== 'object') throw new Error('Invalid studio response')
      datasets.value = datasetRecords(library.data.datasets)
      demos.value = Array.isArray(library.data.demos) ? library.data.demos.filter(x => x && typeof x === 'object') : []
      capabilities.value = engines.data
      if (write === jobWrite && read === jobRead) acceptJobIndex(experiments.data, engines.data.engine === 'basic')
      connected.value = true; authRequired.value = false
      if (!selected.value && (datasets.value.length || selectedId.value)) select(datasets.value[0]?.id || '')
    } catch (err) { if (seq === refreshSeq) { connected.value = false; fail(err) } }
    finally { if (seq === refreshSeq) loading.value = false }
  }
  async function action(path, payload, { quiet = false, ...options } = {}) {
    error.value = ''
    const epoch = workspaceEpoch.value
    try {
      const { data } = await api.post(path, payload, options)
      if (epoch !== workspaceEpoch.value) throw new Error('Workspace changed')
      return data
    } catch (err) { if (epoch === workspaceEpoch.value && !axios.isCancel(err) && (!quiet || err.response?.status === 401)) fail(err); throw err }
  }
  async function addDemo(id) {
    const epoch = workspaceEpoch.value
    const result = await action('/datasets/demo', { demo: id })
    await refresh()
    if (epoch === workspaceEpoch.value && datasets.value.some(row => row.id === result?.id)) select(result.id)
    return result
  }
  async function previewDatasetIntake(file, { signal, timeColumn, columnReview = false } = {}) {
    const form = new FormData()
    form.append('file', file)
    if(Number.isInteger(timeColumn))form.append('time_column',String(timeColumn))
    return action('/datasets/intake-preview' + (columnReview ? '?schema=original' : ''), form, { signal, quiet: true })
  }
  async function previewDatasetCsvCopy(config, { signal } = {}) {
    return action('/datasets/csv-copy', config, { signal, quiet: true })
  }
  async function upload(file, { selectDuplicate = true, timeColumn } = {}) {
    const epoch = workspaceEpoch.value
    const form = new FormData(); form.append('file', file)
    if(Number.isInteger(timeColumn))form.append('time_column',String(timeColumn))
    const result = await action('/datasets/upload', form)
    await refresh()
    if ((!result?.duplicate || selectDuplicate) && epoch === workspaceEpoch.value && datasets.value.some(row => row.id === result?.id)) select(result.id)
    return result
  }
  async function removeUpload(id) {
    const epoch = workspaceEpoch.value
    const result = await action('/datasets/remove', { dataset_id: id })
    if (epoch !== workspaceEpoch.value || result?.removed !== id) return false
    await refresh()
    return epoch === workspaceEpoch.value && !datasets.value.some(row => row.id === id)
  }
  const loadLagAlignment = (config, { signal } = {}) => action('/datasets/lag-alignment', config, { signal, quiet: true })
  async function previewJobRemoval(id, { signal } = {}) {
    if (!connected.value || !jobQuota.value?.removable || !isJobId(id) || removedJobs.value.has(id)) return null
    const preview = await action('/jobs/removal-preview', { job_id: id }, { signal, quiet: true })
    return exactRemovalPreview(preview, id)
  }
  async function removeJob(id, token) {
    if (!connected.value || !jobQuota.value?.removable || !isJobId(id) || removedJobs.value.has(id)) return false
    const result = await action('/jobs/remove', { job_id: id, token, confirm: true }, { quiet: true })
    if (result?.removed !== id) return false
    jobWrite++; forgetJobs([id])
    jobQuota.value = basicJobQuota(result.quota)
    void refresh()
    return true
  }
  async function submit(kind, config) {
    const requestedDataset = selectedId.value
    let result
    try { result = await action(`/${kind}`, config) }
    catch (err) {
      if (capabilities.value?.engine === 'basic' && err.response?.status === 429) {
        jobQuota.value = basicJobQuota(err.response.data?.quota) ?? jobQuota.value
      }
      throw err
    }
    const job = jobRecord(result)
    if (!job) { error.value = '引擎未返回有效的实验编号。请先查看实验记录，避免重复提交。'; throw new Error(error.value) }
    acceptSubmittedJob(job)
    if (requestedDataset === selectedId.value) {
      if (kind === 'discover') discoveryId.value = job.id
      else generationId.value = job.id
    }
    return job
  }
  function acceptSubmittedJob(job) {
    jobWrite++
    acceptRecent([job], true)
    if (jobQuota.value) {
      const quota = jobQuota.value
      const used = Math.min(quota.limit, Math.max(quota.used, recentJobs.value.length))
      jobQuota.value = { ...quota, used, remaining: quota.limit - used }
    }
  }
  async function resolveGenerationReceipt(receipt, run) {
    const envelope = generationReceipt(receipt)
    if (!envelope) return { state: 'invalid' }
    const res = await action('/generation-receipts/' + (run ? 'run' : 'check'), envelope, { quiet: true })
    if (res?.state !== 'recorded') return { state: res?.state }
    const job = jobRecord(res.job)
    if (!matchesReceiptJob(job, envelope) || removedJobs.value.has(job.id)) throw new Error('Invalid generation receipt')
    acceptSubmittedJob(job)
    return { state: 'recorded', job }
  }
  function assistantContext() {
    const selectedDiscovery = discovery.value?.status === 'completed' ? discovery.value : null
    const selectedGeneration = generation.value?.status === 'completed' ? generation.value : null
    const linkedGeneration = !selectedDiscovery || selectedGeneration?.config.discovery_id === selectedDiscovery.id ? selectedGeneration : null
    return {
      dataset_id: selected.value?.id,
      discovery_id: selectedDiscovery?.id ?? linkedGeneration?.config.discovery_id,
      generation_id: linkedGeneration?.id
    }
  }
  async function ask(message, history = [], context = assistantContext()) {
    return action('/assistant', { message, history, ...context }, { timeout: 60000, quiet: true })
  }
  async function poll() {
    if (polling || !connected.value || !pending.value.length) return
    polling = true
    const seq = refreshSeq, write = jobWrite, read = ++jobRead
    try {
      const { data } = await api.get('/jobs')
      if (seq === refreshSeq && write === jobWrite && read === jobRead && Array.isArray(data?.jobs)) acceptJobIndex(data, capabilities.value?.engine === 'basic')
    } catch (err) { if (seq === refreshSeq) fail(err) } finally { polling = false }
  }
  function startPolling() { if (!timer) timer = setInterval(poll, 1800) }
  function stopPolling() { clearInterval(timer); timer = null }
  async function download(id) {
    if (!id || downloads.has(id)) return false
    const epoch = workspaceEpoch.value
    if (jobs.value.find(j => j.id === id)?.status !== 'completed') {
      error.value = '实验完成后才可以下载数据包。'; return false
    }
    const request = Symbol(id); downloads.set(id, request); error.value = ''
    try {
      const { data } = await api.get(`/jobs/${encodeURIComponent(id)}/export`, { responseType: 'blob' })
      const valid = await isZip(data)
      if (epoch !== workspaceEpoch.value || removedJobs.value.has(id)) return false
      if (!valid) { error.value = '引擎没有返回有效的 ZIP 数据包。请稍后重试。'; return false }
      saveDownload(data, exportFilename(id))
      return true
    } catch (err) {
      if (err.response?.data instanceof Blob) { try { err.response.data = JSON.parse(await err.response.data.text()) } catch { /* no JSON error */ } }
      if (epoch === workspaceEpoch.value) fail(err)
      return false
    } finally { if (downloads.get(id) === request) downloads.delete(id) }
  }
  async function loadJob(id, { signal, isolatedRead = false, rememberRecord = true } = {}) {
    if (!isJobId(id) || removedJobs.value.has(id)) return null
    const epoch = workspaceEpoch.value
    try {
      const { data } = await api.get(`/jobs/${encodeURIComponent(id)}`, { signal })
      const row = jobRecord(data?.job ?? data)
      if (epoch !== workspaceEpoch.value || removedJobs.value.has(id) || signal?.aborted || row?.id !== id) return null
      if(rememberRecord)remember(row)
      return row
    } catch (err) {
      // A direct-report read can surface denial without changing the active workspace.
      if (!isolatedRead && epoch === workspaceEpoch.value && !signal?.aborted && err.response?.status === 401) fail(err)
      if (signal?.aborted || err.response?.status === 404) return null
      throw err
    }
  }
  function openJob(job) {
    if (!jobRecord(job) || removedJobs.value.has(job.id)) return false
    const dataset = jobDatasetId(job, jobs.value)
    if (!datasets.value.some(d => d.id === dataset)) return false
    remember(job)
    select(dataset)
    if (job.kind === 'discover') discoveryId.value = job.id
    else { generationId.value = job.id; discoveryId.value = job.config.discovery_id }
    return true
  }
  return { datasets, demos, jobs, selectedId, discoveryId, generationId, selected, discoveries, discovery,
    generations, generation, capabilities, error, loading, connected, authRequired, pending,
    workspaceEpoch, jobQuota, removedJobs, previewJobRemoval, removeJob, setAccessToken, refresh, select, addDemo, loadLagAlignment, previewDatasetIntake, previewDatasetCsvCopy, upload, removeUpload, submit, resolveGenerationReceipt, ask, assistantContext, startPolling, stopPolling, download, loadJob, openJob }
})

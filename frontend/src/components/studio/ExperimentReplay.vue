<template>
  <section class="replay-card" aria-label="复跑生成实验">
    <div class="s-section-heading"><h3>按记录复跑生成</h3><button class="s-button small" type="button" :disabled="busy" @click="$emit('close')">收起复跑</button></div>
    <p class="s-muted">锁定来源结构、目标、窗口数量和变化幅度。仅允许改种子；相同记录不保证不同环境下字节级一致。</p>
    <p v-if="loading" class="s-muted" role="status">正在读取原结构实验…</p>
    <p v-else-if="checked.error && !created" class="s-muted" role="status">{{ checked.error }}</p>
    <form v-if="available && !created" class="replay-form" @submit.prevent="run">
      <div class="s-key-values">
        <div><span>来源结构实验</span><strong><code>{{ source.id }}</code></strong></div>
        <div><span>数据集</span><strong>{{ datasetLabel }}</strong></div>
        <div><span>覆盖目标</span><strong>{{ available.targetLabel }}</strong></div>
        <div><span>窗口数 / 变化幅度</span><strong>{{ job.config.count }} / {{ job.config.strength }}</strong></div>
      </div>
      <label class="s-field">复跑种子<input v-model.number="seed" type="number" min="0" max="2147483647" step="1" required :disabled="busy" /></label>
      <div class="s-actions">
        <button class="s-button primary" type="submit" :disabled="busy || !checked.payload || !studio.connected">{{ busy ? '正在提交…' : '提交新的生成任务' }}</button>
        <button v-if="seed !== job.config.seed" class="s-button small" type="button" :disabled="busy" @click="seed = job.config.seed">恢复原种子</button>
      </div>
      <p class="s-muted">提交会创建一条新任务，不会覆盖原实验或原数据。</p>
    </form>
    <p v-if="replayError" role="status">{{ replayError }}</p>
    <div v-if="created" class="s-info-note replay-result">
      <div>
        <strong>已创建新任务</strong>
        <p><code>{{ created.id }}</code> · {{ queueLabels[created.status] }}</p>
        <div class="s-actions">
          <RouterLink class="s-button small" :to="{ name: 'experiments', query: { job: created.id } }">查看新任务记录</RouterLink>
          <RouterLink v-if="created.status === 'completed'" class="s-button small" :to="{ name: 'experiments', query: { compareA: job.id, compareB: created.id } }">与原实验对照</RouterLink>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useStudioStore } from '../../stores/studio'
import { isJobId } from '../../utils/studioLineage.mjs'
import { exactGenerationReplay } from '../../utils/experimentReplay.mjs'

const props = defineProps({ job: { type: Object, required: true } })
defineEmits(['close'])
const studio = useStudioStore()
const seed = ref(props.job.config?.seed), source = ref(null), loading = ref(false), busy = ref(false)
const createdRecord = ref(null), replayError = ref('')
const queueLabels = { completed: '已完成', queued: '排队', running: '运行中', failed: '未完成' }
const checked = computed(() => exactGenerationReplay(props.job, source.value, studio.datasets, studio.capabilities, seed.value))
const available = computed(() => {
  const original = exactGenerationReplay(props.job, source.value, studio.datasets, studio.capabilities, props.job.config?.seed)
  return !loading.value && original.payload ? original : null
})
const datasetLabel = computed(() => studio.datasets.find(row => row.id === available.value?.dataset)?.name || available.value?.dataset)
const created = computed(() => createdRecord.value && (studio.jobs.find(row => row.id === createdRecord.value.id) || createdRecord.value))
let active, epoch = 0
watch([() => props.job.id, () => props.job.config?.discovery_id, () => studio.workspaceEpoch, () => studio.connected], async ([, id, , connected]) => {
  active?.abort(); epoch++
  source.value = null; createdRecord.value = null; replayError.value = ''; loading.value = false; busy.value = false
  seed.value = props.job.config?.seed
  if (!isJobId(id) || !connected) return
  const known = studio.jobs.find(job => job.id === id && job.kind === 'discover' && job.status === 'completed' &&
    Array.isArray(job.result?.clusters) && Array.isArray(job.config?.columns))
  if (known) { source.value = known; return }
  const request = new AbortController()
  active = request; loading.value = true
  try {
    const result = await studio.loadJob(id, { signal: request.signal })
    if (!request.signal.aborted) source.value = result
  } catch {
    if (!request.signal.aborted) replayError.value = '读取来源失败，可收起后重试。'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}, { immediate: true })

async function run() {
  const { payload } = checked.value
  if (!payload || busy.value || createdRecord.value || !studio.connected) return
  const generation = epoch
  busy.value = true; replayError.value = ''
  try {
    const record = await studio.submit('generate', payload)
    if (generation !== epoch) return
    if (record.kind !== 'generate' || !isJobId(record.id) || record.id === props.job.id || record.config.discovery_id !== payload.discovery_id) {
      replayError.value = '引擎没有确认一条不同的同源生成任务，请在实验记录核对后再试。'
    } else createdRecord.value = record
  } catch {
    if (generation === epoch) replayError.value = '未能确认提交结果。请先检查实验记录，不要重复提交。'
  } finally {
    if (generation === epoch) busy.value = false
  }
}
onBeforeUnmount(() => { active?.abort(); epoch++ })
</script>

<style scoped>
.replay-card{border:1px solid #cddfcf;border-radius:8px;padding:16px;margin:16px 0 0;background:#f4f9f4}
.replay-card h3,.replay-result p{margin:0}.replay-card code{overflow-wrap:anywhere}
.replay-form .s-key-values{margin:0 0 12px}.replay-form .s-field{max-width:15rem;margin:0}
.replay-form .s-actions{margin:10px 0}.replay-result .s-actions{margin:6px 0 0}
</style>

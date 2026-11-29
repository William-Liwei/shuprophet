<template>
  <div class="s-page s-assistant-page"><div class="s-page-heading"><div><p class="s-eyebrow">YOUR DATA, IN CONVERSATION</p><h1>关于数据，我们接着聊。</h1><p>结合工作区中的数据与实验，理解结果，找到下一步。</p></div><span class="s-engine-label"><span class="s-dot"></span>{{ assistantStatus }}</span></div><section class="s-chat-panel"><div class="s-chat-context"><el-icon><Coin /></el-icon><label>当前数据<select aria-label="当前数据集" :value="studio.selectedId" @change="studio.select($event.target.value)"><option v-if="!studio.datasets.length" value="">尚未选择数据</option><option v-for="d in studio.datasets" :key="d.id" :value="d.id">{{ d.name }}</option></select></label><button class="s-icon-btn" aria-label="清空当前数据的对话" title="清空当前数据的对话" @click="clear"><el-icon><RefreshRight /></el-icon></button></div>
    <div ref="conversation" class="s-chat-messages" aria-live="polite" aria-relevant="additions"><div v-if="!thread.length" class="s-chat-welcome"><span class="s-chat-symbol"><el-icon><ChatDotRound /></el-icon></span><p class="s-eyebrow">SHUPROPHET ASSISTANT</p><h2>从一个问题，走向下一次发现。</h2><p>我可以帮助你理解数据画像、模式分布和质量报告，<br />也可以带你完成一次数据生成实验。</p><div class="s-chat-prompts"><button v-for="prompt in prompts" :key="prompt" :disabled="busy || !assistantReady" @click="send(prompt)">{{ prompt }} <span>↗</span></button></div></div><article v-for="(message, i) in thread" :key="i" :class="['s-chat-message', message.role]"><span class="s-message-avatar">{{ message.role === 'user' ? '你' : 'SHU' }}</span><div class="s-message-content"><div class="s-message-meta"><strong>{{ message.role === 'user' ? '你' : '鼠先知助手' }}</strong><small v-if="message.dataset">{{ message.dataset }}</small></div><p>{{ message.text }}</p><small v-if="message.truncated" class="s-muted">模型回复达到长度上限，可以继续追问。</small><div v-if="message.evidence?.length" class="s-chat-evidence"><span v-for="item in message.evidence" :key="item.id">{{ item.label }} · {{ item.id.slice(0, 8) }}</span></div><div v-if="message.actions?.length" class="s-actions"><RouterLink v-for="action in message.actions" :key="action.to" :to="action.to" class="s-button small">{{ action.label }} →</RouterLink></div></div></article><div v-if="busy && pendingDataset === studio.selectedId" class="s-chat-thinking" role="status"><span class="s-spinner"></span>模型正在结合工作区证据回答…</div></div>
    <div v-if="retryable" class="s-chat-recovery">
      <p role="status">上一个问题未收到已保存的回复。手动重试才会再次发送，并使用当前数据集的实验上下文。</p>
      <button type="button" class="s-button small" :disabled="!assistantReady" @click="retryLast">重试上一个问题</button>
    </div>
    <div v-if="!assistantReady" class="s-chat-recovery">
      <p role="status">{{ studio.connected ? '当前引擎未启用模型对话。仍可使用数据与实验功能。' : '工作区未连接。可先起草问题，连接后再发送。' }}</p>
      <RouterLink to="/help" class="s-button small">检查连接与工作区 →</RouterLink>
      <RouterLink to="/datasets" class="s-button small">前往数据资产 →</RouterLink>
    </div>
    <form class="s-chat-composer" @submit.prevent="send()"><textarea v-model="input" aria-label="向鼠先知助手提问" placeholder="例如：这些数据有哪些模式？合成数据是否改善了下游表现？" maxlength="2000" rows="2" aria-describedby="assistant-draft-count" @keydown.enter.exact="enterToSend"></textarea><div><span id="assistant-draft-count">{{ input.length }} / 2000 字 · 未发送草稿仅在此页面保留</span><button class="s-button primary" type="submit" :disabled="busy || !input.trim() || !assistantReady"><el-icon><Promotion /></el-icon>发送</button></div></form></section><p class="s-chat-footnote">浏览器保留本次会话。问题、近期对话和实验摘要会发送至配置的模型服务；不发送原始数据窗口。切换数据后使用对应上下文，回答请结合实验来源核对。</p></div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChatDotRound, Coin, Promotion, RefreshRight } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import { browserStore } from '../../utils/studioRecords.mjs'
import { assistantReply, assistantError } from '../../utils/assistantReply.mjs'
const key = 'studio-llm-conversation-v1'
const studio = useStudioStore(), drafts = ref(new Map()), busy = ref(false), conversation = ref(null), pendingDataset = ref('')
const assistantReady = computed(() => studio.connected && studio.capabilities?.assistant?.configured === true)
const assistantStatus = computed(() => !studio.connected ? '工作区未连接' : assistantReady.value ? 'LLM 对话已配置' : '当前引擎未启用模型对话')
const input = computed({ get: () => drafts.value.get(studio.selectedId) || '', set: value => {
  if (value) drafts.value.set(studio.selectedId, value)
  else drafts.value.delete(studio.selectedId)
} })
let live = true
const prompts = ['概览一下当前数据', '发现了哪些模式，下一步怎么做？', '质量报告说明了什么？', 'APCL 和 SDFlow 的研究价值是什么？']
function loadMessages() {
  try {
    const rows = JSON.parse(browserStore('sessionStorage', key) || '[]')
    return Array.isArray(rows) ? rows.filter(m => ['user', 'assistant'].includes(m?.role) &&
      typeof m.text === 'string' && typeof m.datasetId === 'string').slice(-40).map(m => {
      if (m.role !== 'assistant' || m.error) return m
      const clean = assistantReply({ message: m.text, answer_source: 'llm', evidence: m.evidence, actions: m.actions, truncated: m.truncated })
      return { ...m, evidence: clean?.evidence || [], actions: clean?.actions || [] }
    }) : []
  } catch { return [] }
}
const messages = ref(loadMessages())
const thread = computed(() => messages.value.filter(m => m.datasetId === studio.selectedId))
const retryable = computed(() => {
  const candidate = [...thread.value].reverse().find(m => m.role === 'user')
  return !busy.value && ['pending','failed'].includes(candidate?.delivery) ? candidate : null
})
function saveMessages() {
  messages.value = messages.value.slice(-40)
  browserStore('sessionStorage', key, JSON.stringify(messages.value))
}
async function scroll() {
  await nextTick()
  if (conversation.value) conversation.value.scrollTop = thread.value.length || busy.value ? conversation.value.scrollHeight : 0
}
function retryLast() {
  const message = retryable.value
  if (message && assistantReady.value) deliver(message)
}
function send(prompt) {
  const preset = typeof prompt === 'string'
  const text = (preset ? prompt : input.value).trim()
  if (!text || text.length > 2000 || busy.value || !assistantReady.value) return
  const message = { role: 'user', text, dataset: studio.selected?.name, datasetId: studio.selectedId, delivery:'pending' }
  messages.value.push(message)
  if (!preset) input.value = ''
  deliver(messages.value.at(-1))
}
async function deliver(message) {
  if (busy.value || !assistantReady.value || message.datasetId !== studio.selectedId) return
  const { text, dataset, datasetId } = message
  const epoch = studio.workspaceEpoch, context = studio.assistantContext()
  const history = thread.value.slice(0, thread.value.indexOf(message))
    .filter(m => !m.error && !['pending','failed'].includes(m.delivery)).slice(-8)
    .map(m => ({ role: m.role, content: m.text.slice(-4000) }))
  // Retrying replaces the local failure entry instead of appending duplicate prompts.
  const prior = messages.value.indexOf(message)
  if (messages.value[prior+1]?.error && messages.value[prior+1].datasetId === datasetId) messages.value.splice(prior+1,1)
  message.delivery = 'pending'
  busy.value = true; pendingDataset.value = datasetId
  saveMessages()
  scroll()
  try {
    const response = await studio.ask(text, history, context)
    if (!live || epoch !== studio.workspaceEpoch) return
    const reply = assistantReply(response)
    if (!reply) throw new Error('Invalid assistant reply')
    message.delivery = 'answered'
    messages.value.push({ role: 'assistant', text: reply.message, actions: reply.actions, evidence: reply.evidence, truncated: reply.truncated, source: 'llm', dataset, datasetId })
    saveMessages()
  } catch (err) {
    if (!live || epoch !== studio.workspaceEpoch) return
    message.delivery = 'failed'
    messages.value.push({ role: 'assistant', text: assistantError(err), error: true, dataset, datasetId })
    saveMessages()
  } finally { busy.value = false; pendingDataset.value = ''; if (live) await scroll() }
}
function enterToSend(event) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  send()
}
function clear() {
  if (busy.value) return
  messages.value = messages.value.filter(m => m.datasetId !== studio.selectedId)
  saveMessages()
  scroll()
}
watch(() => studio.selectedId, scroll)
watch(() => studio.workspaceEpoch, () => { messages.value = []; drafts.value.clear(); scroll() })
onBeforeUnmount(() => { live = false; drafts.value.clear() })
onMounted(scroll)
</script>


<style scoped>
.s-chat-recovery{padding:.8rem 1rem;display:flex;align-items:center;flex-wrap:wrap;gap:.5rem .75rem;border-top:1px solid var(--s-line,#ccd9d2)}
.s-chat-recovery p{flex:1 1 14rem;margin:0}
</style>

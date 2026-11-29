<template>
  <div class="s-page"><div class="s-page-heading"><div><p class="s-eyebrow">02 / GENERATE</p><h1>创造你需要，尚未拥有的数据。</h1><p>基于已发现的结构构建候选样本，让数据扩充成为可验证的实验。</p></div><span class="s-engine-label"><span class="s-dot"></span>鼠先知引擎</span></div>
    <section v-if="unconfirmed" class="s-panel s-generation-receipt" aria-label="待核对的生成回执">
      <div class="s-section-heading"><div><span class="s-eyebrow">EXACT GENERATION RECEIPT</span><h2>待核对的生成回执</h2></div></div>
      <p>原结构 <code>{{ unconfirmed.recipe.discovery_id }}</code> · {{ unconfirmed.recipe.count }} 个窗口 · 种子 {{ unconfirmed.recipe.seed }} · 幅度 {{ unconfirmed.recipe.strength }} · {{ unconfirmed.recipe.target === null ? '整体分布' : '模式 ID ' + unconfirmed.recipe.target }}</p>
      <p class="receipt-status" role="status">{{ receiptMessage }}</p>
      <p v-if="!persisted" class="s-amber">浏览器无法保存此回执；请在此标签页停留直到核对完成。</p>
      <p class="s-muted">修改下方配方不会更改此次请求。请先只查结果，或对原请求安全重试。相同回执最多生成一次，不会占用第二个实验名额。</p>
      <div class="s-actions">
        <button type="button" class="s-button small" :disabled="busy || !canResolveReceipt" @click="resolveReceipt(false)">只查回执，不生成</button>
        <button type="button" class="s-button small" :disabled="busy || !canResolveReceipt || receiptTerminal" @click="resolveReceipt(true)">按原请求安全重试</button>
        <button type="button" class="s-button small" :disabled="busy" @click="receiptTerminal ? discardReceipt() : discardPrompt = true">{{ receiptTerminal ? '清除这条回执' : '停止追踪此回执' }}</button>
      </div>
      <div v-if="discardPrompt" class="receipt-discard">
        <p>停止追踪不取消后台实验。若原请求已成功，之后开始新实验会另占名额；建议先查回执。</p>
        <div class="s-actions"><button type="button" class="s-button small" @click="discardPrompt = false">继续保留</button><button type="button" class="s-button small" @click="discardReceipt">确认停止追踪</button></div>
      </div>
    </section>
    <aside v-if="confirmedReceipt" class="s-panel s-generation-receipt" role="status">
      已核对生成记录 <RouterLink :to="runLink(confirmedReceipt)">{{ confirmedReceipt.id }} →</RouterLink>。再次提交将开启新的实验。
    </aside>
    <div v-if="draft.requested && !pinned" class="s-panel s-empty" aria-label="载入配方链接">
      <el-icon><MagicStick /></el-icon><h3>按链接载入生成配方</h3>
      <p v-if="draftError || draft.error" role="status">{{ draftError || draft.error }}</p>
      <p v-else-if="draftLoading" role="status">正在核对链接中的原结构实验…</p>
      <p v-else role="status">请先连接工作区，再读取这份配方。</p>
      <button type="button" class="s-button" @click="leaveDraft">退出此配方链接</button>
    </div>
    <div v-else-if="!ready" class="s-panel s-empty"><el-icon><MagicStick /></el-icon><h3>先理解数据，再创造数据</h3><p>完成一份数据的结构发现后，即可选择模式并生成候选窗口。</p><RouterLink to="/discover" class="s-button primary">前往结构发现 →</RouterLink></div>
    <template v-else><div class="s-generation-layout">
      <form class="s-panel s-generation-form" @submit.prevent="run">
        <span class="s-eyebrow">GENERATION RECIPE</span><h2>定义你的数据实验</h2>
        <div v-if="pinned" class="s-draft-lock">
          <p><strong>已按链接锁定来源。</strong> 你可以编辑参数；新编辑不会改写原链接，也不会自动运行。</p>
          <button type="button" class="s-button small" @click="leaveDraft">解除来源锁定</button>
        </div>
        <label class="s-field">源结构实验
          <select :value="source.id" :disabled="Boolean(pinned)" @change="chooseSource($event.target.value)"><option v-for="j in sources" :key="j.id" :value="j.id">{{ j.id }} · {{ j.config.window }} 步 / {{ j.config.columns.length }} 个变量</option></select>
        </label>
        <label class="s-field">目标覆盖
          <select v-model="target" @change="targetNotice = ''">
            <option value="" disabled>请选择可生成的目标</option>
            <option value="all">整体分布</option>
            <option v-for="cluster in clusters" :key="cluster.id" :value="String(cluster.id)" :disabled="cluster.unavailable">{{ modeLabel(cluster) }}</option>
          </select>
        </label>
        <p v-if="targetNotice" class="s-field-help s-amber" role="status">{{ targetNotice }}</p>
        <p class="s-field-help">整体分布用于总体扩充；选择有训练窗口的具体模式可探索低覆盖区域。</p>
        <div class="s-two-col">
          <label class="s-field">生成窗口数<input v-model.number="count" type="number" min="8" :max="Math.max(8, recipe.work.maxWindows)" step="1" required aria-describedby="generation-work" /></label>
          <label class="s-field">随机种子<input v-model.number="seed" type="number" min="0" max="2147483647" step="1" required /></label>
        </div>
        <label class="s-field">变化幅度 <span>{{ strength.toFixed(2) }}</span><input v-model.number="strength" type="range" min="0.01" max="0.3" step="0.01" /></label>
        <div class="s-range-labels"><span>靠近原始模式</span><span>探索更多变化</span></div>
        <div class="s-recipe-summary">
          <span>窗口长度 <b>{{ source.config.window }}</b></span><span>数值变量 <b>{{ source.config.columns.length }}</b></span>
          <span>训练 / 留出 <b>{{ displayCount(source.result?.train_windows, number) }} / {{ displayCount(source.result?.holdout_windows, number) }}</b></span>
          <span>预计输出步数 <b>{{ number(recipe.work.steps) }}</b></span>
        </div>
        <div id="generation-work" class="s-work-estimate">
          <p>预计输出数值 <strong>{{ number(recipe.work.values) }}</strong><span v-if="recipe.work.ceiling"> / 基础版上限 {{ number(recipe.work.ceiling) }}</span></p>
          <small>窗口数 × 窗口长度 × 变量数；数值个数，不是文件大小。</small>
          <button v-if="recipe.work.exceeded && recipe.work.maxWindows >= 8" type="button" class="s-button small"
            @click="count = recipe.work.maxWindows">改为 {{ recipe.work.maxWindows }} 个窗口</button>
        </div>
        <BasicTemplateSupply v-if="guide.basic" :source="source" :target="target" :count="recipe.payload ? count : undefined" />
        <div class="s-sampling-guide" aria-label="生成试跑建议">
          <p v-if="guide.available !== null">这个目标记录了 <strong>{{ number(guide.available) }}</strong> 个可用训练窗口。</p>
          <p v-else>尚未记录此目标的可用训练窗口数，不把缺失当成零。</p>
          <p v-if="guide.overPool" role="status">请求数超过可用训练窗口。基础版会反复抽到源窗口并分别扰动，不代表发现了更多真实工况。</p>
          <p v-else-if="guide.basic">基础版从训练窗口有放回抽样，可能重复选中同一源窗口。</p>
          <div class="s-actions">
            <button v-if="guide.trial !== null && count !== guide.trial" type="button" class="s-button small" @click="applyTrial">
              试跑设为 {{ guide.trial }} 个窗口
            </button>
            <button v-if="priorCount !== null" type="button" class="s-button small" @click="undoTrial">撤销试跑设置</button>
          </div>
          <small>试跑只改窗口数，不提交任务，也不改变目标、种子或幅度。</small>
        </div>
        <p v-if="recipe.error" class="s-field-help s-amber" role="status">{{ recipe.error }}</p>
        <p v-if="otherActive && !sourceActive" class="s-field-help" role="status">
          此数据集的另一来源仍有任务在处理。
          <RouterLink :to="runLink(otherActive)">查看正在处理的任务</RouterLink>
        </p>
        <p v-if="submittedElsewhere" class="s-field-help" role="status">
          此次提交不属于当前显示的来源。
          <RouterLink :to="runLink(submittedElsewhere)">查看已提交的任务记录</RouterLink>
        </p>
        <details class="s-draft-review">
          <summary>检查与分享本次配方</summary>
          <dl>
            <div><dt>精确来源</dt><dd><code>{{ source.id }}</code></dd></div>
            <div><dt>变量顺序</dt><dd>{{ source.config.columns.join(' · ') }}</dd></div>
            <div><dt>覆盖目标</dt><dd>{{ selectedModeText }}</dd></div>
            <div><dt>窗口数 / 种子</dt><dd>{{ number(count) }} / {{ number(seed) }}</dd></div>
            <div><dt>变化幅度</dt><dd>{{ strength.toFixed(2) }}</dd></div>
          </dl>
          <p class="s-muted">链接只携带编号和参数，不包含样本、令牌，也不授予工作区权限。载入后仍需手动生成。</p>
          <button type="button" class="s-button small" :disabled="!copyableDraft" @click="copyDraft">复制当前配方链接</button>
          <p v-if="draftNotice" role="status" class="s-muted">{{ draftNotice }}</p>
          <label v-if="manualDraftLink" class="s-field">手动复制配方链接<input :value="manualDraftLink" readonly @focus="$event.target.select()" /></label>
        </details>
        <p v-if="receiptStartError" class="s-amber" role="alert">{{ receiptStartError }}</p>
        <button class="s-button primary full" :disabled="busy || running || unconfirmed || !recipe.payload || !studio.connected" type="submit"><el-icon><MagicStick /></el-icon>{{ running ? '鼠先知引擎正在生成…' : '生成并验证数据' }}</button>
      </form>
    <div class="s-generation-explainer">
      <section class="s-panel s-generate-story"><span class="s-eyebrow">STRUCTURE-AWARE AUGMENTATION</span><h2>补足覆盖，<br />不止于增加数量。</h2>
        <p>每次生成是一条可回看、可复核的实验链。</p>
        <ol class="s-vertical-steps">
          <li><span>01</span><div><strong>选择数据范围</strong><p>用整体分布铺底，或只扩充能找到训练窗口的目标模式。</p></div></li>
          <li v-if="guide.basic"><span>02</span><div><strong>基础版重采样与扰动</strong><p>从选中的训练窗抽样。当前幅度给每变量加入标准差约为其训练标准差 {{ percent(strength) }} 的高斯扰动；它不是相似度、筛选率或隐私参数。</p></div></li>
          <li v-else><span>02</span><div><strong>按当前引擎生成</strong><p>变化幅度的具体含义依引擎而定。缺少方法记录时，不假定与基础版相同。</p></div></li>
          <li><span>03</span><div><strong>看独立留出，不只看数量</strong><p>先读报告中的实际指标和缺失项。相同种子便于对照，不保证跨版本逐字节一致。</p></div></li>
        </ol>
      </section>
      <div class="s-info-note"><el-icon><InfoFilled /></el-icon><p>合成窗口相互独立，不应拼接成连续时间轴。数据扩充是否有价值，需要结合真实留出数据与具体任务判断。</p></div>
    </div></div>
    <section class="s-panel generation-history" aria-label="当前来源的生成记录">
      <div class="s-section-heading"><div><span class="s-eyebrow">SOURCE WORKSPACE</span><h2>当前来源的生成记录</h2></div><span class="s-muted">{{ sourceRuns.length }} 条</span></div>
      <p v-if="!activeRun" class="s-muted">这份结构实验还没有可见的生成记录。不会用其他来源的结果替代。</p>
      <template v-else>
        <label class="s-field">查看同源生成任务
          <select :value="activeRun.id" @change="visibleRunId = $event.target.value"><option v-for="job in sourceRuns" :key="job.id" :value="job.id">{{ job.id }} · {{ jobLabels[job.status] }}</option></select>
        </label>
        <p class="s-muted">这里显示所选运行的实际配方，不是尚未提交的上方设置。</p>
        <div class="s-recipe-summary source-run-recipe">
          <span>请求窗口 <b>{{ displayCount(activeRun.config?.count, number) }}</b></span>
          <span>种子 <b>{{ displayCount(activeRun.config?.seed, number) }}</b></span>
          <span>变化幅度 <b>{{ measure(activeRun.config?.strength, number, 0, 1) }}</b></span>
          <span>覆盖目标 <b>{{ recordedTarget }}</b></span>
        </div>
        <div class="s-actions">
          <RouterLink :to="runLink(activeRun)" class="s-button small">查看此任务记录</RouterLink>
          <RouterLink v-if="activeRun.status === 'completed'" :to="{ path: '/evaluate', query: { job: activeRun.id } }" class="s-button primary">查看质量报告 →</RouterLink>
        </div>
        <JobStatus :job="activeRun" />
        <template v-if="result">
          <p class="s-muted">已完成实验 <code>{{ activeRun.id }}</code> · {{ displayCount(result.sampling?.candidates, number) }} 个候选 · {{ measure(result.sampling?.acceptance_rate, percent, 0, 1) }} 接受率</p>
          <div class="sample-controls" aria-label="已完成任务的样例查看设置">
            <label v-if="columns.length" class="s-inline-field">查看变量<select v-model.number="channel"><option v-for="item in columns" :key="item.index" :value="item.index">{{ item.name }}</option></select></label>
            <label v-if="sampleChoices.holdout.length" class="s-inline-field">留出样本
              <select v-model="holdoutChoice"><option value="none">不显示</option><option v-for="row in sampleChoices.holdout" :key="row.key" :value="row.key">留出窗口 {{ row.position }}</option></select>
            </label>
            <label v-if="sampleChoices.synthetic.length" class="s-inline-field">合成样本
              <select v-model="syntheticChoice"><option value="all">全部可预览样例</option><option value="none">不显示</option><option v-for="row in sampleChoices.synthetic" :key="row.key" :value="row.key">合成窗口 {{ row.position }}</option></select>
            </label>
          </div>
          <StudioChart v-if="preview" :option="preview" accessible-name="留出窗口与合成窗口示例" axis-label="窗口内步数" />
          <p v-else class="s-muted" role="status">{{ sampleChoices.count ? '尚未选择要显示的留出或合成窗口。' : '此变量未提供有效的窗口样例。' }}</p>
          <ul v-if="visibleSamples.length" class="sample-notes" aria-label="已显示窗口的原始值范围与有效步数">
            <li v-for="row in visibleSamples" :key="row.key"><strong>{{ sampleName(row) }}</strong> · {{ row.valid }} / {{ row.steps }} 有效步 ·
              原始范围 {{ number(row.min) }} ～ {{ number(row.max) }}</li>
          </ul>
          <GenerationSampleSteps v-if="visibleSamples.length" :key="activeRun.id"
            :series="visibleSamples" :channel="channel" :variable="columns[channel]?.name || '当前变量'" @marker="sampleMarker=$event" />
          <p class="s-chart-note">每类最多预览前 24 个窗口。同一变量切换窗口时保留同一纵轴；缺失步留空，不当作 0。窗口是独立示例，不拼接时间轴，也不能代替评估报告。</p>
        </template>
      </template>
    </section></template>
  </div>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MagicStick, InfoFilled } from '@element-plus/icons-vue'
import { useStudioStore } from '../../stores/studio'
import StudioChart from '../../components/studio/StudioChart.vue'
import GenerationSampleSteps from '../../components/studio/GenerationSampleSteps.vue'
import BasicTemplateSupply from '../../components/studio/BasicTemplateSupply.vue'
import JobStatus from '../../components/studio/JobStatus.vue'
import { lines, number, percent } from '../../components/studio/chartOptions'
import { channelOf, columnsOf, displayCount, measure, record } from '../../components/studio/experimentEvidence.mjs'
import { recipeTarget, validSource } from '../../components/studio/experimentRecipe.mjs'
import { generationModes, generationPreflight } from '../../utils/generationPreflight.mjs'
import { confirmDraftSource, generationDraftQuery, parseGenerationDraft } from '../../utils/generationDraft.mjs'
import { generationGuidance } from '../../utils/generationGuidance.mjs'
import { displayedGenerationWindows, generationPreviewChoices } from '../../utils/generationPreviewChoices.mjs'
import { inProgress, pickSourceRun, scopedGenerationRuns } from '../../utils/generationRunHistory.mjs'
import { isJobId } from '../../utils/studioLineage.mjs'
import { browserStore } from '../../utils/studioRecords.mjs'
import { RECEIPT_KEY, newGenerationReceipt, receiptCapability, storedGenerationReceipt } from '../../utils/generationReceipt.mjs'
const studio = useStudioStore(), route = useRoute(), router = useRouter(), count = ref(96), seed = ref(42), strength = ref(0.08), target = ref('all'), busy = ref(false), channel = ref(0)
const draft = computed(() => parseGenerationDraft(route.query))
const pinned = ref(null), draftLoading = ref(false), draftError = ref(''), draftNotice = ref(''), manualDraftLink = ref('')
let draftController, draftCopySequence = 0
const sources = computed(() => studio.discoveries.filter(job => validSource(job, studio.selectedId)))
const source = computed(() => draft.value.requested ? pinned.value
  : sources.value.find(job => job.id === studio.discovery?.id) || sources.value[0])
const ready = computed(() => Boolean(source.value))
const clusters = computed(() => generationModes(source.value, studio.capabilities))
function modeLabel(mode) {
  const name = typeof mode.name === 'string' && mode.name.trim() ? mode.name : `模式 ID ${mode.id}`
  const availability = mode.unavailableReason || (mode.count === null ? '训练窗口数未记录' : `${number(mode.count)} 个训练窗口`)
  return `${name} · ${availability}`
}
const recipe = computed(() => generationPreflight(source.value, studio.selectedId,
  { count: count.value, seed: seed.value, strength: strength.value, target: target.value }, studio.capabilities))
const guide = computed(() => generationGuidance(source.value, target.value, count.value, studio.capabilities))
const priorCount = ref(null)
function applyTrial() {
  const trial = guide.value.trial
  if (trial === null || trial === count.value) return
  priorCount.value = count.value
  count.value = trial
}
function undoTrial() {
  if (priorCount.value === null) return
  const prior = priorCount.value
  priorCount.value = null
  count.value = prior
}
watch(count, value => { if (value !== guide.value.trial) priorCount.value = null })
watch([() => source.value?.id, () => studio.workspaceEpoch], () => { priorCount.value = null })
const targetNotice = ref('')
const selectedModeText = computed(() => target.value === 'all' ? '整体分布'
  : clusters.value.find(mode => String(mode.id) === target.value)?.name || (target.value ? `模式 ID ${target.value}` : '未选定'))
const copyableDraft = computed(() => generationDraftQuery(recipe.value.payload))
watch([() => route.fullPath, () => studio.connected, () => studio.workspaceEpoch], async ([, connected]) => {
  draftController?.abort()
  pinned.value = null
  draftLoading.value = false; draftError.value = ''
  const request = draft.value
  if (!request.requested || !connected || request.error) return
  const controller = new AbortController()
  draftController = controller
  draftLoading.value = true
  try {
    const known = studio.jobs.find(row => row.id === request.sourceId && row.kind === 'discover'
      && validSource(row, row.config?.dataset_id))
    const exact = known || await studio.loadJob(request.sourceId, { signal: controller.signal })
    if (controller.signal.aborted) return
    const checked = confirmDraftSource(request, exact, studio.datasets)
    if (checked.error) { draftError.value = checked.error; return }
    if (studio.selectedId !== checked.datasetId) studio.select(checked.datasetId)
    studio.discoveryId = exact.id
    count.value = request.count; seed.value = request.seed; strength.value = request.strength; target.value = request.target
    targetNotice.value = ''
    pinned.value = exact
  } catch {
    if (!controller.signal.aborted) draftError.value = '暂时无法读取这份配方的原来源；请重载此链接后再试。'
  } finally {
    if (!controller.signal.aborted) draftLoading.value = false
  }
}, { immediate: true })
watch(copyableDraft, () => { draftCopySequence++; draftNotice.value = ''; manualDraftLink.value = '' })
async function copyDraft() {
  const query = copyableDraft.value
  if (!query) return
  const sequence = ++draftCopySequence
  const link = new URL(router.resolve({ path: '/generate', query }).href, window.location.origin).href
  manualDraftLink.value = ''
  try {
    await navigator.clipboard.writeText(link)
    if (sequence === draftCopySequence) draftNotice.value = '当前配方链接已复制。'
  } catch {
    if (sequence === draftCopySequence) {
      draftNotice.value = '无法自动复制，请选择下方链接。'
      manualDraftLink.value = link
    }
  }
}
function leaveDraft() { router.replace({ path: '/generate' }) }
onBeforeUnmount(() => { draftController?.abort(); draftCopySequence++ })
// A ?target link from Discover can prefill only the source active at entry.
// After a source change even a matching numeric ID belongs to a different cluster.
let appliedTarget = false
watch(() => route.query.target, () => { appliedTarget = false; targetNotice.value = '' }, { flush: 'sync' })
watch([() => route.query.target, () => studio.selectedId, () => source.value?.id], ([query, datasetId, sourceId], previous) => {
  if (draft.value.requested) return
  const initialLink = query !== undefined && !appliedTarget
  if (!sourceId || !datasetId) { target.value = 'all'; return }
  if (initialLink) {
    appliedTarget = true
    const next = recipeTarget(query, source.value)
    target.value = next ?? ''
    targetNotice.value = next === null ? '链接中的模式不属于当前实验，请手动选择覆盖目标。' : ''
  } else if (previous && (datasetId !== previous[1] || sourceId !== previous[2])) {
    if (target.value !== 'all') targetNotice.value = '结构实验已更换，请重新选择覆盖目标。'
    target.value = 'all'
  }
}, { immediate: true })
function chooseSource(id) { studio.discoveryId = id }
const jobLabels = { queued: '排队', running: '运行中', completed: '已完成', failed: '未完成' }
const visibleRunId = ref(''), submittedElsewhere = ref(null), sampleMarker = ref(null)
const sourceRuns = computed(() => scopedGenerationRuns(studio.jobs, source.value))
const activeRun = computed(() => pickSourceRun(sourceRuns.value, visibleRunId.value, studio.generationId))
const sourceActive = computed(() => sourceRuns.value.find(inProgress))
const otherActive = computed(() => studio.generations.find(job => inProgress(job) && job.config?.discovery_id !== source.value?.id && isJobId(job.id)))
const running = computed(() => Boolean(sourceActive.value || otherActive.value))
const runLink = job => ({ name: 'experiments', query: { job: job.id } })
watch([() => source.value?.id, () => studio.workspaceEpoch], () => { visibleRunId.value = '' })
watch(() => studio.workspaceEpoch, () => { submittedElsewhere.value = null })
watch(() => activeRun.value?.id, () => { channel.value = 0; sampleMarker.value = null })
const result = computed(() => activeRun.value?.status === 'completed' ? record(activeRun.value.result) : null)
const recordedTarget = computed(() => {
  const mode = activeRun.value?.config.target
  return mode === null ? '整体分布' : Number.isSafeInteger(mode) && mode >= 0 ? `模式 ID ${mode}` : '未记录'
})
const columns = computed(() => columnsOf(result.value))
watch(columns, items => { channel.value = channelOf(items, channel.value) ?? 0 })
const holdoutChoice = ref('none'), syntheticChoice = ref('all')
const sampleChoices = computed(() => generationPreviewChoices(result.value?.preview, channelOf(columns.value, channel.value)))
watch([() => activeRun.value?.id, sampleChoices], ([id, picks], prior) => {
  const wholeNewRun = !prior || id !== prior[0]
  if (wholeNewRun || (holdoutChoice.value !== 'none' && !picks.holdout.some(row => row.key === holdoutChoice.value)) ||
    (!prior?.[1]?.holdout.length && holdoutChoice.value === 'none')) holdoutChoice.value = picks.holdout[0]?.key || 'none'
  if (wholeNewRun || (!['all','none'].includes(syntheticChoice.value) && !picks.synthetic.some(row => row.key === syntheticChoice.value))) syntheticChoice.value = 'all'
}, { immediate: true })
const visibleSamples = computed(() => displayedGenerationWindows(sampleChoices.value, holdoutChoice.value, syntheticChoice.value))
watch(visibleSamples, items=>{ if(!items.length)sampleMarker.value=null })
const sampleName = row => `${row.source === 'holdout' ? '留出窗口' : '合成窗口'} ${row.position}`
const preview = computed(() => {
  const marker = sampleMarker.value
  const series = visibleSamples.value.map(row => ({
    name: sampleName(row), data: row.data,
    ...(row.source === 'holdout' ? { itemStyle: { color: '#737f75' }, lineStyle: { width: 1.8, type: 'dashed' } } : {}),
    ...(marker ? {
      showSymbol:true, showAllSymbol:true, symbolSize:9,
      symbol:(_,p)=>p.dataIndex+1===marker&&Number.isFinite(row.data[p.dataIndex])?'circle':'none',
      itemStyle:{ ...(row.source==='holdout'?{color:'#737f75'}:{}), borderColor:'#21204e', borderWidth:2.5 },
    } : {showSymbol:false}),
  }))
  const size = Math.max(0, ...series.map(s => s.data.length))
  if (!size) return null
  const chart = lines(series, Array.from({ length: size }, (_, i) => i + 1))
  const [min, max] = sampleChoices.value.domain
  return { ...chart, yAxis: { ...chart.yAxis, min, max } }
})
const storedReceipt = () => storedGenerationReceipt(browserStore('sessionStorage', RECEIPT_KEY))
const unconfirmed = ref(storedReceipt()), confirmedReceipt = ref(null), persisted = ref(Boolean(unconfirmed.value))
const receiptState = ref('unknown'), discardPrompt = ref(false), receiptStartError = ref('')
const receiptProcess = computed(() => receiptCapability(studio.capabilities))
const processChanged = computed(() => Boolean(unconfirmed.value && studio.connected && receiptProcess.value !== unconfirmed.value.process))
const canResolveReceipt = computed(() => Boolean(unconfirmed.value && studio.connected && !processChanged.value))
const receiptEnd = new Set(['restarted','expired','removed','source-missing','invalid','mismatch'])
const receiptTerminal = computed(() => processChanged.value || receiptEnd.has(receiptState.value))
const receiptLabels = {
  unknown: '还不知道服务器是否已完成此请求。请先核对，不要用新配方重复提交。',
  checking: '正在只查回执，不会发起生成…',
  running: '正在提交同一个请求；即使上次已经成功，也只会返回原记录…',
  missing: '这次只读核对时未找到完成记录。仍可按原回执安全重试。',
  limited: '当前实验名额已用完；腾出名额后可以继续按原请求重试。',
  'journal-full': '回执暂时已满，未生成新实验。可稍后重试。',
  restarted: '本地引擎会话已经更换，不能用新会话解释旧请求；不会自动重新生成。',
  expired: '核对期已过；不会提交旧回执。若要重新开始，先检查实验记录。',
  removed: '此请求曾生成的实验已被移除；不会重新创建。',
  'source-missing': '原结构已不可用，不会换成其他来源重跑。',
  invalid: '引擎拒绝了此次配方或回执，没有生成新实验。',
  mismatch: '回执内容与原请求不符，不能按这个编号重跑。',
}
const receiptMessage = computed(() => receiptLabels[processChanged.value ? 'restarted' : receiptState.value] || receiptLabels.unknown)
function keepReceipt(value) {
  unconfirmed.value = value
  browserStore('sessionStorage', RECEIPT_KEY, JSON.stringify(value))
  persisted.value = storedReceipt()?.id === value.id
}
function discardReceipt() {
  if (storedReceipt()?.id === unconfirmed.value?.id) browserStore('sessionStorage', RECEIPT_KEY, null)
  unconfirmed.value = null; discardPrompt.value = false; receiptState.value = 'unknown'
}
watch(() => studio.workspaceEpoch, () => { unconfirmed.value = null; confirmedReceipt.value = null; discardPrompt.value = false; receiptState.value = 'unknown' })
function reportSubmitted(submitted) {
  if (scopedGenerationRuns([submitted], source.value).length) visibleRunId.value = submitted.id
  else if (isJobId(submitted?.id)) submittedElsewhere.value = submitted
}
async function resolveReceipt(resume, initial = false) {
  const envelope = unconfirmed.value, workspace = studio.workspaceEpoch
  if (!envelope || busy.value || !canResolveReceipt.value || (resume && receiptTerminal.value)) return
  busy.value = true; discardPrompt.value = false
  receiptState.value = resume ? 'running' : 'checking'
  try {
    const result = await studio.resolveGenerationReceipt(envelope, resume)
    if (workspace !== studio.workspaceEpoch || envelope.id !== unconfirmed.value?.id) return
    if (result.job) {
      discardReceipt()
      // Normal successful submissions keep the existing presentation; recovered
      // results show an explicit link, even when another source is active.
      if (!initial) confirmedReceipt.value = result.job
      reportSubmitted(result.job)
    } else receiptState.value = result.state
  } catch (err) {
    if (workspace === studio.workspaceEpoch && envelope.id === unconfirmed.value?.id) {
      receiptState.value = err.response?.status === 409 ? 'mismatch' : err.response?.status === 400 ? 'invalid' : 'unknown'
    }
  } finally { busy.value = false }
}
async function run() {
  const { payload } = recipe.value
  if (busy.value || running.value || unconfirmed.value || !payload || !studio.connected) return
  submittedElsewhere.value = null; confirmedReceipt.value = null; receiptStartError.value = ''
  if (receiptProcess.value) {
    const envelope = newGenerationReceipt(receiptProcess.value, payload)
    if (!envelope) { receiptStartError.value = '无法建立本机回执，未提交生成。请刷新后再试。'; return }
    keepReceipt(envelope)
    return resolveReceipt(true, true)
  }
  const workspace = studio.workspaceEpoch
  busy.value = true
  try {
    const submitted = await studio.submit('generate', payload)
    if (workspace === studio.workspaceEpoch) reportSubmitted(submitted)
  } catch { /* Store banner */ } finally { busy.value = false }
}
</script>

<style scoped>
.s-generation-receipt{margin-bottom:18px;overflow-wrap:anywhere;border-inline-start:3px solid var(--s-accent,#4b8c6e)}
.receipt-discard{margin-top:12px;padding:10px;border:1px solid #dfc49c;border-radius:8px}
.s-generation-receipt .s-actions{flex-wrap:wrap}
.s-work-estimate{border:1px solid #d6e6da;border-radius:9px;padding:10px 12px;background:#f5faf5}
.s-work-estimate p{margin:0;color:#234634}.s-work-estimate small{display:block;color:#506958}
.s-work-estimate button{margin-top:8px}
.s-draft-lock{padding:9px 11px;background:#edf5ee;border-radius:8px}
.s-draft-lock p{margin:0 0 8px}
.s-draft-review{border-top:1px solid #dce7df;padding-top:10px}
.s-draft-review summary{font-weight:650}.s-draft-review dl{display:grid;gap:6px;margin:10px 0}
.s-draft-review dl div{display:grid;grid-template-columns:6rem minmax(0,1fr);gap:8px}
.s-draft-review dd{margin:0;overflow-wrap:anywhere}.s-draft-review dt{color:#4b6252}
.generation-history{margin-top:18px}
.generation-history .s-field{max-width:33rem}.generation-history code{overflow-wrap:anywhere}
.source-run-recipe{margin:8px 0;min-width:0}
.s-sampling-guide{padding:10px 12px;border:1px solid #d6e6da;border-radius:8px}
.s-sampling-guide p{margin:0 0 7px}.s-sampling-guide small{color:#4b6252}
.s-sampling-guide .s-actions{margin:0 0 6px}
.sample-controls{display:flex;gap:8px 14px;flex-wrap:wrap}.sample-controls .s-inline-field{margin:0}
.sample-notes{margin:10px 0;padding-inline-start:20px;color:#4b6252;font-size:.87em}
</style>

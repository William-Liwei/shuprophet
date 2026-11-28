<template>
  <div class="studio-shell" :data-motion="motionReduced ? 'reduced' : 'normal'" :data-density="preferences.density" @keydown.esc="closeNavigation()">
    <a href="#main-content" class="s-skip" :tabindex="menuOpen || overlayOpen ? -1 : undefined" :aria-hidden="menuOpen || overlayOpen || undefined" @click.prevent="focusMain">跳到主要内容</a>
    <button v-if="menuOpen" type="button" class="s-backdrop" aria-hidden="true" tabindex="-1" @click="closeNavigation()"></button>
    <aside ref="sidebar" id="workspace-navigation" :inert="overlayOpen ? '' : undefined" :class="['s-sidebar', { open: menuOpen }]"
      :role="menuOpen ? 'dialog' : undefined" :aria-modal="menuOpen || undefined"
      :aria-label="menuOpen ? '工作区导航' : undefined" @keydown.tab="keepDrawerFocus">
      <button v-if="menuOpen" class="s-drawer-close" type="button" aria-label="关闭导航" @click="closeNavigation()"><el-icon aria-hidden="true"><Close /></el-icon></button>
      <WorkspaceRouteLink to="/" class="s-brand" aria-label="鼠先知 ShuProphet 工作台" @navigated="followNavigation"><img :src="brandLogo" alt="" width="1328" height="542" /></WorkspaceRouteLink>
      <div class="s-workspace"><span class="s-workspace-symbol">W</span><span>Research workspace<small>数据智能工作区</small></span><el-icon><Lock /></el-icon></div>
      <template v-if="favoritePages.length">
        <span class="s-nav-label">常用页面</span>
        <nav aria-label="常用页面"><WorkspaceRouteLink v-for="item in favoritePages" :key="item.path" :to="item.path" @navigated="followNavigation"><el-icon aria-hidden="true"><Star /></el-icon><span>{{ item.name }}</span></WorkspaceRouteLink></nav>
      </template>
      <span class="s-nav-label">WORKSPACE</span>
      <nav aria-label="主要导航"><WorkspaceRouteLink v-for="item in primary" :key="item.path" :to="item.path" :class="{ active: route.path === item.path }" @navigated="followNavigation"><el-icon><component :is="item.icon" /></el-icon><span>{{ item.name }}</span><small>{{ item.en }}</small></WorkspaceRouteLink></nav>
      <span class="s-nav-label s-nav-label-secondary">RESEARCH & VISION</span>
      <nav aria-label="研究与产品"><WorkspaceRouteLink to="/research" :class="{ active: route.path === '/research' }" @navigated="followNavigation"><el-icon><Cpu /></el-icon><span>科研与产品愿景</span><span class="s-small-count">2</span></WorkspaceRouteLink><WorkspaceRouteLink to="/algorithms" :class="{ active: route.path === '/algorithms' }" @navigated="followNavigation"><el-icon><Reading /></el-icon><span>研究文库</span></WorkspaceRouteLink><WorkspaceRouteLink to="/tools" :class="{ active: route.path === '/tools' }" @navigated="followNavigation"><el-icon><TrendCharts /></el-icon><span>下游预测工具</span></WorkspaceRouteLink><a href="https://weili.space" target="_blank" rel="noopener noreferrer"><el-icon><Link /></el-icon><span>Wei Li · 个人主页</span><span>↗</span></a></nav>
      <div class="s-sidebar-bottom"><div class="s-local-state"><span :class="['s-dot', { offline: !studio.connected || browserPolicy.remoteOffline || browserPolicy.needsCheck }]"></span>{{ browserPolicy.remoteOffline ? '浏览器报告离线' : browserPolicy.needsCheck ? '等待重新检查' : studio.connected ? engineLabel : '等待引擎连接' }}<button aria-label="连接设置" @click="openSettings"><el-icon><Setting /></el-icon></button></div><WorkspaceRouteLink v-if="contextHelp" class="s-help-link s-guide-drawer-link" :to="contextHelp" @navigated="followNavigation">查看本页帮助</WorkspaceRouteLink><WorkspaceRouteLink class="s-help-link s-prefs-link" to="/help#workspace-preferences" @navigated="followNavigation">界面与快捷键</WorkspaceRouteLink><WorkspaceRouteLink class="s-help-link" to="/help" @navigated="followNavigation">连接与帮助</WorkspaceRouteLink><small>可复现的实验，可追溯的数据。</small><div class="s-version">SHUPROPHET <span>DATA STUDIO / MVP</span></div></div>
    </aside>
    <div class="s-body" :inert="menuOpen || overlayOpen ? '' : undefined"><header class="s-topbar"><button ref="navigationButton" class="s-menu-toggle s-icon-btn" aria-label="展开导航" :aria-expanded="menuOpen" aria-controls="workspace-navigation" @click="toggleNavigation"><el-icon><Menu /></el-icon></button><WorkspaceRouteLink to="/" class="s-mobile-brand" @navigated="followNavigation" aria-label="鼠先知 ShuProphet 工作台"><img :src="brandLogo" alt="" width="1328" height="542" /></WorkspaceRouteLink><div class="s-breadcrumb"><span class="s-breadcrumb-prefix">Workspace /</span><strong>{{ route.meta.title || 'Data Studio' }}</strong></div><div class="s-top-actions"><WorkspaceRouteLink v-if="contextHelp" :to="contextHelp" class="s-icon-btn s-guide-header-link" @navigated="followNavigation" aria-label="查看本页帮助" title="查看本页帮助"><el-icon aria-hidden="true"><QuestionFilled /></el-icon></WorkspaceRouteLink><span class="s-pill">RESEARCH PREVIEW</span><button ref="jumpButton" type="button" class="s-icon-btn" aria-label="快捷导航"  :aria-keyshortcuts="activeShortcut.aria" :title="activeShortcut.aria ? `快捷导航（${activeShortcut.label}）` : '快捷导航'" @click="openJump"><el-icon aria-hidden="true"><Search /></el-icon></button><span v-if="studio.pending.length" class="s-pending-label">{{ studio.pending.length }} 个计算任务</span><button class="s-icon-btn" aria-label="刷新工作区" :disabled="checkDisabled" @click="checkConnection"><el-icon><Refresh /></el-icon></button><span class="s-avatar">WL</span></div></header>
      <main ref="content" id="main-content" class="s-main" tabindex="-1" :aria-label="route.meta.title || '工作台主要内容'">
        <div v-if="browserPolicy.remoteOffline || browserPolicy.needsCheck" class="s-network-note" role="status">
          <div><strong>{{ connectionHealth.title }}</strong><p>{{ connectionHealth.detail }}</p></div>
          <button v-if="!browserPolicy.remoteOffline" type="button" class="s-button small" :disabled="checkDisabled" @click="checkConnection">重新检查工作区</button>
          <RouterLink class="s-text-link" to="/help">排查连接</RouterLink>
        </div>
        <div v-if="studio.error && !browserPolicy.remoteOffline && !browserPolicy.needsCheck" class="s-error" role="alert"><span>{{ studio.error }}</span><button v-if="studio.authRequired" class="s-button small" @click="openSettings">连接设置</button><button v-else class="s-button small" :disabled="checkDisabled" @click="checkConnection">重试连接</button><button class="s-icon-btn" aria-label="关闭错误提示" @click="studio.error = ''">×</button></div><RouterView /></main>
      <footer class="s-footer"><span>SHUPROPHET / TIME SERIES DATA INTELLIGENCE</span><span>Understand. Create. Validate.</span></footer>
    </div>
    <WorkspaceJump v-model="jumpOpen" @select="followJump" @closed="restoreJumpFocus" />
    <el-dialog v-model="settings" title="工作区连接" width="min(440px, 92vw)" :close-on-click-modal="!connecting" :close-on-press-escape="!connecting" :show-close="!connecting" @closed="restoreAfterSettings" @opened="focusToken">
      <p class="s-muted">只有管理员配置受控工作区时才需要令牌。本机基础版默认不需要。令牌只保存在当前标签页会话；清空后保存会断开当前受控工作区。</p>
      <form id="engine-token-form" @submit.prevent="connect">
        <label class="s-field">工作区访问令牌<input ref="tokenInput" v-model="accessToken" :type="showToken ? 'text' : 'password'" autocomplete="off" placeholder="输入访问令牌" /></label>
        <button class="s-button small s-token-reveal" type="button" :aria-pressed="showToken" @click="showToken = !showToken">{{ showToken ? '隐藏令牌' : '显示令牌' }}</button>
        <p v-if="tokenError" class="s-info-note" role="alert">{{ tokenError }}</p>
      </form>
      <template #footer><button type="button" class="s-button" :disabled="connecting" @click="settings = false">取消</button>
        <button form="engine-token-form" type="submit" class="s-button primary" :disabled="connectionWriteBlocked">{{ connecting ? '正在连接…' : '保存并连接' }}</button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { House, Coin, Aim, MagicStick, CircleCheck, List, ChatDotRound, Cpu, Reading, TrendCharts, Link, Lock, Setting, Menu, Refresh, Close, Search, Star, QuestionFilled } from '@element-plus/icons-vue'
import { useStudioStore } from './stores/studio'
import WorkspaceJump from './components/studio/WorkspaceJump.vue'
import WorkspaceRouteLink from './components/studio/WorkspaceRouteLink.vue'
import { shellFocusOn } from './utils/workspaceNavigationFlow.mjs'
import { browserStore } from './utils/studioRecords.mjs'
import { PIN_KEY, changePin, parsePins, pinnedDestinations } from './utils/workspacePins.mjs'
import { DEFAULT_PREFERENCES, PREFERENCE_KEY, normalizePreferences, parsePreferences, reducedWorkspaceMotion } from './utils/workspacePreferences.mjs'
import { SHORTCUTS, matchesWorkspaceShortcut } from './utils/workspaceShortcuts.mjs'
import { readPreferenceBundle } from './utils/workspacePortable.mjs'
import { contextualHelpTarget } from './utils/workspaceGuide.mjs'
import { connectionPolicy, workspaceAddressScope, workspaceHealth } from './utils/workspaceConnection.mjs'
const route = useRoute(), router = useRouter(), studio = useStudioStore()
const preferences = ref(parsePreferences(browserStore('localStorage', PREFERENCE_KEY)))
const systemMotionReduced = ref(false), preferenceStatus = ref('')
const contextHelp = computed(() => contextualHelpTarget(route.path))
const activeShortcut = computed(() => SHORTCUTS[preferences.value.shortcut])
const motionReduced = computed(() => reducedWorkspaceMotion(preferences.value, systemMotionReduced.value))
function updatePreferences(changes) {
  const next = normalizePreferences({ ...preferences.value, ...changes })
  if (JSON.stringify(next) === JSON.stringify(preferences.value)) return
  preferences.value = next
  const serialized = JSON.stringify(next)
  browserStore('localStorage', PREFERENCE_KEY, serialized)
  preferenceStatus.value = browserStore('localStorage', PREFERENCE_KEY) === serialized
    ? '界面偏好已应用并保存在此浏览器。' : '界面偏好已应用，浏览器未允许保存。'
}
function resetPreferences() { updatePreferences(DEFAULT_PREFERENCES) }
function syncPreferences(event) {
  if (event.key !== PREFERENCE_KEY) return
  preferences.value = parsePreferences(event.newValue)
  preferenceStatus.value = '已同步另一标签页的界面偏好。'
}
let systemMotionQuery
function applySystemMotion(event) { systemMotionReduced.value = event.matches }
provide('workspace-preferences', { preferences, activeShortcut, motionReduced, preferenceStatus, updatePreferences, resetPreferences })
provide('workspace-reduce-motion', motionReduced)
const pins = ref(parsePins(browserStore('localStorage', PIN_KEY)))
const favoritePages = computed(() => pinnedDestinations(pins.value))
const pinStatus = ref('')
function updatePin(command, path) {
  const next = changePin(pins.value, command, path)
  if (JSON.stringify(next) === JSON.stringify(pins.value)) return
  pins.value = next
  const serialized = JSON.stringify(next)
  browserStore('localStorage', PIN_KEY, serialized)
  const name = pinnedDestinations([path])[0]?.name
  const change = command==='add' ? `已固定 ${name}。` : command==='remove' ? `已移除 ${name}。`
    : command==='up' ? `已上移 ${name}。` : command==='down' ? `已下移 ${name}。` : '已清空常用页面。'
  pinStatus.value = browserStore('localStorage', PIN_KEY) === serialized
    ? change
    : change + '浏览器未保存偏好，当前标签页仍可使用。'
}
function syncPins(event) {
  if (event.key === PIN_KEY) {
    pins.value = parsePins(event.newValue)
    pinStatus.value = '已同步另一标签页的常用页面设置。'
  }
}
provide('workspace-pins', { pins, favoritePages, pinStatus, updatePin })
provide('apply-workspace-preference-bundle', snapshot => {
  const { bundle } = readPreferenceBundle(JSON.stringify(snapshot))
  if (!bundle) return { applied:false, persisted:false }
  preferences.value=bundle.settings
  pins.value=bundle.pins
  const view=JSON.stringify(bundle.settings), rail=JSON.stringify(bundle.pins)
  browserStore('localStorage', PREFERENCE_KEY, view)
  browserStore('localStorage', PIN_KEY, rail)
  preferenceStatus.value=''
  pinStatus.value=''
  return { applied:true, persisted: browserStore('localStorage', PREFERENCE_KEY)===view && browserStore('localStorage', PIN_KEY)===rail }
})
const brandLogo = import.meta.env.BASE_URL + 'logo.png'
const engineLabel = computed(() => {
  const engine = studio.capabilities?.engine
  if (engine === 'basic') return '鼠先知引擎-基础版'
  if (engine === 'private') return '鼠先知引擎-私有版'
  return '引擎已连接'
})
const menuOpen = ref(false), settings = ref(false), accessToken = ref(''), tokenInput = ref(null), showToken = ref(false), tokenError = ref(''), connecting = ref(false)
const browserOnline = ref(null), addressScope = ref('other'), needsCheck = ref(false), checkedAt = ref(null), checking = ref(false)
const browserPolicy = computed(() => connectionPolicy(addressScope.value, browserOnline.value, needsCheck.value))
const connectionHealth = computed(() => workspaceHealth(studio, browserPolicy.value))
const checkDisabled = computed(() => checking.value || studio.loading || connecting.value || browserPolicy.value.remoteOffline)
const connectionWriteBlocked = computed(() => connecting.value || checking.value || browserPolicy.value.remoteOffline)
async function checkConnection() {
  if (checkDisabled.value) return
  checking.value = true
  try {
    await studio.refresh()
    checkedAt.value = Date.now()
    if (!browserPolicy.value.remoteOffline) needsCheck.value = false
  } finally { checking.value = false }
}
provide('workspace-connection', { browserPolicy, connectionHealth, checkDisabled, checkedAt, checkConnection })
function observeBrowser(event) {
  browserOnline.value = event.type === 'online'
  if (browserPolicy.value.remoteOffline) needsCheck.value = true
}
const navigationButton = ref(null), sidebar = ref(null), content = ref(null)
const jumpButton = ref(null), jumpOpen = ref(false)
const overlayOpen = computed(() => jumpOpen.value || settings.value)
let jumpFocus = null, jumpDestination = ''
function openJump(event) {
  if (settings.value || menuOpen.value || jumpOpen.value) return
  jumpFocus = event?.currentTarget instanceof HTMLElement ? event.currentTarget : document.activeElement
  jumpDestination = ''
  jumpOpen.value = true
}
provide('open-workspace-jump', openJump)
function followJump(path) {
  jumpDestination = path
}
async function restoreJumpFocus() {
  // The dialog's closed event precedes its v-model update on native Escape.
  // Set the closed state now so Vue removes inert before restoring focus.
  jumpOpen.value = false
  if (jumpDestination) {
    jumpFocus = null
    const destination = jumpDestination
    jumpDestination = ''
    await router.push(destination)
    await nextTick()
    if (destination === '/help#workspace-pins') {
      const pinsPanel = document.getElementById('workspace-pins')
      if (pinsPanel) pinsPanel.focus({ preventScroll: false })
      else focusMain()
    } else focusMain()
  } else {
    const returnTo = jumpFocus
    jumpFocus = null
    await nextTick()
    if (returnTo?.isConnected) returnTo.focus()
    else jumpButton.value?.focus()
  }
}
function jumpShortcut(event) {
  if (settings.value || menuOpen.value || jumpOpen.value || !matchesWorkspaceShortcut(event, preferences.value.shortcut)) return
  event.preventDefault()
  openJump()
}
let mobileQuery
let priorScroll
let restoreDrawerFocus = false
function focusMain() { content.value?.focus() }
function lockScroll() {
  if (priorScroll !== undefined) return
  priorScroll = document.body.style.overflow
  document.body.style.overflow = 'hidden'
}
function releaseScroll() {
  if (priorScroll === undefined) return
  document.body.style.overflow = priorScroll
  priorScroll = undefined
}
async function closeNavigation(restore = true) {
  if (!menuOpen.value) return
  menuOpen.value = false
  releaseScroll()
  await nextTick()
  if (restore) navigationButton.value?.focus()
}
function keepDrawerFocus(event) {
  if (!menuOpen.value || event.metaKey || event.ctrlKey || event.altKey) return
  const options = Array.from(sidebar.value?.querySelectorAll('a[href], button:not(:disabled)') || [])
  const first = options[0], last = options.at(-1), on = document.activeElement
  if (first && (event.shiftKey ? on === first : on === last)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first)?.focus()
  }
}
async function toggleNavigation() {
  if (menuOpen.value) return closeNavigation()
  if (mobileQuery && !mobileQuery.matches) return
  menuOpen.value = true
  lockScroll()
  await nextTick()
  ;(sidebar.value?.querySelector('nav a[aria-current="page"]') ||
    sidebar.value?.querySelector('nav a') || sidebar.value?.querySelector('button'))?.focus()
}
async function followNavigation({ to,from }) {
  if (menuOpen.value) await closeNavigation(false)
  if (!shellFocusOn(to,from)) return
  await nextTick()
  if (route.fullPath===to.fullPath) content.value?.focus({preventScroll:true})
}
function resizeNavigation(event) {
  if (!event.matches && menuOpen.value) closeNavigation(false)
}
async function openSettings() {
  if (settings.value) return
  restoreDrawerFocus = menuOpen.value
  if (menuOpen.value) await closeNavigation(false)
  accessToken.value = browserStore('sessionStorage', 'studio-access-token')
  showToken.value = false
  tokenError.value = ''
  settings.value = true
}
provide('open-workspace-settings', openSettings)
function focusToken() { tokenInput.value?.focus() }
async function restoreAfterSettings() {
  settings.value = false
  const focusDrawer = restoreDrawerFocus
  restoreDrawerFocus = false
  showToken.value = false
  accessToken.value = ''
  await nextTick()
  if (focusDrawer) navigationButton.value?.focus()
}
watch(() => route.fullPath, () => { if(menuOpen.value) closeNavigation(false) })
const primary = [{ path: '/', name: '工作台', en: 'Overview', icon: House }, { path: '/datasets', name: '数据集', en: 'Datasets', icon: Coin }, { path: '/discover', name: '结构发现', en: 'Discover', icon: Aim }, { path: '/generate', name: '数据生成', en: 'Generate', icon: MagicStick }, { path: '/evaluate', name: '质量评估', en: 'Evaluate', icon: CircleCheck }]
primary.push({ path: '/experiments', name: '实验记录', en: 'Experiments', icon: List }, { path: '/assistant', name: '交互助手', en: 'Assistant', icon: ChatDotRound })
async function connect() {
  if (connectionWriteBlocked.value) return
  connecting.value = true
  tokenError.value = ''
  try {
    await studio.setAccessToken(accessToken.value)
    checkedAt.value = Date.now()
    if (!browserPolicy.value.remoteOffline) needsCheck.value = false
    if (studio.connected) settings.value = false
    else tokenError.value = studio.authRequired ? '此工作区未接受这个令牌。请确认令牌和目标工作区。' : '尚未连通引擎，请检查服务状态后重试。'
  } finally { connecting.value = false }
}
onMounted(() => {
  systemMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  applySystemMotion(systemMotionQuery)
  systemMotionQuery.addEventListener?.('change', applySystemMotion)
  window.addEventListener('storage', syncPreferences)
  mobileQuery = window.matchMedia('(max-width: 760px)')
  mobileQuery.addEventListener('change', resizeNavigation)
  document.addEventListener('keydown', jumpShortcut)
  addressScope.value = workspaceAddressScope(window.location.hostname)
  browserOnline.value = navigator.onLine ?? null
  if (browserPolicy.value.remoteOffline) needsCheck.value = true
  window.addEventListener('online', observeBrowser)
  window.addEventListener('offline', observeBrowser)
  window.addEventListener('storage', syncPins)
  checkConnection()
  studio.startPolling()
})
onUnmounted(() => {
  systemMotionQuery?.removeEventListener?.('change', applySystemMotion)
  window.removeEventListener('storage', syncPreferences)
  mobileQuery?.removeEventListener('change', resizeNavigation)
  document.removeEventListener('keydown', jumpShortcut)
  window.removeEventListener('online', observeBrowser)
  window.removeEventListener('offline', observeBrowser)
  window.removeEventListener('storage', syncPins)
  releaseScroll()
  studio.stopPolling()
})
</script>
<style scoped>
.s-network-note { display:flex; align-items:center; gap:10px 14px; flex-wrap:wrap; margin:0 0 14px;
  background:#fbf2df; color:#543e1f; border:1px solid #d8b775; border-radius:8px; padding:10px 14px; }
.s-network-note>div { flex:1 1 320px; }
.s-network-note p { margin:2px 0 0; }
.s-help-link { display:inline-block; margin-top:8px; color:#dcefe7; text-decoration:underline; text-underline-offset:3px; }
.s-guide-drawer-link { display:none; margin-right:12px; }
@media (max-width:760px) { .s-guide-drawer-link { display:inline-block; } .s-guide-header-link { display:none; } }
.s-prefs-link { margin-right: 12px; }
.s-token-reveal { margin-top:10px; }
.s-drawer-close {
  display: inline-flex; align-self: flex-end; align-items: center; justify-content: center;
  width: 44px; height: 44px; margin-top: -10px; margin-bottom: 5px; flex-shrink: 0;
  background: transparent; color: #edf5ef; border: 1px solid #638274; border-radius: 8px;
}
</style>
<style>
/* Scoped by the workbench attribute; the standalone project landing is unaffected. */
.studio-shell[data-motion="reduced"] *, .studio-shell[data-motion="reduced"] *::before,
.studio-shell[data-motion="reduced"] *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; scroll-behavior: auto !important; }
.studio-shell[data-motion="reduced"] .s-spin { animation: none !important; }
@media (min-width: 761px) and (pointer: fine) {
  .studio-shell[data-density="compact"] .s-table th,
  .studio-shell[data-density="compact"] .s-table td { padding-block: 7px; }
}
</style>

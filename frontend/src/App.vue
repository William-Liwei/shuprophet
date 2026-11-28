<template>
  <div class="studio-shell" @keydown.esc="closeNavigation()">
    <a href="#main-content" class="s-skip" @click.prevent="focusMain">跳到主要内容</a>
    <button v-if="menuOpen" class="s-backdrop" aria-label="关闭导航" @click="closeNavigation()"></button>
    <aside ref="sidebar" id="workspace-navigation" :class="['s-sidebar', { open: menuOpen }]">
      <RouterLink to="/" class="s-brand" aria-label="鼠先知 ShuProphet 工作台" @click="followNavigation"><img :src="brandLogo" alt="" width="1328" height="542" /></RouterLink>
      <div class="s-workspace"><span class="s-workspace-symbol">W</span><span>Research workspace<small>数据智能工作区</small></span><el-icon><Lock /></el-icon></div>
      <span class="s-nav-label">WORKSPACE</span>
      <nav aria-label="主要导航"><RouterLink v-for="item in primary" :key="item.path" :to="item.path" :class="{ active: route.path === item.path }" @click="followNavigation"><el-icon><component :is="item.icon" /></el-icon><span>{{ item.name }}</span><small>{{ item.en }}</small></RouterLink></nav>
      <span class="s-nav-label s-nav-label-secondary">RESEARCH & VISION</span>
      <nav aria-label="研究与产品"><RouterLink to="/research" :class="{ active: route.path === '/research' }" @click="followNavigation"><el-icon><Cpu /></el-icon><span>科研与产品愿景</span><span class="s-small-count">2</span></RouterLink><RouterLink to="/algorithms" :class="{ active: route.path === '/algorithms' }" @click="followNavigation"><el-icon><Reading /></el-icon><span>研究文库</span></RouterLink><RouterLink to="/tools" :class="{ active: route.path === '/tools' }" @click="followNavigation"><el-icon><TrendCharts /></el-icon><span>下游预测工具</span></RouterLink><a href="https://weili.space" target="_blank" rel="noopener noreferrer"><el-icon><Link /></el-icon><span>Wei Li · 个人主页</span><span>↗</span></a></nav>
      <div class="s-sidebar-bottom"><div class="s-local-state"><span :class="['s-dot', { offline: !studio.connected }]"></span>{{ studio.connected ? engineLabel : '等待引擎连接' }}<button aria-label="连接设置" @click="settings = true"><el-icon><Setting /></el-icon></button></div><small>可复现的实验，可追溯的数据。</small><div class="s-version">SHUPROPHET <span>DATA STUDIO / MVP</span></div></div>
    </aside>
    <div class="s-body"><header class="s-topbar"><button ref="navigationButton" class="s-menu-toggle s-icon-btn" :aria-label="menuOpen ? '关闭导航' : '展开导航'" :aria-expanded="menuOpen" aria-controls="workspace-navigation" @click="toggleNavigation"><el-icon><Menu /></el-icon></button><RouterLink to="/" class="s-mobile-brand" aria-label="鼠先知 ShuProphet 工作台"><img :src="brandLogo" alt="" width="1328" height="542" /></RouterLink><div class="s-breadcrumb"><span class="s-breadcrumb-prefix">Workspace /</span><strong>{{ route.meta.title || 'Data Studio' }}</strong></div><div class="s-top-actions"><span class="s-pill">RESEARCH PREVIEW</span><span v-if="studio.pending.length" class="s-pending-label">{{ studio.pending.length }} 个计算任务</span><button class="s-icon-btn" aria-label="刷新工作区" :disabled="studio.loading" @click="studio.refresh"><el-icon><Refresh /></el-icon></button><span class="s-avatar">WL</span></div></header>
      <main ref="content" id="main-content" class="s-main" tabindex="-1"><div v-if="studio.error" class="s-error" role="alert"><span>{{ studio.error }}</span><button v-if="studio.authRequired" class="s-button small" @click="settings = true">连接设置</button><button v-else class="s-button small" @click="studio.refresh">重试连接</button><button class="s-icon-btn" aria-label="关闭错误提示" @click="studio.error = ''">×</button></div><RouterView /></main>
      <footer class="s-footer"><span>SHUPROPHET / TIME SERIES DATA INTELLIGENCE</span><span>Understand. Create. Validate.</span></footer>
    </div>
    <el-dialog v-model="settings" title="工作区连接" width="min(440px, 92vw)"><p class="s-muted">需要访问令牌的工作区，请在此输入。令牌仅保存在当前浏览器会话中。清空并保存可解除当前令牌，旧工作区内容会从这里清除。</p><label class="s-field">工作区访问令牌<input v-model="accessToken" type="password" autocomplete="off" placeholder="输入访问令牌" @keyup.enter="connect" /></label><template #footer><button class="s-button primary" @click="connect">保存并连接</button></template></el-dialog>
  </div>
</template>
<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { House, Coin, Aim, MagicStick, CircleCheck, List, ChatDotRound, Cpu, Reading, TrendCharts, Link, Lock, Setting, Menu, Refresh } from '@element-plus/icons-vue'
import { useStudioStore } from './stores/studio'
import { browserStore } from './utils/studioRecords.mjs'
const route = useRoute(), studio = useStudioStore()
const brandLogo = import.meta.env.BASE_URL + 'logo.png'
const engineLabel = computed(() => {
  const engine = studio.capabilities?.engine
  if (engine === 'basic') return '鼠先知引擎-基础版'
  if (engine === 'private') return '鼠先知引擎-私有版'
  return '引擎已连接'
})
const menuOpen = ref(false), settings = ref(false), accessToken = ref(browserStore('sessionStorage', 'studio-access-token'))
const navigationButton = ref(null), sidebar = ref(null), content = ref(null)
function focusMain() { content.value?.focus() }
async function closeNavigation(restore = true) {
  if (!menuOpen.value) return
  menuOpen.value = false
  await nextTick()
  if (restore) navigationButton.value?.focus()
}
async function toggleNavigation() {
  if (menuOpen.value) return closeNavigation()
  menuOpen.value = true
  await nextTick()
  sidebar.value?.querySelector('nav a')?.focus()
}
async function followNavigation() {
  if (!menuOpen.value) return
  await closeNavigation(false)
  focusMain()
}
const primary = [{ path: '/', name: '工作台', en: 'Overview', icon: House }, { path: '/datasets', name: '数据集', en: 'Datasets', icon: Coin }, { path: '/discover', name: '结构发现', en: 'Discover', icon: Aim }, { path: '/generate', name: '数据生成', en: 'Generate', icon: MagicStick }, { path: '/evaluate', name: '质量评估', en: 'Evaluate', icon: CircleCheck }]
primary.push({ path: '/experiments', name: '实验记录', en: 'Experiments', icon: List }, { path: '/assistant', name: '交互助手', en: 'Assistant', icon: ChatDotRound })
async function connect() { settings.value = false; await studio.setAccessToken(accessToken.value) }
onMounted(() => { studio.refresh(); studio.startPolling() })
onUnmounted(studio.stopPolling)
</script>

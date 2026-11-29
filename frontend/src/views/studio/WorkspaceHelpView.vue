<template>
  <div class="s-page s-help-page">
    <div class="s-page-heading"><div>
      <p class="s-eyebrow">WORKSPACE HELP</p>
      <h1>连接与自助排查</h1>
      <p>区分本地工作台、受控工作区和静态宣传页。</p>
    </div><RouterLink to="/" class="s-button">返回工作台</RouterLink></div>
    <section class="s-panel help-status" aria-labelledby="help-status">
      <div>
        <p class="s-eyebrow">当前连接</p>
        <h2 id="help-status">{{ connection.title }}</h2>
        <p role="status" class="s-muted">{{ connection.detail }}</p>
      </div>
      <div class="s-actions">
        <RouterLink v-if="studio.connected && !browserPolicy.remoteOffline && !browserPolicy.needsCheck" to="/datasets" class="s-button primary">前往数据集</RouterLink>
        <button type="button" :class="['s-button', { primary: !studio.connected }]" :disabled="checkDisabled" @click="checkConnection">检查连接</button>
        <button v-if="!browserPolicy.remoteOffline && (studio.authRequired || !studio.connected)" type="button" class="s-button" @click="openSettings?.()">连接设置</button>
      </div>
    </section>
    <WorkspaceGuide />
    <WorkspaceBrowserReadiness ref="browserReadiness" />
    <section class="s-panel" aria-labelledby="help-diagnostics">
      <h2 id="help-diagnostics">连接报告</h2>
      <p class="s-muted">可复制给管理员辨别是浏览器信号还是引擎状态。不会包含访问地址、令牌、文件名或实验编号。</p>
      <pre ref="diagnostics">{{ summary }}</pre>
      <button type="button" class="s-button small" @click="copyDiagnostic">复制连接报告</button>
      <p v-if="diagnosticNote" role="status" class="s-muted">{{ diagnosticNote }}</p>
      <p class="s-muted">连接正常但无法保存或下载？<a href="#browser-readiness" @click="browserReadiness?.reveal()">检查浏览器本机能力</a></p>
    </section>
    <section class="s-panel" aria-labelledby="help-commands">
      <h2 id="help-commands">在自己的电脑上运行</h2>
      <p class="s-muted">下载仓库后，在其根目录打开终端。首次运行需要 Python 3.11 与 Node.js 22。</p>
      <label class="s-inline-field">系统 <select v-model="platform"><option value="posix">macOS / Linux</option><option value="windows">Windows</option></select></label>
      <div class="help-command"><code ref="commandText">{{ command }}</code><button type="button" class="s-button small" @click="copyCommand">复制启动命令</button></div>
      <p v-if="copyNote" role="status" class="s-muted">{{ copyNote }}</p>
      <p class="s-muted">保持该终端窗口打开，然后在同一台电脑访问 <code>http://127.0.0.1:8080</code>。这个地址不会连接到其他人的服务器。</p>
    </section>
    <WorkspacePreferences />
    <section id="workspace-pins" tabindex="-1" class="s-panel" aria-labelledby="workspace-pins-title">
      <div class="s-section-heading"><div><h2 id="workspace-pins-title">固定常用页面</h2>
      <p class="s-muted">常用页会在侧栏和快捷导航排在前面。仅在此浏览器保存页面顺序，不保存访问历史或实验信息。</p></div>
      <span class="s-pill">{{ favoritePages.length }} / {{ MAX_PINS }}</span></div>
      <ol v-if="favoritePages.length" class="pin-list">
        <li v-for="(item,i) in favoritePages" :key="item.path">
          <RouterLink :to="item.path">{{ item.name }}</RouterLink>
          <div class="pin-row-actions">
            <button type="button" class="s-button small" :disabled="i===0" :aria-label="`上移 ${item.name}`" @click="movePin('up',item.path,$event)">上移</button>
            <button type="button" class="s-button small" :disabled="i===favoritePages.length-1" :aria-label="`下移 ${item.name}`" @click="movePin('down',item.path,$event)">下移</button>
            <button type="button" class="s-button small" :aria-label="`移除 ${item.name}`" @click="removePin(item.path)">移除</button>
          </div>
        </li>
      </ol>
      <p v-else class="s-muted">还没有固定页面。</p>
      <form class="pin-form" @submit.prevent="addPin">
        <label class="s-field">选择要固定的页面<select ref="pinPicker" v-model="pinChoice" :disabled="favoritePages.length>=MAX_PINS">
          <option value="">请选择</option><option v-for="item in pinnable" :key="item.path" :value="item.path">{{ item.name }}</option>
        </select></label>
        <button type="submit" class="s-button primary" :disabled="!pinChoice || favoritePages.length>=MAX_PINS">固定页面</button>
      </form>
      <p v-if="favoritePages.length>=MAX_PINS" class="s-muted">已达到 5 个页面上限。移除一项后可添加别的页面。</p>
      <p class="s-muted" role="status">{{ pinStatus }}</p>
    </section>
    <section class="s-panel help-checks" aria-labelledby="help-fixes">
      <h2 id="help-fixes">遇到问题时先看哪</h2>
      <details><summary>终端提示 8080 端口已经占用</summary><p>换一个端口启动：<code>{{ alternate }}</code>，然后访问 <code>http://127.0.0.1:8081</code>。不要尝试停止不认识的进程。</p></details>
      <details><summary>页面要求令牌或保存后仍无法进入</summary><p>使用此部署的管理员提供的令牌，确认访问的是正确的工作区。基础版默认在本机运行，不需要私有引擎密钥；不要使用 GitHub 个人令牌替代工作区令牌。</p></details>
      <details><summary>我能打开项目主页，但不能在那里上传数据</summary><p>GitHub Pages 是静态项目介绍和预计算演示，不接收 CSV。需要用自己的数据做实验时，请在本机启动工作台。</p></details>
      <details><summary>怎样快速打开实验页面</summary><p>点击顶部的快捷导航按钮<span v-if="activeShortcut.aria">，或按 {{ activeShortcut.label }}</span>。可用中文或英文搜索页面，再按上下键与回车打开。可在<a href="#workspace-preferences">工作台偏好</a>修改快捷键。</p></details>
      <details><summary>重启后找不到之前的基础版实验</summary><p>基础版实验记录和上传数据按进程保存，重启不会恢复。结束前先导出 ZIP；有需要时记下原始 CSV、结构实验参数和随机种子。</p></details>
    </section>
  </div>
</template>
<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useStudioStore } from '../../stores/studio'
import WorkspaceGuide from '../../components/studio/WorkspaceGuide.vue'
import WorkspaceBrowserReadiness from '../../components/studio/WorkspaceBrowserReadiness.vue'
import WorkspacePreferences from '../../components/studio/WorkspacePreferences.vue'
import { START_COMMANDS } from '../../utils/workspaceHelp.mjs'

import { useRoute } from 'vue-router'
import { workspaceDestinations } from '../../utils/workspaceNavigation.mjs'
import { MAX_PINS } from '../../utils/workspacePins.mjs'
import { supportSummary } from '../../utils/workspaceConnection.mjs'
const studio = useStudioStore(), route = useRoute()
const { activeShortcut } = inject('workspace-preferences')
const { pins, favoritePages, pinStatus, updatePin } = inject('workspace-pins')
const pinChoice=ref(''), pinPicker=ref(null), browserReadiness=ref(null)
const pinnable=computed(()=>workspaceDestinations.filter(item=>!pins.value.includes(item.path)))
watch(pinnable,items=>{if (pinChoice.value && !items.some(item=>item.path===pinChoice.value)) pinChoice.value=''})
async function movePin(command,path,event){
  const link=event.currentTarget.closest('li')?.querySelector('a')
  updatePin(command,path)
  await nextTick()
  link?.focus()
}
function addPin(){
  if(!pinChoice.value) return
  updatePin('add',pinChoice.value)
  pinChoice.value=''
}
async function removePin(path){
  updatePin('remove',path)
  await nextTick()
  pinPicker.value?.focus()
}
watch(()=>route.hash,async hash=>{
  if(['#workspace-pins','#workspace-preferences','#browser-readiness'].includes(hash)){
    await nextTick()
    if(hash==='#browser-readiness') browserReadiness.value?.reveal()
    requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'}))
  }
},{immediate:true})
const openSettings = inject('open-workspace-settings', null)
const platform = ref('posix'), commandText = ref(null), copyNote = ref('')
const { connectionHealth: connection, browserPolicy, checkedAt, checkDisabled, checkConnection } = inject('workspace-connection')
const diagnostics=ref(null), diagnosticNote=ref('')
const summary=computed(()=>supportSummary(studio,browserPolicy.value,checkedAt.value))
watch(summary,()=>{diagnosticNote.value=''})
async function copyDiagnostic(){
  try {
    await navigator.clipboard.writeText(summary.value)
    diagnosticNote.value='已复制连接报告。'
  } catch {
    selectVisibleText(diagnostics.value)
    diagnosticNote.value='浏览器未允许自动复制，可手动复制上方报告。'
  }
}
function selectVisibleText(element){
  const selection=window.getSelection()
  if(!selection || !element) return
  const range=document.createRange()
  range.selectNodeContents(element)
  selection.removeAllRanges()
  selection.addRange(range)
}
const command = computed(() => START_COMMANDS[platform.value])
const alternate = computed(() => platform.value === 'windows' ? 'py -3 scripts/start_local.py --port 8081' : START_COMMANDS.alternate)
watch(platform, () => { copyNote.value = '' })
async function copyCommand() {
  try {
    await navigator.clipboard.writeText(command.value)
    copyNote.value = '已复制启动命令。'
  } catch {
    selectVisibleText(commandText.value)
    copyNote.value = '浏览器未允许自动复制。可手动复制上方命令。'
  }
}
</script>
<style scoped>
pre { white-space:pre-wrap; overflow-wrap:anywhere; padding:12px; background:#f2f5f3; border:1px solid #dce8e0; border-radius:8px; }
#workspace-pins { scroll-margin-top: 18px; }
.pin-list { list-style:none; padding:0; margin:0 0 12px; }
.pin-list li { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:6px 14px; padding:8px 0; border-bottom:1px solid #dce8e0; }
.pin-list li>a { text-decoration:underline; text-underline-offset:3px; }
.pin-row-actions, .pin-form { display:flex; align-items:flex-end; flex-wrap:wrap; gap:8px; }
.pin-form label { margin:0; min-width:min(200px,100%); }
.help-status, .help-command { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:12px; }
.help-status p { margin:6px 0; }
.help-status .s-actions { margin:0; }
.help-command { margin:14px 0; padding:12px; border:1px solid #dce8e0; border-radius:8px; background:#f1f7f4; }
.help-command code, .help-checks code { overflow-wrap:anywhere; }
.help-checks details { border-top:1px solid #dce8e0; padding:11px 0; }
.help-checks summary { cursor:pointer; font-weight:600; }
.help-checks p { margin:6px 0 0; }
</style>

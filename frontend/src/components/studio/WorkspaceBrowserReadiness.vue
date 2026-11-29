<template>
  <section class="s-panel browser-readiness" aria-labelledby="browser-readiness-title" id="browser-readiness" tabindex="-1">
    <h2 id="browser-readiness-title">浏览器本机能力</h2>
    <p class="s-muted">连接成功也不代表浏览器允许保存偏好、复制或下载。以下检查只在当前浏览器执行，不读取已有的令牌、偏好或实验，也不向服务发送请求。</p>
    <details class="readiness-disclosure" ref="disclosure">
      <summary>测试浏览器功能</summary>
      <div class="readiness-grid">
        <div class="readiness-box">
          <h3>存储读写</h3>
          <p class="s-muted">分别写入、读取、删除一个临时测试值。通过不代表关闭浏览器后仍能保留。</p>
          <button type="button" class="s-button small" @click="testStorage">测试两种存储</button>
          <ul aria-live="polite" class="readiness-states">
            <li v-for="item in options" :key="item.kind">
              <strong>{{ item.name }}</strong><span :data-storage-state="storage[item.kind]">{{ stateText[storage[item.kind]][0] }}</span>
              <p class="s-muted">{{ stateText[storage[item.kind]][1] || item.note }}</p>
            </li>
          </ul>
        </div>
        <div class="readiness-box">
          <h3>复制与下载</h3>
          <p class="s-muted">按「复制」会尝试用下面的固定句子替换剪贴板，不读取剪贴板。若失败，仍可选中这段文字手动复制。</p>
          <div class="readiness-actions">
            <button type="button" class="s-button small" :disabled="copyState==='busy'" @click="copySample">复制测试句</button>
            <button type="button" class="s-button small" @click="downloadSample">下载测试文本</button>
          </div>
          <label class="s-field">固定测试句<input ref="sample" type="text" :value="CLIPBOARD_SAMPLE" readonly spellcheck="false"></label>
          <p v-if="copyState!=='idle'" role="status" id="browser-copy-test-status">{{ copyText[copyState] }}</p>
          <p v-if="downloaded==='requested'" role="status" id="browser-download-test-status">已请求下载 {{ DOWNLOAD_NAME }}。请到浏览器的下载列表确认；仅发出请求不能证明已存盘。</p>
          <p v-else-if="downloaded==='failed'" role="status" id="browser-download-test-status">未能发起下载。请查看当前浏览器的下载权限，或用独立浏览器打开工作台重试。</p>
        </div>
      </div>
    </details>
  </section>
</template>

<script setup>
import { reactive, ref } from 'vue'
import {
  probeWorkspaceStorage, CLIPBOARD_SAMPLE, DOWNLOAD_NAME, DOWNLOAD_SAMPLE,
} from '../../utils/workspaceBrowserReadiness.mjs'

const options = [
  { kind:'localStorage', name:'本地存储', note:'工作台用它保留显示偏好和常用页面；无痕窗口或浏览器清理策略可能在关闭后清除。' },
  { kind:'sessionStorage', name:'标签页会话存储', note:'工作台用它保留本标签页的连接状态与待重试操作；关闭标签页后不会保留。' },
]
const stateText = {
  idle:['未测试', ''],
  ok:['写入、读回与删除均通过',''],
  'blocked-read':['读取被阻止','允许此站点使用浏览器存储，或在普通的独立浏览器窗口打开。'],
  'blocked-write':['读取可用，写入未通过','检查当前站点权限或无痕／嵌入窗口的限制；不要先清除已有数据。'],
  quota:['写入失败：浏览器存储配额','可切换浏览器配置，或在备份后检查可清理的空间；未删除工作台数据。'],
  'not-retained':['写入后没有读回同一值','浏览器没有保留测试写入；检查站点权限后重试。'],
  'verify-blocked':['无法核对写入','无法读回本次临时写入，测试键已清除；检查站点权限后重试。'],
  unavailable:['当前浏览器没有提供该存储','用正常浏览器窗口打开工作台再试。'],
  collision:['临时键已存在，未写入','点“测试两种存储”重新生成测试键。'],
  cleanup:['写入成功，未能确认测试值已删除','浏览器未确认移除临时测试值。没有修改原有工作台记录。'],
}
const storage=reactive({localStorage:'idle',sessionStorage:'idle'})
const sample=ref(null), copyState=ref('idle'), downloaded=ref('idle')
const copyText = {
  busy:'正在请求浏览器复制固定测试句……',
  copied:'浏览器确认已复制固定测试句。可粘贴到空白位置核对。',
  blocked:'浏览器未确认复制。测试句已选中，可手动复制；没有读取剪贴板。',
}
function testStorage() {
  for (const {kind} of options) storage[kind]=probeWorkspaceStorage(window,kind)
}
async function copySample() {
  copyState.value='busy'
  try {
    await navigator.clipboard.writeText(CLIPBOARD_SAMPLE)
    copyState.value='copied'
  } catch {
    copyState.value='blocked'
    sample.value?.focus()
    sample.value?.select()
  }
}
function downloadSample() {
  let uri
  try {
    uri=URL.createObjectURL(new Blob([DOWNLOAD_SAMPLE],{type:'text/plain;charset=utf-8'}))
    const anchor=document.createElement('a')
    anchor.href=uri
    anchor.download=DOWNLOAD_NAME
    anchor.click()
    downloaded.value='requested'
  } catch {
    downloaded.value='failed'
  } finally {
    if (uri) setTimeout(()=>URL.revokeObjectURL(uri),2000)
  }
}
const disclosure=ref(null)
function reveal(){
  if(disclosure.value) {
    disclosure.value.open=true
    disclosure.value.querySelector('summary')?.focus({preventScroll:true})
  }
}
defineExpose({reveal})
</script>

<style scoped>
.browser-readiness{scroll-margin-top:18px}
.browser-readiness h2,.readiness-box h3{margin:0 0 6px}
.readiness-disclosure summary{min-height:44px;cursor:pointer;align-content:center;color:#24443a;font-weight:700}
.readiness-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.readiness-box{border:1px solid #dbe7df;border-radius:10px;padding:12px;min-width:0;overflow-wrap:anywhere}
.readiness-box h3{font-size:.98rem}
.readiness-box p{margin:4px 0 8px;font-size:.87rem}
.readiness-box [role=status]{font-size:.85rem;color:#204838}
.readiness-states{margin:9px 0 0;padding-left:0;list-style:none}
.readiness-states li{padding:6px 0;border-top:1px solid #e0e9e3}
.readiness-states span{display:inline-block;margin-left:7px;color:#516559;font-size:.8rem}
.readiness-states span[data-storage-state=ok]{color:#1a6643}
.readiness-states span:is([data-storage-state=blocked-read],[data-storage-state=blocked-write],[data-storage-state=quota],[data-storage-state=cleanup]){color:#854525}
.readiness-actions{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.readiness-box button{min-height:42px}
.readiness-box input{width:100%;min-width:0}
.readiness-box :focus-visible,.readiness-disclosure summary:focus-visible{outline:2px solid #256b52;outline-offset:2px}
@media(max-width:660px){.readiness-grid{grid-template-columns:minmax(0,1fr)}}
</style>

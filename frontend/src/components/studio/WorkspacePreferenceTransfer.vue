<template>
  <details class="preferences-transfer">
    <summary>备份或迁移工作台偏好</summary>
    <p class="s-muted">只包含显示密度、动画、快捷键和固定页面顺序。不会导出令牌、实验、历史、上传文件或工作区地址。</p>
    <div class="transfer-controls">
      <button type="button" class="s-button" @click="download">下载偏好 JSON</button>
      <label class="s-field">选择偏好 JSON<input type="file" accept=".json,application/json" @change="openFile" /></label>
    </div>
    <p v-if="reading" role="status">正在本机读取偏好文件。</p>
    <p v-if="error" class="s-info-note" role="alert">{{ error }}</p>
    <section v-if="candidate" class="transfer-preview" aria-label="导入预览">
      <h3>对照当前偏好</h3>
      <p class="s-muted">{{ changed.length ? '确认之前不会改变这个浏览器。固定页面将采用文件中的完整顺序。' : '文件与当前偏好相同，无需应用。' }}</p>
      <table class="s-table">
        <caption class="transfer-sr-only">当前偏好与文件偏好逐项对照</caption>
        <thead><tr><th scope="col">偏好</th><th scope="col">当前</th><th scope="col">文件</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <th scope="row">{{ row.label }}<small v-if="changed.includes(row.key)">将更改</small></th>
            <td>{{ row.before }}</td><td>{{ row.after }}</td>
          </tr>
        </tbody>
      </table>
      <div class="transfer-controls">
        <button type="button" class="s-button" @click="cancel">取消导入</button>
        <button type="button" class="s-button primary" :disabled="!changed.length" @click="apply">应用这些偏好</button>
      </div>
    </section>
    <p v-if="status" role="status" class="s-muted">{{ status }}</p>
  </details>
</template>
<script setup>
import { computed, inject, ref } from 'vue'
import { saveDownload } from '../../utils/studioDownload.mjs'
import { SHORTCUTS } from '../../utils/workspaceShortcuts.mjs'
import { pinnedDestinations } from '../../utils/workspacePins.mjs'
import { BUNDLE_MAX_BYTES, comparePreferenceBundles, preferenceBundle, readPreferenceBundle } from '../../utils/workspacePortable.mjs'
const { preferences } = inject('workspace-preferences')
const { pins } = inject('workspace-pins')
const applyBundle = inject('apply-workspace-preference-bundle')
const candidate=ref(null), error=ref(''), status=ref(''), reading=ref(false)
let request=0
const current=computed(()=>preferenceBundle(preferences.value,pins.value))
const changed=computed(()=>comparePreferenceBundles(current.value,candidate.value))
const labels={
  density:['桌面显示密度',bundle=>bundle.settings.density==='compact'?'紧凑':'舒展'],
  motion:['动画偏好',bundle=>bundle.settings.motion==='reduce'?'减少动画':'跟随系统'],
  shortcut:['快捷导航键',bundle=>SHORTCUTS[bundle.settings.shortcut].label],
  pins:['固定页面',bundle=>pinnedDestinations(bundle.pins).map(item=>item.name).join(' → ')||'无'],
}
const rows=computed(()=>candidate.value?Object.entries(labels).map(([key,[label,fmt]])=>({
  key,label,before:fmt(current.value),after:fmt(candidate.value),
})):[])
function download() {
  const blob=new Blob([JSON.stringify(current.value,null,2)+'\n'],{type:'application/json'})
  saveDownload(blob,'shuprophet-workspace-preferences.json')
  status.value='已生成偏好下载文件。'
}
async function openFile(event) {
  const id=++request
  const file=event.target.files?.[0]
  event.target.value=''
  candidate.value=null
  error.value=''
  status.value=''
  reading.value=false
  if (!file) return
  if (!file.name.toLowerCase().endsWith('.json') || file.size > BUNDLE_MAX_BYTES) {
    error.value='请选择不超过 16 KB 的偏好 JSON 文件。'
    return
  }
  reading.value=true
  try {
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if(id!==request) return
    const result=readPreferenceBundle(raw)
    if(result.error) error.value=result.error
    else candidate.value=result.bundle
  } catch {
    if(id===request) error.value='文件不是可读取的 UTF-8 JSON。未改动当前偏好。'
  } finally { if(id===request) reading.value=false }
}
function cancel() {
  ++request
  candidate.value=null
  status.value='已取消导入，当前偏好未改变。'
}
function apply() {
  if(!candidate.value||!changed.value.length) return
  const result=applyBundle(candidate.value)
  if(!result.applied) {
    error.value='偏好文件已失效。请重新选择文件。'
    candidate.value=null
    return
  }
  candidate.value=null
  status.value=result.persisted?'偏好已应用并保存到此浏览器。':'偏好已应用，部分设置未能保存在浏览器中。'
}
</script>
<style scoped>
.preferences-transfer { margin-top:16px; border-top:1px solid #dce8e0; padding-top:12px; }
.preferences-transfer summary { cursor:pointer; font-weight:650; }
.preferences-transfer summary + p { margin:8px 0; }
.transfer-controls { display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end; margin:10px 0; }
.transfer-controls .s-field { margin:0; min-width:0; }
.transfer-controls input { max-width:100%; }
.transfer-preview { margin-top:12px; padding:12px; border:1px solid #ccddd3; border-radius:8px; }
.transfer-preview h3 { margin:0 0 5px; }
.transfer-preview th, .transfer-preview td { white-space:normal; overflow-wrap:anywhere; }
.transfer-preview tbody th { font-weight:600; }
.transfer-preview th small { display:block; margin-top:3px; color:#77531b; }
.transfer-sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
</style>

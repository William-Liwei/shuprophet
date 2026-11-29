<template>
  <details class="s-source-proof csv-copy" @toggle="resetWhenClosed">
    <summary>按变量导出 CSV 副本</summary>
    <p id="csv-copy-note" class="s-chart-note">只在本机创建副本，不改变这份导入、原文件或实验。不会带出原时间戳、文件名或来源凭证。副本保留基础版读入的数值，删列、改名不等于匿名化，分享前请检查。</p>
    <fieldset aria-describedby="csv-copy-note">
      <legend>选择允许带出的数值变量</legend>
      <label v-for="(column,index) in dataset.columns" :key="index" class="copy-choice">
        <input v-model="picks" type="checkbox" :value="index" />
        <span>{{ index+1 }}. {{ column }}</span>
      </label>
    </fieldset>
    <label class="s-field">变量表头
      <select v-model="labels">
        <option value="aliases">使用通用表头（推荐）</option>
        <option value="names">保留可安全写入的原列名</option>
      </select>
    </label>
    <p v-if="labels==='aliases'" class="s-chart-note">按保留列的顺序从 signal_01 编号，不带出原列名。</p>
    <p v-else class="s-chart-note">表头可能含敏感信息。移除不可见控制字符，给疑似公式的表头加文本前缀，并消除重名。以实际预览为准。</p>
    <label class="copy-choice"><input v-model="rowIndex" type="checkbox" /> 加入从 0 开始的行编号（time）</label>
    <p class="s-chart-note">无论是否加入编号，行序均不变。编号只表示记录次序，不是时间、间隔或采样频率。</p>
    <div class="s-actions">
      <button type="button" class="s-button small" :disabled="!picks.length || busy" @click="prepare">{{ busy ? '正在本机生成预览…' : '生成副本预览' }}</button>
      <button v-if="picks.length || preview || busy" type="button" class="s-button small" @click="reset">清空选择</button>
    </div>
    <p v-if="status" class="s-chart-note" role="status">{{ status }}</p>
    <section v-if="preview" class="copy-preview" aria-label="即将下载的 CSV 副本">
      <h3>只下载下面这份副本</h3>
      <p>{{ preview.rows.toLocaleString('zh-CN') }} 行 · {{ preview.columns.length }} 列 · {{ preview.bytes.toLocaleString('zh-CN') }} 字节 · 省略 {{ dataset.columns.length - preview.indices.length }} 个数值变量</p>
      <div class="s-table-wrap"><table class="s-table">
        <caption>实际输出表头与前 {{ preview.preview.length }} 行</caption>
        <thead><tr><th v-for="head in preview.columns" :key="head" scope="col">{{ head }}</th></tr></thead>
        <tbody><tr v-for="(row,i) in preview.preview" :key="i"><td v-for="(value,j) in row" :key="j">{{ value }}</td></tr></tbody>
      </table></div>
      <button type="button" class="s-button primary" @click="download">下载已审阅的 CSV 副本</button>
    </section>
  </details>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { saveDownload } from '../../utils/studioDownload.mjs'
import { verifiedCsvCopy } from '../../utils/datasetCsvCopy.mjs'
const props = defineProps({ dataset:{type:Object, required:true}, loadPreview:{type:Function, required:true} })
const picks = ref([]), labels = ref('aliases'), rowIndex = ref(false)
const busy = ref(false), status = ref(''), preview = shallowRef(null)
let request = null
function discard(message = '') {
  request?.abort(); request = null
  preview.value = null; busy.value = false; status.value = message
}
function reset() { picks.value = []; labels.value = 'aliases'; rowIndex.value = false; discard() }
function resetWhenClosed(ev) { if (!ev.currentTarget.open) reset() }
watch([picks, labels, rowIndex], () => discard(preview.value || busy.value ? '选项已变更，请重新生成预览。' : ''), {flush:'sync'})
onBeforeUnmount(() => discard())
async function prepare() {
  const indices = [...picks.value].sort((a,b)=>a-b)
  if (!indices.length || busy.value) return
  const config = {dataset_id:props.dataset.id, source_csv_sha256:props.dataset.source_csv_sha256,
    indices, labels:labels.value, row_index:rowIndex.value}
  const rowCount = props.dataset.rows
  discard()
  const pending = new AbortController()
  request = pending; busy.value = true
  try {
    const result = await props.loadPreview(config, {signal:pending.signal})
    if (request !== pending) return
    preview.value = verifiedCsvCopy(result, config, rowCount)
    status.value = preview.value ? '本机预览已就绪，尚未下载。' : '副本预览不匹配，未提供下载。请重新选择。'
  } catch (error) {
    if (request === pending) status.value = error.response?.data?.error || '无法在本机生成副本。请检查工作区连接后重试。'
  } finally { if (request === pending) { request = null; busy.value = false } }
}
function download() {
  if (!preview.value) return
  saveDownload(new Blob([preview.value.csv], {type:'text/csv;charset=UTF-8'}), 'shuprophet-selected-columns.csv')
  status.value = '已请求浏览器下载副本。原始数据与实验未改变。'
}
</script>

<style scoped>
.csv-copy fieldset{border:1px solid var(--s-line,#d6e2e5);border-radius:10px;min-width:0;padding:9px 12px;margin:12px 0}
.csv-copy legend{font-weight:700;padding:0 5px}
.copy-choice{display:flex;align-items:flex-start;gap:9px;min-height:36px;padding:6px 0;overflow-wrap:anywhere}
.copy-choice input{width:18px;height:18px;flex:0 0 auto;margin:0;accent-color:#227f75}
.copy-preview{margin-top:14px;max-width:100%}
.copy-preview h3{margin-bottom:6px}
.copy-preview caption{text-align:left;font-weight:650;padding:8px}
.copy-preview button{margin-top:8px}
.csv-copy .s-actions{flex-wrap:wrap}
@media(max-width:620px){.copy-choice{min-height:44px}}
</style>

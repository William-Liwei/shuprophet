<template>
  <details class="s-panel contiguous-slice">
    <summary>从原文件另存连续记录切片</summary>
    <p class="s-muted">为保留真实时间和完整字段，请重新选择当初导入的原始 CSV。浏览器先对照字节指纹，只处理完全一样的文件，不上传，不改变原资产和实验。</p>
    <label class="s-field">重新选择原始 CSV 以核对切片<input type="file" accept=".csv,text/csv" :disabled="busy" @change="load" /></label>
    <template v-if="source">
      <p class="s-muted">字节指纹已核对。范围按数据记录编号（不计表头和空白行），下方显示对应的 CSV 物理行。</p>
      <div v-if="source.gaps.length" class="slice-gap" aria-label="用实测间隔选取范围">
        <label class="s-field">实测较长间隔定位
          <select v-model="gap"><option value="">可选：按原 CSV 行定位</option>
            <option v-for="(g,i) in source.gaps" :key="g.from" :value="String(i)">第 {{ g.from }} → {{ g.to }} 行 · {{ g.interval }}{{ g.unit==='seconds'?' 秒':' 时间列单位' }}</option>
          </select>
        </label>
        <div v-if="chosen" class="s-actions">
          <button type="button" class="s-button small" @click="split(false)">只取所选间隔前段</button>
          <button type="button" class="s-button small" @click="split(true)">只取所选间隔后段</button>
        </div>
        <p class="s-muted">只列引擎提供的有限核对位置。没有标记不证明没有间隔；不补点，也不会自动删行。</p>
      </div>
      <div class="slice-range">
        <label class="s-field">起始数据记录<input v-model.number="first" type="number" :disabled="busy" min="1" :max="source.rows.length" step="1" /></label>
        <label class="s-field">末尾数据记录<input v-model.number="last" type="number" :disabled="busy" min="1" :max="source.rows.length" step="1" /></label>
      </div>
      <div v-if="range" class="slice-summary" role="region" aria-label="连续切片范围与切分预览">
        <p><b>{{ range.count }}</b> 条 · 原 CSV 第 {{ range.firstLine }} 至 {{ range.lastLine }} 行 · 包含 {{ range.gaps }} 个已列出的较长间隔</p>
        <p>重新导入后的基础版 80/20 行切分：训练 <b>{{ range.train }}</b> 条，留出 <b>{{ range.holdout }}</b> 条。</p>
        <p v-if="range.trainEnd && range.holdoutStart">训练末行原第 {{ range.trainEnd }} 行，留出首行原第 {{ range.holdoutStart }} 行。</p>
        <p class="s-muted">这是切片内的新边界，不沿用原实验。后续有效窗口数依你选择的窗口长度和步长。</p>
        <p v-if="range.count<24" class="s-amber">基础版重新导入至少需 24 条记录，不能下载此范围。</p>
        <p v-else-if="range.holdout<8" class="s-amber">留出段不足基础版最短的 8 步窗口，可导入但不能在此范围创建结构实验。</p>
        <p v-if="source.timeColumn" class="s-muted">原资产手动使用第 {{ source.timeColumn }} 列作为时间。重新导入此副本时请明确选择同一列，不能依赖普通自动识别。</p>
        <button type="button" class="s-button small" :disabled="busy || range.count<24" @click="prepare">生成切片下载预览</button>
      </div>
      <p v-else class="s-amber">选择两个有效记录号，起始不能晚于末尾。</p>
    </template>
    <div v-if="ready" class="slice-summary" role="region" aria-label="切片文件下载预览">
      <p>{{ ready.receipt.output_bytes }} 字节 · 副本 SHA-256 前 12 位 <code>{{ ready.receipt.output_csv_sha256.slice(0,12) }}</code></p>
      <p class="s-muted">保留表头、字段文字及原顺序，不拼接或插值。采用 UTF-8、必要引号和 CRLF；空白行不写入，字节当然可能与原文件不同。</p>
      <div class="s-actions">
        <button type="button" class="s-button small primary" @click="download(false)">下载连续切片 CSV</button>
        <button type="button" class="s-button small" @click="download(true)">下载切片来源凭证 JSON</button>
      </div>
      <p class="s-muted">凭证只带来源／输出指纹、行号、切分与可选的时间列号，不含文件名、观测或凭据。两份文件都不会自动导入。</p>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { openSliceSource, reviewCsvSlice, makeCsvSlice } from '../../utils/contiguousCsvSlice.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({asset:{type:Object,required:true}})
const source=shallowRef(null),ready=shallowRef(null),busy=ref(false),first=ref(1),last=ref(''),gap=ref(''),notice=ref('')
const chosen=computed(()=>gap.value ? source.value?.gaps[Number(gap.value)] : null)
const range=computed(()=>reviewCsvSlice(source.value,first.value,last.value))
let seq=0
watch([first,last],()=>{ready.value=null})
async function load(event){
  const file=event.target.files?.[0];event.target.value=''
  const n=++seq
  source.value=null;ready.value=null;gap.value='';notice.value='';busy.value=false
  if(!file)return
  if(!/\.csv$/iu.test(file.name)||file.size>2*1024*1024){notice.value='请选择最大 2 MiB 的原始 CSV。';return}
  busy.value=true
  try{
    const checked=await openSliceSource(await file.arrayBuffer(),props.asset)
    if(n!==seq)return
    first.value=1;last.value=checked.rows.length;source.value=checked
  }catch(e){if(n===seq)notice.value=e.message||'无法核对这份文件。'}
  finally{if(n===seq)busy.value=false}
}
function split(after){if(!chosen.value||busy.value)return;first.value=after?chosen.value.after:1;last.value=after?source.value.rows.length:chosen.value.before}
async function prepare(){
  if(!range.value||range.value.count<24||busy.value)return
  const id=++seq,before=range.value
  ready.value=null;busy.value=true;notice.value=''
  try{
    const result=await makeCsvSlice(source.value,before)
    if(id!==seq||before!==range.value)return
    if(!result||result.error)notice.value=result?.error||'未生成切片。'
    else ready.value=result
  }catch{if(id===seq)notice.value='无法生成可核验的切片。'}
  finally{if(id===seq)busy.value=false}
}
function download(metadata){
  if(!ready.value||busy.value)return
  const {receipt,csv}=ready.value
  const payload=metadata?JSON.stringify(receipt,null,2):csv
  saveDownload(new Blob([payload],{type:metadata?'application/json;charset=utf-8':'text/csv;charset=utf-8'}),
    'shuprophet-contiguous-'+receipt.first_record+'-'+receipt.last_record+(metadata?'-source.json':'.csv'))
  notice.value='已请求下载；原始文件、数据资产和实验未更改。'
}
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.contiguous-slice{overflow-wrap:anywhere}
.contiguous-slice summary{font-weight:680;cursor:pointer;color:#214b37}
.contiguous-slice input,.contiguous-slice select{max-width:100%;width:100%;min-width:0}
.slice-range{display:flex;gap:.9rem;flex-wrap:wrap}
.slice-range label{min-width:130px;flex:1 1 130px}
.slice-summary,.slice-gap{border:1px solid #d7e7dc;padding:10px;border-radius:9px;margin-block:.55rem}
.slice-summary p,.slice-gap p{margin:.55rem 0}
</style>

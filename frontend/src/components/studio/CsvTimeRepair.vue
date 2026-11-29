<template>
  <details ref="panel" class="s-panel csv-repair">
    <summary>在浏览器制作时间排序副本</summary>
    <p class="s-muted">仅处理有一个可精确比较的时间列的 UTF-8 CSV。不上传、不更改原文件、不推测时间或补数；下载副本后仍需单独导入。表格软件打开陌生 CSV 前请先审阅表头。</p>
    <label class="s-field">选择要修复的 CSV 副本来源<input type="file" accept=".csv,text/csv" :disabled="loading" @change="choose" /></label>
    <p v-if="loading" role="status">正在此浏览器检查行序…</p>
    <template v-if="analysis">
      <p><strong>{{ fileName }}</strong> · {{ analysis.rows }} 条数据 · {{ analysis.clock==='numeric'?'数值时间':'ISO 时间' }} · {{ analysis.column }}</p>
      <p><b>{{ analysis.inversions }}</b> 处相邻时间逆序 · 去重前 <b>{{ analysis.moved }}</b> 条位置变化 · <b>{{ analysis.duplicateCount }}</b> 条完全相同的重复记录 · <b>{{ analysis.conflictCount }}</b> 条同时间冲突</p>
      <div v-if="analysis.moves.length || analysis.duplicates.length || analysis.conflicts.length" class="s-table-wrap">
        <table class="s-table repair-table">
          <caption>位置预览（最多各 12 条；原 CSV 为物理行，排序位置不含表头、在去重前）</caption>
          <thead><tr><th scope="col">项目</th><th scope="col">原 CSV 行</th><th scope="col">排序位置或关联行</th></tr></thead>
          <tbody>
            <tr v-for="row in analysis.moves" :key="'move'+row.line"><td>移动</td><td>{{ row.line }}</td><td>排序后第 {{ row.to }} 条</td></tr>
            <tr v-for="row in analysis.duplicates" :key="'dup'+row.other"><td>完全重复</td><td>{{ row.other }}</td><td>同第 {{ row.kept }} 行</td></tr>
            <tr v-for="row in analysis.conflicts" :key="'conf'+row.other"><td>同时间冲突</td><td>{{ row.other }}</td><td>与第 {{ row.kept }} 行不同</td></tr>
          </tbody>
        </table>
      </div>
      <p v-if="analysis.conflictCount" class="s-amber" role="status">同一时刻有不同字段。请回源核查；这里不会替你挑一条或取平均。</p>
      <p v-else-if="analysis.outRows < 24" class="s-amber" role="status">去重后不足 24 条，无法制作可重新导入的副本。</p>
      <p v-else-if="!analysis.moved && !analysis.duplicateCount" class="s-muted">这些记录已经严格升序，不需要修复。</p>
      <template v-else>
        <label v-if="analysis.duplicateCount" class="repair-opt"><input type="checkbox" v-model="prune" /> 确认只去掉所有字段完全相同的重复记录</label>
        <p v-if="outputBytes > limit" class="s-amber" role="status">重建后超过此工具的文件上限，请缩小时间范围。</p>
        <p v-else class="s-muted">副本：{{ analysis.outRows }} 条 · {{ outputBytes }} 字节。保持全部字段内容，不改变数值精度；重新按 UTF-8、逗号和 CRLF 写出，保留必要引号，省略空白行。</p>
        <button type="button" class="s-button small primary" :disabled="Boolean(analysis.duplicateCount && !prune) || outputBytes>limit" @click="download">下载排序后的新 CSV</button>
      </template>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { prepareTimeRepair, repairedCsvName } from '../../utils/csvTimeRepair.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({rejected:{type:File,default:null},maxBytes:{type:Number,default:2*1024*1024}})
const panel=ref(null),analysis=shallowRef(null),fileName=ref(''),loading=ref(false),message=ref(''),prune=ref(false)
const limit=computed(()=>Math.min(2*1024*1024,props.maxBytes))
const outputBytes=computed(()=>analysis.value?.output ? new Blob([analysis.value.output]).size : 0)
let seq=0
async function inspect(file){
  const n=++seq
  analysis.value=null;fileName.value='';message.value='';prune.value=false;loading.value=false
  if(!file)return
  if(!file.size||file.size>limit.value||!/\.csv$/i.test(file.name)){message.value='请选择在大小上限以内的 UTF-8 CSV。';return}
  loading.value=true
  try{
    const bytes=await file.arrayBuffer()
    if(n!==seq)return
    let text
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{message.value='文件不是有效 UTF-8，不能在这里损失字符地修复。';return}
    const result=prepareTimeRepair(text)
    if(result.error){message.value=result.error;return}
    analysis.value=result;fileName.value=file.name
  }catch{if(n===seq)message.value='未能读取文件，没有上传或修改任何内容。'}
  finally{if(n===seq)loading.value=false}
}
function choose(event){
  const file=event.target.files?.[0];event.target.value=''
  if(file)void inspect(file)
}
watch(()=>props.rejected,file=>{if(file){if(panel.value)panel.value.open=true;void inspect(file)}},{immediate:true,flush:'post'})
function download(){
  const a=analysis.value
  if(!a?.output||(!a.moved&&!a.duplicateCount)||a.conflictCount||(a.duplicateCount&&!prune.value)||outputBytes.value>limit.value)return
  saveDownload(new Blob([a.output],{type:'text/csv;charset=utf-8'}),repairedCsvName(fileName.value))
  message.value='已请求下载新副本。原文件与数据资产没有更改；可在确认后单独选择副本导入。'
}
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.csv-repair{overflow-wrap:anywhere}
.csv-repair>summary{cursor:pointer;font-weight:680;color:#214b37}
.repair-table{min-width:0;width:100%}
.repair-table caption{text-align:start;margin-bottom:.65rem;color:#496353}
.repair-opt{display:flex;align-items:center;gap:8px;margin:.7rem 0}
.repair-opt input{width:1.25rem;height:1.25rem;flex-shrink:0}
</style>

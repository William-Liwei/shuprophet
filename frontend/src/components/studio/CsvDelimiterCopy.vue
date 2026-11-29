<template>
  <details ref="panel" class="s-panel delimiter-copy">
    <summary>将 TSV 或分号表格另存为 CSV</summary>
    <p class="s-muted">文件只在当前浏览器读取，不上传。检查整个文件的列数与引号后仍由你选择分隔符。副本不改观测字段、小数点、时间、行序或源文件；下载后可再走普通 CSV 导入。</p>
    <label class="s-field">选择要转换的表格文件<input type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" :disabled="busy" @change="pick" /></label>
    <p v-if="busy" role="status">正在检查表格分隔与结构…</p>
    <template v-if="review">
      <p><strong>{{ filename }}</strong></p>
      <p v-if="review.choices.length>1" class="s-amber" role="status">多种分隔方式都符合列数。请先核对来源格式与下表；不会自动选择。</p>
      <p v-else-if="review.choices.length===1" class="s-muted">仅一种分隔方式通过全表结构检查；仍需要你明确选择。</p>
      <p v-else class="s-amber" role="status">没有一致的分隔方式；不会补列或忽略错误行。</p>
      <ul class="candidate-summary" aria-label="分隔方式检查">
        <li v-for="choice in review.results" :key="choice.id"><strong>{{ choice.name }}</strong> · {{ choice.error || choice.rows+' 条 × '+choice.cols+' 列' }}</li>
      </ul>
      <label v-if="review.choices.length" class="s-field">明确选择原分隔符
        <select v-model="choice"><option value="">请选择原文件中的分隔方式</option>
          <option v-for="candidate in review.choices" :key="candidate.id" :value="candidate.id">{{ candidate.name }}</option>
        </select>
      </label>
      <p v-if="choice==='comma'" class="s-muted" role="status">已选择逗号。文件本来就是此分隔方式，可直接用普通导入核对。</p>
      <template v-if="copy">
        <div class="s-table-wrap">
          <table class="s-table">
            <caption>转换预览 · 表头和前 3 条记录，不改字段文字</caption>
            <thead><tr><th scope="col">原文件物理行</th><th v-for="(name,i) in copy.preview[0].cells" :key="i" scope="col"><code>{{ name }}</code></th></tr></thead>
            <tbody><tr v-for="row in copy.preview.slice(1)" :key="row.line"><th scope="row">{{ row.line }}</th>
              <td v-for="(value,i) in row.cells" :key="i"><code>{{ value }}</code></td>
            </tr></tbody>
          </table>
        </div>
        <p class="s-muted">{{ copy.rows }} 条 × {{ copy.cols }} 列 · {{ size }} 字节；输出 UTF-8、逗号、CRLF，保留有换行或逗号的字段、跳过空白行。</p>
        <p class="s-muted">这是结构转换，不证明数值或时间有效。小数逗号不会偷偷换成小数点；在电子表格打开陌生值前请注意公式。</p>
        <p v-if="size>limit" class="s-amber" role="status">加上必要引号后超出文件上限，未允许下载。</p>
        <button type="button" class="s-button small primary" :disabled="size>limit" @click="download">下载转换后的 CSV 副本</button>
      </template>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { copiedCsvName, diagnoseDelimiterCopy, makeDelimitedCopy } from '../../utils/delimiterCopy.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({routed:{type:File,default:null},maxBytes:{type:Number,default:2*1024*1024}})
const panel=ref(),busy=ref(false),message=ref(''),filename=ref(''),review=shallowRef(null),choice=ref('')
const copy=computed(()=>makeDelimitedCopy(review.value,choice.value))
const limit=computed(()=>Math.min(2*1024*1024,props.maxBytes))
const size=computed(()=>copy.value ? new Blob([copy.value.text]).size : 0)
let seq=0
async function inspect(file){
  const n=++seq
  choice.value='';message.value='';review.value=null;filename.value='';busy.value=false
  if(!file)return
  if(!/\.(csv|tsv|txt)$/iu.test(file.name)||file.size<1||file.size>limit.value){
    message.value='请选择文件上限内的 UTF-8 CSV、TSV 或 TXT 表格。';return
  }
  busy.value=true
  try{
    const bytes=await file.arrayBuffer()
    if(n!==seq)return
    let raw
    try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{message.value='这不是有效的 UTF-8；不会替换丢失的字符。';return}
    const result=diagnoseDelimiterCopy(raw)
    if(result.error){message.value=result.error;return}
    filename.value=file.name;review.value=result
  }catch{if(n===seq)message.value='无法读取表格；没有上传或修改内容。'}
  finally{if(n===seq)busy.value=false}
}
function pick(event){
  const file=event.target.files?.[0];event.target.value=''
  if(file)void inspect(file)
}
watch(()=>props.routed,file=>{if(file){if(panel.value)panel.value.open=true;void inspect(file)}},{immediate:true,flush:'post'})
function download(){
  if(!copy.value||size.value>limit.value)return
  saveDownload(new Blob([copy.value.text],{type:'text/csv;charset=utf-8'}),copiedCsvName(filename.value))
  message.value='已请求下载独立副本。原文件和工作区没有变化；导入须另行确认。'
}
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.delimiter-copy{overflow-wrap:anywhere}
.delimiter-copy summary{font-weight:680;cursor:pointer;color:#214b37}
.delimiter-copy table{width:100%;min-width:0}
.delimiter-copy th,.delimiter-copy td{min-width:115px}
.delimiter-copy code{white-space:pre-wrap}
.delimiter-copy caption{text-align:start;margin-bottom:.5rem}
.candidate-summary{padding-inline-start:1.3rem;line-height:1.55}
</style>

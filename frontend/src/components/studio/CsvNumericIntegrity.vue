<template>
  <details ref="panel" class="s-panel numeric-integrity">
    <summary>逐列核对原始数值字段</summary>
    <p class="s-muted">本机浏览器扫描全表。它不会替换空值、猜小数格式或单位，更不会上传或认证可导入。数值往返提示用于提醒检查精度，基础版仍可能接受这些字段。</p>
    <label class="s-field">选择要核对数值的 CSV <input type="file" accept=".csv,text/csv" :disabled="busy" @change="pick" /></label>
    <p v-if="busy" role="status">正在浏览器读取并核对原始字节…</p>
    <template v-if="source">
      <p><strong>{{ filename }}</strong> · 原表 {{ source.rows.length }} 条记录</p>
      <label class="s-field">此报告的非数值时间列
        <select v-model="excluded">
          <option value="none">不排除任何列</option>
          <option v-for="(cell,i) in source.header" :key="i" :value="String(i+1)">原第 {{ i+1 }} 列 · {{ cell }}</option>
        </select>
      </label>
      <p v-if="source.ambiguous" class="s-amber">有多个常用时间表头，未自动排除。你可明确指定此次核对要跳过的列，不会更改导入设置。</p>
      <p v-else-if="source.auto" class="s-muted">默认跳过唯一常用时间表头（原第 {{ source.auto }} 列），仅影响本次核对。</p>
      <template v-if="report">
        <p>检查 {{ report.checked_fields }} 个字段；列宽错误的 {{ report.counts.width }} 条记录单独列出，不把其内容配到错误的列。</p>
        <div class="s-table-wrap"><table class="s-table">
          <caption>按原始列统计提示（原始值不显示）</caption>
          <thead><tr><th scope="col">原始列</th><th scope="col">检查字段</th><th scope="col">格式或范围提示</th><th scope="col">精度或待核对</th><th scope="col">显式负零</th></tr></thead>
          <tbody><tr v-for="row in report.columns" :key="row.column">
            <th scope="row">第 {{ row.column }} 列 · {{ source.header[row.column-1] }}</th><td>{{ row.checked }}</td>
            <td>{{ count(row.counts,'stop') }}</td><td>{{ count(row.counts,'review') }}</td><td>{{ row.counts['negative-zero'] }}</td>
          </tr></tbody>
        </table></div>
        <label v-if="available.length" class="s-field">定位提示类别
          <select v-model="category"><option v-for="id in available" :key="id" :value="id">{{ categories[id].label }} · {{ report.counts[id] }}</option></select>
        </label>
        <div v-if="category && report.counts[category]" class="examples" role="region" aria-label="原始 CSV 数值位置示例">
          <p>{{ categories[category].label }}：总计 {{ report.counts[category] }}，显示最先 {{ report.examples[category].length }} 个物理位置。</p>
          <ul><li v-for="row in report.examples[category]" :key="row.csv_line+':'+row.column">原第 {{ row.csv_line }} 行<template v-if="row.column">、第 {{ row.column }} 列</template></li></ul>
        </div>
        <p v-else class="s-muted">当前规则没有发现提示；还须由正式导入校验。</p>
        <p class="s-muted">空白、范围和已识别格式不是默认修复建议；未知格式请回源核对。负零单独展示，不当作无效。精度提示使用十进制文本转浮点数再转回的比较，不是单位判断。</p>
        <button type="button" class="s-button small" @click="download">下载数值核对凭证 JSON</button>
        <p class="s-muted">凭证只有原字节指纹、列号、计数及限量行号，不含文件名、表头、观测或凭据。</p>
      </template>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { categories, loadNumericIntegrity, numericIntegrityReport } from '../../utils/csvNumericIntegrity.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({routed:{type:File,default:null}})
const panel=ref(),source=shallowRef(null),filename=ref(''),busy=ref(false),message=ref(''),excluded=ref('none'),category=ref('')
const report=computed(()=>numericIntegrityReport(source.value,excluded.value==='none'?null:Number(excluded.value)))
const available=computed(()=>Object.keys(categories).filter(id=>report.value?.counts[id]))
const count=(counts,severity)=>Object.entries(counts).reduce((n,[id,value])=>n+(categories[id].severity===severity?value:0),0)
watch(available,list=>{if(!list.includes(category.value))category.value=list[0]||''})
let seq=0
async function inspect(file){
  const n=++seq
  source.value=null;message.value='';busy.value=false;category.value='';filename.value=''
  if(!file)return
  if(!/\.csv$/iu.test(file.name)||!file.size||file.size>2*1024*1024){message.value='请选择 2 MiB 以内的原始 UTF-8 CSV。';return}
  busy.value=true
  try{
    const loaded=await loadNumericIntegrity(await file.arrayBuffer())
    if(n!==seq)return
    excluded.value=loaded.auto===null?'none':String(loaded.auto)
    filename.value=file.name;source.value=loaded
  }catch(error){if(n===seq)message.value=error.message||'无法在浏览器核对这份文件。'}
  finally{if(n===seq)busy.value=false}
}
function pick(event){const file=event.target.files?.[0];event.target.value='';if(file)void inspect(file)}
watch(()=>props.routed,file=>{if(file){if(panel.value)panel.value.open=true;void inspect(file)}},{immediate:true,flush:'post'})
function download(){
  if(!report.value)return
  saveDownload(new Blob([JSON.stringify(report.value,null,2)],{type:'application/json;charset=utf-8'}),'shuprophet-numeric-integrity.json')
}
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.numeric-integrity{overflow-wrap:anywhere}
.numeric-integrity summary{font-weight:680;cursor:pointer;color:#214b37}
.numeric-integrity input,.numeric-integrity select{width:100%;max-width:100%;min-width:0}
.numeric-integrity table{min-width:430px}
.numeric-integrity caption{text-align:start;margin-bottom:.6rem}
.examples{border:1px solid #d6e5da;border-radius:9px;padding:10px;margin:.6rem 0}
.examples ul{display:flex;gap:.45rem 1.25rem;flex-wrap:wrap;padding-inline-start:1.25rem}
</style>

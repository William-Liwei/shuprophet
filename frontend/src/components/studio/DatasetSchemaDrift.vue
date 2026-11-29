<template>
  <details class="s-panel schema-drift">
    <summary>导入前对照已核验的原始列结构</summary>
    <p class="s-muted">选择一份本机已导入的 CSV 作为参考，再读取候选。只按原表头文字精确对齐，不重命名、不重排、不写入工作区；这里不会切换当前数据。</p>
    <label class="s-field">用于结构核对的参考资产
      <select v-model="referenceId" :disabled="busy"><option value="">请选择已导入的参考</option>
        <option v-for="d in available" :key="d.id" :value="d.id">{{ d.name }} · {{ d.id }}</option>
      </select>
    </label>
    <label v-if="reference" class="s-field">选择待比较的候选 CSV <input type="file" accept=".csv,text/csv" :disabled="busy" @change="read" /></label>
    <template v-if="candidate && reference">
      <p>参考指纹 <code>{{ reference.source_csv_sha256.slice(0,12) }}</code> · 候选原字节指纹 <code>{{ candidate.sha.slice(0,12) }}</code></p>
      <label class="s-field">此次核对的候选时间角色
        <select v-model="timeColumn" :disabled="busy"><option value="">使用基础版自动识别</option>
          <option v-for="(n,i) in candidate.header" :value="String(i+1)" :key="i">手动核对原第 {{ i+1 }} 列 · {{ n }}</option>
        </select>
      </label>
      <p v-if="!report" class="s-amber">候选没有唯一可核对的时间角色，或没有可用数值列。请检查表头或明确选择时间列。</p>
      <div v-else class="drift-result" role="region" aria-label="候选列结构差异">
        <p><b>缺少 {{ report.onlyA.length }} 列 · 新增 {{ report.onlyB.length }} 列 · 相对重排 {{ orderChanges }} 列 · 角色改变 {{ roleChanges }} 列</b></p>
        <div class="s-table-wrap"><table class="s-table">
          <caption>实际位置与角色（按表头原文，区分大小写）</caption>
          <thead><tr><th scope="col">原始表头</th><th scope="col">参考列</th><th scope="col">候选列</th><th scope="col">区别</th></tr></thead>
          <tbody>
            <tr v-for="row in report.same" :key="'same'+row.a.index"><th scope="row">{{ row.a.name }}</th>
              <td>{{ describe(row.a) }}</td><td>{{ describe(row.b) }}</td><td>{{ [row.reordered?'相对重新排序':'',row.role_changed?'时间／数值角色改变':''].filter(Boolean).join(' · ') || '原角色及相对顺序保留' }}</td></tr>
            <tr v-for="col in report.onlyA" :key="'missing'+col.index"><th scope="row">{{ col.name }}</th><td>{{ describe(col) }}</td><td>—</td><td>缺少</td></tr>
            <tr v-for="col in report.onlyB" :key="'added'+col.index"><th scope="row">{{ col.name }}</th><td>—</td><td>{{ describe(col) }}</td><td>新增</td></tr>
          </tbody>
        </table></div>
        <p v-if="report.close.length" class="s-amber">以下可能只是大小写或空格不同，仍按两个不同列处理：{{ report.close.map(x=>x.a.name+' → '+x.b.name).join('；') }}。</p>
        <p class="s-muted">候选表头对照始终只在浏览器内；可选的实际解析核对会把候选发给同一台电脑的基础版预览，不保留文件。表头吻合不证明数值或时间有效。</p>
        <p role="status">{{ validationText }}<template v-if="timeOrder"> {{ orderLabels[timeOrder] }}。</template></p>
        <div class="s-actions">
          <button type="button" class="s-button small" :disabled="busy" @click="verify">调用本机基础版只核对，不导入</button>
          <button type="button" class="s-button small" :disabled="busy" @click="download">下载列结构对照凭证 JSON</button>
        </div>
        <p class="s-muted">凭证只含双方原字节指纹、列号、角色、差异和解析状态，不含表头、文件名、观测或诊断原文。</p>
      </div>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { analyzeSchema, canReviewSchema, loadCandidateSchema, mapCandidateRoles, originalColumns, schemaReceipt } from '../../utils/csvSchemaDrift.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({assets:{type:Array,required:true},inspect:{type:Function,required:true}})
const available=computed(()=>props.assets.filter(canReviewSchema))
const referenceId=ref(''),candidate=shallowRef(null),file=shallowRef(null),timeColumn=ref(''),message=ref(''),busy=ref(false),status=ref('not-run'),failure=ref(''),timeOrder=ref(null)
const reference=computed(()=>available.value.find(d=>d.id===referenceId.value))
const manual=computed(()=>timeColumn.value ? Number(timeColumn.value):null)
const expected=computed(()=>candidate.value ? mapCandidateRoles(candidate.value.header,manual.value):null)
const report=computed(()=>analyzeSchema(originalColumns(reference.value?.original_columns),expected.value))
const orderChanges=computed(()=>report.value?.same.filter(x=>x.reordered).length||0)
const roleChanges=computed(()=>report.value?.same.filter(x=>x.role_changed).length||0)
const describe=col=>'第 '+col.index+' 列 · '+(col.role==='time'?'时间':'数值')
const orderLabels={ascending:'已核验时间升序',unverified:'识别到时间角色，但未验证时间先后',absent:'没有时间列，后续仅按行序'}
const validationText=computed(()=>status.value==='passed'?'本机正式解析核对通过，未导入。':
  status.value==='rejected'?'本机正式解析未通过，但仍可查看表头差异。'+failure.value:
  status.value==='unverified'?'无法确认正式解析结果。没有导入；可重试。':busy.value?'正在核对…':'尚未调用本机正式解析。')
let seq=0,controller=null
function reset(){seq++;controller?.abort();status.value='not-run';failure.value='';timeOrder.value=null;message.value='';candidate.value=null;file.value=null;timeColumn.value='';busy.value=false}
watch(()=>reference.value?.id,reset,{flush:'sync'})
watch(timeColumn,()=>{status.value='not-run';failure.value='';timeOrder.value=null})
onBeforeUnmount(()=>{seq++;controller?.abort()})
async function read(event){
  const candidateFile=event.target.files?.[0];event.target.value=''
  reset();const n=seq
  if(!candidateFile)return
  if(!/\.csv$/iu.test(candidateFile.name)||candidateFile.size>2*1024*1024){message.value='请选择最大 2 MiB 的 UTF-8 CSV。';return}
  busy.value=true
  try{
    const parsed=await loadCandidateSchema(await candidateFile.arrayBuffer())
    if(n===seq){candidate.value=parsed;file.value=candidateFile}
  }catch(error){if(n===seq)message.value=error.message||'无法读取候选表头。'}
  finally{if(n===seq)busy.value=false}
}
async function verify(){
  if(!report.value||!file.value||busy.value)return
  const n=++seq;controller=new AbortController();busy.value=true;status.value='not-run';failure.value='';timeOrder.value=null
  try{
    const answer=await props.inspect(file.value,{timeColumn:manual.value,columnReview:true,signal:controller.signal})
    if(n!==seq)return
    const result=answer?.candidate, reported=originalColumns(result?.original_columns)
    const role=manual.value===null ? !result?.source_schema : result?.source_schema?.time_column===manual.value &&
      result.source_schema.header===candidate.value.header[manual.value-1]
    status.value=reported&&role&&Object.hasOwn(orderLabels,result?.time_order)&&result?.source_csv_sha256===candidate.value.sha&&JSON.stringify(reported)===JSON.stringify(expected.value)
      ?'passed':'unverified'
    if(status.value==='passed') timeOrder.value=result.time_order
  }catch(error){
    if(n===seq){
      status.value=error.response?.status===400?'rejected':'unverified'
      failure.value=status.value==='rejected'&&typeof error.response?.data?.error==='string' ? error.response.data.error.slice(0,200):''
    }
  }finally{if(n===seq){busy.value=false;controller=null}}
}
function download(){
  if(!report.value||!reference.value||!candidate.value||busy.value)return
  const payload=schemaReceipt({reference:reference.value,candidateSha:candidate.value.sha,manualColumn:manual.value,report:report.value,validation:status.value,timeOrder:timeOrder.value})
  saveDownload(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),'shuprophet-column-review.json')
}
</script>
<style scoped>
.schema-drift{overflow-wrap:anywhere}
.schema-drift summary{cursor:pointer;font-weight:680;color:#214b37}
.schema-drift select,.schema-drift input{max-width:100%;width:100%;min-width:0}
.drift-result .s-table{min-width:410px;width:100%}
.drift-result caption{text-align:start;margin:.55rem 0}
</style>

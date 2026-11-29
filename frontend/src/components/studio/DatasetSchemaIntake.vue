<template>
  <details class="s-panel schema-intake">
    <summary>手动指定原始时间列</summary>
    <p class="s-muted">用于监测时间列不是常见名称，或有多个时间候选的 CSV。不改文件名、字段内容或行序；其余列仍须是有限数值。常见文件可继续用普通导入。</p>
    <label class="s-field">选择要指定时间列的 CSV<input type="file" accept=".csv,text/csv" :disabled="busy" @change="selectFile" /></label>
    <template v-if="file && headers.length">
      <label class="s-field">原表头哪一列是时间
        <select v-model="column" :disabled="busy"><option :value="0">请选择原始列</option><option v-for="(name,i) in headers" :key="i" :value="i+1">第 {{ i+1 }} 列 · {{ name }}</option></select>
      </label>
      <p v-if="column" class="s-muted">时间仅用于核对升序和采样间隔；不会作为可生成的数值变量。其他原始列：{{ remaining.join(' · ') }}</p>
      <button v-if="column && !review" type="button" class="s-button small" :disabled="busy" @click="preview">核对时间与数据角色</button>
    </template>
    <div v-if="review" class="schema-summary" role="region" aria-label="确切时间来源核对">
      <p><strong>{{ review.candidate.name }}</strong> · {{ review.candidate.rows }} 条 · 已验证严格时间升序</p>
      <p>时间：原第 <b>{{ review.candidate.source_schema.time_column }}</b> 列 · <code>{{ review.candidate.source_schema.header }}</code></p>
      <p>生成变量：{{ review.candidate.columns.join(' · ') }}</p>
      <p>原文件字节指纹 <code>{{ review.candidate.source_csv_sha256.slice(0,12) }}</code> · 数值矩阵指纹 <code>{{ review.candidate.source_sha256.slice(0,12) }}</code></p>
      <p v-if="matched?.schema_conflict" class="s-amber">同一原文件已按另一时间解释保留。不会覆盖，也不会复用成这次解释。</p>
      <p v-else-if="matched" class="s-muted">原始字节及时间解释完全一致；此工作区已有精确记录，无需重复导入。</p>
      <p v-else-if="full" class="s-amber">此工作区上传名额已满，未保留。</p>
      <p v-else class="s-muted">原文件和顺序没有变化。保留后，新报告和归档将记录此原始列，离线复跑仍使用同一原文件。</p>
      <div class="s-actions">
        <button type="button" class="s-button small" :disabled="busy" @click="cancel">取消保留，改选角色</button>
        <button v-if="!matched && !full" type="button" class="s-button small primary" :disabled="busy" @click="retain">保留已核验的原始文件</button>
      </div>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { readDelimitedRecords } from '../../utils/limitedDelimited.mjs'
import { intakeReview } from '../../utils/datasetIntakeReview.mjs'
const props=defineProps({maxBytes:Number,inspect:{type:Function,required:true},save:{type:Function,required:true}})
const headers=shallowRef([]),file=shallowRef(null),column=ref(0),busy=ref(false),notice=ref(''),review=shallowRef(null)
const remaining=computed(()=>headers.value.filter((_,i)=>i!==column.value-1))
const matched=computed(()=>review.value?.matches.find(row=>row.match==='bytes'))
const full=computed(()=>Boolean(review.value && review.value.quota.used>=review.value.quota.limit))
let seq=0,controller=null,alive=true
watch(column,()=>{review.value=null;notice.value=''})
async function selectFile(event){
  const selected=event.target.files?.[0];event.target.value=''
  const n=++seq
  file.value=null;headers.value=[];column.value=0;review.value=null;notice.value='';busy.value=false
  if(!selected)return
  if(!/\.csv$/iu.test(selected.name)||selected.size<1||selected.size>Math.min(2*1024*1024,props.maxBytes)){
    notice.value='请选择大小上限内的普通 UTF-8 CSV。';return
  }
  busy.value=true
  try{
    const bytes=await selected.arrayBuffer()
    if(n!==seq)return
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
    if(text.includes('\0'))throw Error('文件包含二进制内容。')
    const row=readDelimitedRecords(text)[0]
    if(!row || row.cells.length<2 || row.cells.some(name=>!name.trim()||[...name].length>80))throw Error('表头需要有效的时间列与至少一个数值列。')
    headers.value=row.cells;file.value=selected
  }catch(err){if(n===seq)notice.value=err.message||'未能读取 UTF-8 CSV。'}
  finally{if(n===seq)busy.value=false}
}
function cancel(){review.value=null;notice.value='没有写入工作区；你可以改选时间列。'}
async function preview(){
  if(!file.value||!column.value||busy.value)return
  const n=++seq,selected=column.value,header=headers.value[selected-1]
  busy.value=true;notice.value='';controller=new AbortController()
  try{
    const result=intakeReview(await props.inspect(file.value,{timeColumn:selected,signal:controller.signal}))
    if(seq!==n||!alive)return
    const schema=result?.candidate?.source_schema
    if(schema?.version!==1||schema.time_column!==selected||schema.header!==header||result.candidate.time_order!=='ascending'){
      notice.value='引擎没有确认这一原始列。没有写入工作区。';return
    }
    review.value=result
  }catch(error){if(n===seq&&alive)notice.value=error.response?.data?.error||'无法核对时间列。未保留文件。'}
  finally{if(n===seq){busy.value=false;controller=null}}
}
async function retain(){
  if(!review.value||!file.value||busy.value||matched.value||full.value)return
  const n=++seq,selected=column.value
  busy.value=true;notice.value=''
  try{
    const result=await props.save(file.value,{selectDuplicate:false,timeColumn:selected})
    if(n!==seq||!alive)return
    if(result?.duplicate){notice.value='此文件在另一个操作中已保留；没有新增文件。';return}
    if(result?.source_schema?.time_column!==selected){notice.value='未取得原始时间列的保存回执，请在数据资产中核对。';return}
    review.value=null;file.value=null;headers.value=[];column.value=0
    queueMicrotask(()=>{notice.value='已保留原始 CSV 及已核对的时间列，未修改原文件。'})
  }catch(error){if(n===seq&&alive)notice.value=error.response?.data?.error||'无法保留所选文件。'}
  finally{if(n===seq)busy.value=false}
}
onBeforeUnmount(()=>{alive=false;seq++;controller?.abort()})
</script>
<style scoped>
.schema-intake{overflow-wrap:anywhere}
.schema-intake summary{cursor:pointer;font-weight:680;color:#214b37}
.schema-intake .s-field{max-width:650px}
.schema-intake input,.schema-intake select{max-width:100%;width:100%;min-width:0}
.schema-summary{border:1px solid #d8e6dc;border-radius:10px;padding:10px;margin-top:10px}
.schema-summary p{margin:.55rem 0}
</style>

<template>
  <details class="index-review">
    <summary>分享筛选口径或汇总</summary>
    <p class="s-muted">链接只带实验类型、状态、排序和每页数量，不带搜索词、数据集、来源实验、私人标签、详情编号或令牌。收件人只能看到自己有权限的列表。</p>
    <label class="s-field">可分享的列表链接<input ref="linkField" :value="safeLink" readonly @focus="$event.target.select()"></label>
    <div class="s-actions">
      <button type="button" class="s-button small" @click="copyLink">复制安全筛选链接</button>
      <button type="button" class="s-button small" :disabled="!connected" @click="review">预览匿名计数</button>
    </div>
    <p v-if="notice" class="s-muted" role="status">{{ notice }}</p>
    <div v-if="candidate" class="index-candidate">
      <p role="status">当前筛选的全部 {{ candidate.records }} 条（跨页）。仅统计已加载的列表，不代表完整归档或后台全量记录。</p>
      <table aria-label="即将导出的匿名计数">
        <thead><tr><th scope="col">类型</th><th scope="col">总数</th><th scope="col">排队</th><th scope="col">运行中</th><th scope="col">已完成</th><th scope="col">未完成</th><th scope="col">其他</th></tr></thead>
        <tbody><tr v-for="group in candidate.groups" :key="group.kind"><th scope="row">{{ kind[group.kind] }}</th><td>{{ group.count }}</td>
          <td v-for="(count,key) in group.by_status" :key="key">{{ count }}</td></tr></tbody>
      </table>
      <p class="s-muted">文件没有实验编号、名称、时间、筛选词或任何数据值，只含以上计数。少量记录也可能反映使用情况，分享前请审阅。</p>
      <button type="button" class="s-button small" @click="download">下载已审阅计数 JSON</button>
    </div>
  </details>
</template>
<script setup>
import {ref,watch} from 'vue'
import {anonymousIndexCounts} from '../../utils/experimentIndexReview.mjs'
const props=defineProps({safeLink:{type:String,required:true},rows:{type:Array,required:true},connected:{type:Boolean,default:false}})
const linkField=ref(null),notice=ref(''),candidate=ref(null)
const kind={discover:'结构',generate:'生成',other:'其他'}
let sequence=0
watch(()=>props.safeLink,()=>{notice.value='';sequence++})
watch([()=>props.rows,()=>props.connected],()=>{
 if(candidate.value&&(!props.connected||JSON.stringify(candidate.value)!==JSON.stringify(anonymousIndexCounts(props.rows))))candidate.value=null
},{flush:'sync'})
async function copyLink(){
 const n=++sequence
 try{await navigator.clipboard.writeText(props.safeLink);if(sequence===n)notice.value='已复制仅包含允许筛选项的链接。'}
 catch{if(sequence===n){linkField.value?.focus();linkField.value?.select();notice.value='未能自动复制，已选中链接，可手动复制。'}}
}
function review(){if(props.connected)candidate.value=anonymousIndexCounts(props.rows)}
function download(){
 if(!candidate.value)return
 const url=URL.createObjectURL(new Blob([JSON.stringify(candidate.value,null,2)+'\n'],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='shuprophet-experiment-index-counts.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}
</script>
<style scoped>
.index-review{margin:12px 0;border:1px solid #d7e6dc;border-radius:9px;background:#f4f9f5;padding:.42rem .65rem}
.index-review summary{min-height:42px;align-content:center;cursor:pointer;font-weight:700}
.index-review p{margin:.35rem 0;font-size:.86rem}
.index-review :focus-visible{outline:2px solid #16735a;outline-offset:2px}
.index-review input{width:100%;min-width:0}
.index-candidate{padding:.57rem;background:#fff;border:1px solid #dbe9e1;border-radius:7px;margin:.65rem 0}
.index-candidate table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:clamp(.68rem,2.3vw,.88rem)}
.index-candidate :is(th,td){text-align:center;border-bottom:1px solid #e2ebe5;padding:.35rem .11rem;overflow-wrap:anywhere}
.index-candidate th:first-child{width:16%;text-align:start}
.index-candidate button{min-height:42px}
</style>

<template>
  <details class="s-panel handoff-workspace">
    <summary>整理本机实验交接包</summary>
    <p class="s-muted">挑选已完成的基础版记录并核对来源。交接包不含合成原值、观测、列名、报告正文、私用备注、工作区地址或令牌；不会恢复已清空的本机实验。需要保全结果的实验还应单独下载数据包。</p>
    <div class="handoff-compose">
      <label class="s-field">选入交接包的实验
        <select v-model="choice" :disabled="composing"><option value="">请选择完成记录</option>
          <option v-for="job in options" :key="job.id" :value="job.id" :disabled="ids.includes(job.id)">{{ label(job.kind) }} · {{ job.id }}</option>
        </select>
      </label>
      <button type="button" class="s-button small" :disabled="composing || !choice || ids.length>=HANDOFF_LIMIT" @click="add(choice)">加入选中记录</button>
    </div>
    <ul v-if="picked.length" class="handoff-list" aria-label="交接包待选记录">
      <li v-for="row in picked" :key="row.id">
        <div><b>{{ row.job ? label(row.job.kind):'已不可用' }}</b> · <code>{{ row.id }}</code>
          <p v-if="row.source">来源结构：<code>{{ row.source }}</code> · {{ ids.includes(row.source)?'已在包内':options.some(j=>j.id===row.source)?'当前可加入，未附上':'当前列表无法核对，不会选择近似记录' }}</p></div>
        <div class="s-actions">
          <button v-if="row.source && !ids.includes(row.source) && options.some(x=>x.id===row.source)" type="button" class="s-button small"
            :aria-label="'加入来源 '+row.source" :disabled="composing || ids.length>=HANDOFF_LIMIT" @click="add(row.source)">也加入原结构</button>
          <button type="button" class="s-button small" :aria-label="'移除待交接 '+row.id" :disabled="composing" @click="ids=ids.filter(x=>x!==row.id)">移出</button>
        </div>
      </li>
    </ul>
    <div class="s-actions">
      <button type="button" class="s-button small" :disabled="composing || !picked.length || picked.some(x=>!x.job)" @click="prepare">
        查看交接包内容（{{ ids.length }} / {{ HANDOFF_LIMIT }}）
      </button>
    </div>
    <div v-if="ready" class="handoff-box" role="region" aria-label="交接包只读预览">
      <p>即将保存 {{ ready.entries.length }} 条记录的精确编号、来源、公开数值参数和配方指纹。结构变量只保存数量；包不能单独运行或恢复报告。</p>
      <ul class="handoff-list">
        <li v-for="e in ready.entries" :key="e.id"><code>{{ e.id }}</code> · {{ describe(e) }}<span v-if="e.source_id && !ids.includes(e.source_id)"> · 结构记录未附上</span></li>
      </ul>
      <button type="button" class="s-button small primary" @click="download">下载本机实验交接包 JSON</button>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <label class="s-field">打开实验交接包 JSON <input type="file" accept=".json,application/json" :disabled="verifying" @change="read" /></label>
    <div v-if="incoming" class="handoff-box" role="region" aria-label="收到的交接包核对">
      <p class="s-muted">参数来自文件，还不是引擎返回的结果。只在你要求核对后精确读取记录；缺失或身份不同的记录没有可打开链接。</p>
      <ul class="handoff-list">
        <li v-for="e in incoming.entries" :key="e.id">
          <p>{{ label(e.kind) }} · <code>{{ e.id }}</code> · {{ describe(e) }}</p>
          <p v-if="e.source_id">来源结构 <code>{{ e.source_id }}</code> · {{ incoming.entries.some(x=>x.id===e.source_id)?'包内列出':'未在此交接包中' }}</p>
          <p :data-handoff-id="e.id">{{ labels[states[e.id] || 'unchecked'] }}</p>
          <RouterLink v-if="states[e.id]==='exact'" :to="{name:'experiments',query:{job:e.id}}" class="s-button small">打开已核对记录 {{ e.id }}</RouterLink>
        </li>
      </ul>
      <div class="s-actions">
        <button type="button" class="s-button small" :disabled="verifying" @click="verify">仅核对此包的确切记录</button>
        <button v-if="verifying" type="button" class="s-button small" @click="cancelVerify">取消核对</button>
        <button v-else type="button" class="s-button small" @click="clearIncoming">关闭只读交接包</button>
      </div>
      <p v-if="receiptMessage" role="status">{{ receiptMessage }}</p>
    </div>
  </details>
</template>
<script setup>
import { computed,onBeforeUnmount,ref,shallowRef,watch } from 'vue'
import { eligibleHandoff,HANDOFF_BYTES,HANDOFF_LIMIT,handoffPacket,handoffRecord,matchHandoffRecord,parseHandoffPacket } from '../../utils/workspaceExperimentHandoff.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({jobs:{type:Array,required:true},readExact:{type:Function,required:true},connected:Boolean})
const ids=ref([]),choice=ref(''),ready=shallowRef(null),incoming=shallowRef(null),states=ref({}),message=ref(''),receiptMessage=ref('')
const composing=ref(false),verifying=ref(false)
const options=computed(()=>props.jobs.filter(eligibleHandoff))
const picked=computed(()=>ids.value.map(id=>{const job=options.value.find(x=>x.id===id);return {id,job,source:job?.kind==='generate'?job.config.discovery_id:null}}))
const label=kind=>kind==='discover'?'结构实验':'生成实验'
const labels={unchecked:'尚未核对',exact:'当前记录与编号、来源及配方相符',missing:'当前记录缺失或已被移除',changed:'当前记录存在，但身份或配方不同',unavailable:'无法核对，未将其当作缺失'}
const describe=e=>e.kind==='discover'
  ?'窗口 '+e.parameters.window+' · 步长 '+e.parameters.stride+' · '+e.parameters.variables+' 个变量'
  :'窗口数 '+e.parameters.count+' · 种子 '+e.parameters.seed+' · 幅度 '+e.parameters.strength+' · '+(e.parameters.target===null?'整体分布':'模式 '+e.parameters.target)
let fileSeq=0,readSeq=0,controller=null,intact=true
function add(id){
  if(composing.value||!id||ids.value.length>=HANDOFF_LIMIT||ids.value.includes(id)||!options.value.some(x=>x.id===id))return
  ids.value=[...ids.value,id];choice.value=''
}
watch(picked,()=>{ready.value=null;message.value=''})
async function prepare(){
  if(!picked.value.length||picked.value.some(x=>!x.job)||composing.value)return
  const snapshot=picked.value
  composing.value=true;ready.value=null;message.value=''
  try{
    const entries=await Promise.all(snapshot.map(x=>handoffRecord(x.job)))
    const checked=parseHandoffPacket(JSON.stringify(handoffPacket(entries)))
    if(intact&&snapshot===picked.value){
      if(checked.error)message.value=checked.error
      else ready.value=checked.packet
    }
  }catch{if(intact)message.value='无法建立精确配方凭证。'}
  finally{if(intact)composing.value=false}
}
function download(){
  if(!ready.value)return
  saveDownload(new Blob([JSON.stringify(ready.value,null,2)],{type:'application/json;charset=utf-8'}),'shuprophet-experiment-handoff.json')
  message.value='已请求下载参数交接包，没有保存原始测值或改变记录。'
}
function cancelVerify(){readSeq++;controller?.abort();verifying.value=false;states.value={};receiptMessage.value='核对已取消，未开启任何记录。'}
function clearIncoming(){fileSeq++;cancelVerify();incoming.value=null;receiptMessage.value='';message.value=''}
async function read(event){
  const file=event.target.files?.[0];event.target.value=''
  clearIncoming();const seq=fileSeq
  if(!file)return
  if(file.size>HANDOFF_BYTES){message.value='交接包太大。';return}
  try{
    const out=parseHandoffPacket(await file.text())
    if(!intact||seq!==fileSeq)return
    if(out.error)message.value=out.error
    else incoming.value=out.packet
  }catch{if(intact&&seq===fileSeq)message.value='无法读取交接包。'}
}
async function verify(){
  if(verifying.value||!incoming.value||!props.connected){receiptMessage.value='先连接本机基础版，文件概要仍可只读查看。';return}
  const n=++readSeq,snapshot=incoming.value
  controller=new AbortController();const signal=controller.signal
  verifying.value=true;states.value={};receiptMessage.value='只按原编号读取并核对…'
  try{
    const checked={}
    for(const e of snapshot.entries){
      if(n!==readSeq||!intact||signal.aborted)return
      try{checked[e.id]=await matchHandoffRecord(e,await props.readExact(e.id,{signal,isolatedRead:true,rememberRecord:false}))}
      catch{checked[e.id]='unavailable'}
    }
    if(n===readSeq&&intact&&!signal.aborted){
      states.value=checked
      receiptMessage.value='完成核对；已匹配 '+Object.values(checked).filter(x=>x==='exact').length+' / '+snapshot.entries.length+' 条，未切换当前工作。'
    }
  }finally{if(n===readSeq){verifying.value=false;controller=null}}
}
watch(()=>props.connected,c=>{if(!c&&incoming.value)cancelVerify()})
onBeforeUnmount(()=>{intact=false;readSeq++;fileSeq++;controller?.abort()})
</script>
<style scoped>
.handoff-workspace{overflow-wrap:anywhere}
.handoff-workspace summary{font-weight:650;cursor:pointer;color:#214b37}
.handoff-compose{display:flex;align-items:end;gap:.7rem;flex-wrap:wrap}
.handoff-compose label{flex:1 1 230px;min-width:0}
.handoff-workspace select,.handoff-workspace input{width:100%;max-width:100%;min-width:0}
.handoff-list{padding-inline-start:1.25rem;margin:.55rem 0}
.handoff-list li{margin:.45rem 0}
.handoff-workspace p{margin:.45rem 0}
.handoff-box{border:1px solid #d6e5da;border-radius:9px;padding:10px;margin:.75rem 0}
</style>

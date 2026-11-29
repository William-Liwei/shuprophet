<template>
  <details class="s-panel time-overlap">
    <summary>核对两份原文件的同一时刻覆盖</summary>
    <p class="s-muted">把当前资产作为 A，另选一份已核验时间升序的本机导入作为 B。重新选择两份原始 CSV，会分别先验证字节指纹；原文只在浏览器查看，不上传、排序、插值、拼接或改当前资产和实验。</p>
    <label class="s-field">B 原始时间覆盖资产
      <select v-model="selection"><option value="">请选择精确资产</option><option v-for="d in others" :key="d.id" :value="d.id">{{ d.name }} · {{ d.id }}</option></select>
    </label>
    <div v-if="selected" class="clock-inputs">
      <label class="s-field">重新选择 A 原始 CSV <input type="file" accept=".csv,text/csv" :disabled="checks.a" @change="load('a',$event)" /></label>
      <label class="s-field">重新选择 B 原始 CSV <input type="file" accept=".csv,text/csv" :disabled="checks.b" @change="load('b',$event)" /></label>
    </div>
    <div class="s-muted" v-if="selected" role="status">
      <p v-if="messages.a">A：{{ messages.a }}</p>
      <p v-if="messages.b">B：{{ messages.b }}</p>
    </div>
    <p v-if="report.state==='incompatible'" class="s-amber" role="status">两者不是同类时钟。不会混用带时区、无时区或数值时间，也不会推测单位或补时区。</p>
    <label v-if="canAttest" class="basis">
      <input type="checkbox" v-model="confirmed" />
      我确认这两份原始时间的时钟基准相同{{ clocks.a?.type==='numeric'?'，单位也相同':'' }}；只有在此前提下比较完全相等的时间
    </label>
    <div v-if="report.state==='ready'" class="overlap-result" role="region" aria-label="原文件时间覆盖结果">
      <p v-if="!report.receipt.spans_overlap" class="s-amber">两份原文件的时间范围互不重叠。</p>
      <p v-else-if="!report.receipt.exact_pairs" class="s-amber">时间范围有交集，但没有完全同一时刻。未就近配对。</p>
      <p><b>完全同时刻 {{ report.receipt.exact_pairs }} 对</b> · A 共 {{ report.receipt.a.total }} 条 · B 共 {{ report.receipt.b.total }} 条</p>
      <p v-if="report.receipt.first_match">首个匹配：A 第 {{ report.receipt.first_match.a }} 行 / B 第 {{ report.receipt.first_match.b }} 行 ·
      末个匹配：A 第 {{ report.receipt.last_match.a }} 行 / B 第 {{ report.receipt.last_match.b }} 行。</p>
      <div class="s-table-wrap"><table class="s-table">
        <caption>未匹配记录相对另一份文件的位置</caption>
        <thead><tr><th scope="col">原文件</th><th scope="col">早于对方</th><th scope="col">在对方范围但未同时</th><th scope="col">晚于对方</th></tr></thead>
        <tbody><tr v-for="s in ['a','b']" :key="s"><th scope="row">{{ s.toUpperCase() }}</th><td>{{ report.receipt[s].beforeOther }}</td><td>{{ report.receipt[s].withinOther }}</td><td>{{ report.receipt[s].afterOther }}</td></tr></tbody>
      </table></div>
      <details class="overlap-lines">
        <summary>核对原 CSV 物理行号</summary>
        <p>每类仅展示最先 8 条，便于回查原文件，不显示任何时间或观测：</p>
        <ul aria-label="同时刻行号"><li v-for="row in report.receipt.lines.paired" :key="row.a">A 第 {{ row.a }} 行 ↔ B 第 {{ row.b }} 行</li></ul>
        <p>仅 A：{{ lineSample(report.receipt.lines.only_a) }}；仅 B：{{ lineSample(report.receipt.lines.only_b) }}。</p>
      </details>
      <button type="button" class="s-button small" @click="download">下载时间覆盖凭证 JSON</button>
      <p class="s-muted">只含双方原字节 SHA-256、时钟依据、计数及限量行号。不会带原始时间、观测、文件名或凭据。相同时刻不代表此时数值一致。</p>
    </div>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, reactive, ref, shallowReactive, watch } from 'vue'
import { canAlignAsset, compareClockOverlap, openOverlapClock } from '../../utils/csvTimeOverlap.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({asset:{type:Object,required:true},registry:{type:Array,required:true}})
const others=computed(()=>props.registry.filter(d=>d.id!==props.asset.id&&canAlignAsset(d)))
const selection=ref(''),confirmed=ref(false),clocks=shallowReactive({a:null,b:null}),checks=reactive({a:false,b:false}),messages=reactive({a:'',b:''})
const selected=computed(()=>others.value.find(d=>d.id===selection.value))
const anIdentity=asset=>asset ? [asset.id,asset.source_csv_sha256,asset.source_binding_sha256].join(':') : ''
const report=computed(()=>compareClockOverlap(clocks.a,clocks.b,confirmed.value))
const canAttest=computed(()=>Boolean(clocks.a&&clocks.b&&clocks.a.type===clocks.b.type&&clocks.a.type!=='iso-aware'))
const lineSample=list=>list.length ? list.map(row=>'第 '+row.line+' 行').join('、') : '无'
const seq={a:0,b:0}
function reset(side){seq[side]++;clocks[side]=null;checks[side]=false;messages[side]='';confirmed.value=false}
watch(()=>anIdentity(selected.value),()=>{reset('a');reset('b')},{flush:'sync'})
onBeforeUnmount(()=>{seq.a++;seq.b++})
async function load(side,event){
  const file=event.target.files?.[0];event.target.value=''
  if(!file)return
  reset(side);const generation=seq[side],asset=side==='a'?props.asset:selected.value
  if(!asset)return
  if(!/\.csv$/iu.test(file.name)||file.size>2*1024*1024){messages[side]='请选择大小上限内的原始 CSV。';return}
  checks[side]=true;messages[side]='正在本机核验原始字节与时钟格式…'
  try{
    const clock=await openOverlapClock(await file.arrayBuffer(),asset)
    if(generation!==seq[side])return
    clocks[side]=clock;messages[side]='原文件和第 '+clock.timeColumn+' 列时间已核对，共 '+clock.rows.length+' 条。'
  }catch(e){if(generation===seq[side])messages[side]=e.message||'无法验证这份原文件。'}
  finally{if(generation===seq[side])checks[side]=false}
}
function download(){
  const info=report.value
  if(info.state!=='ready')return
  saveDownload(new Blob([JSON.stringify(info.receipt,null,2)],{type:'application/json;charset=utf-8'}),'shuprophet-time-overlap.json')
}
</script>
<style scoped>
.time-overlap{overflow-wrap:anywhere}
.time-overlap summary{font-weight:680;cursor:pointer;color:#214b37}
.time-overlap input[type=file],.time-overlap select{max-width:100%;width:100%;min-width:0}
.clock-inputs{display:flex;flex-wrap:wrap;gap:.8rem}
.clock-inputs label{flex:1 1 230px}
.basis{display:flex;align-items:center;gap:8px;margin:.55rem 0}
.basis input{width:1.25rem;height:1.25rem;flex-shrink:0}
.overlap-result{padding:10px;border:1px solid #d7e7dc;border-radius:9px;margin:.6rem 0}
.overlap-result p{margin:.5rem 0}
.overlap-result .s-table{width:100%;min-width:370px}
.overlap-result caption{text-align:start;margin:.45rem 0}
.overlap-lines{margin:.6rem 0}
</style>

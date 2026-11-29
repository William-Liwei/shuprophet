<template>
  <details class="lag-inspector">
    <summary>检查两列的时间偏移</summary>
    <p class="s-chart-note">计算同一份原数据中 A 的当前行和 B 的偏移行的线性相关。<strong>正偏移取文件中更靠后的 B 行</strong>，负偏移取更靠前的 B 行；相关和先后顺序都不能证明因果。</p>
    <p class="s-chart-note">用原数据全行计算，不是上方预览。若有明确的多数时间间隔，剔除经过非典型间隔的配对；不补点、不重采样。</p>
    <form class="lag-controls" @submit.prevent="run">
      <label class="s-field">基准变量 A<select v-model="a"><option v-for="column in dataset.columns" :key="column" :value="column">{{ column }}</option></select></label>
      <label class="s-field">偏移变量 B<select v-model="b"><option v-for="column in dataset.columns" :key="column" :value="column">{{ column }}</option></select></label>
      <label class="s-field">偏移范围（行）<input v-model.number="radius" type="number" min="1" :max="maxRadius" required /></label>
      <label class="s-field">配对口径<select v-model="policy"><option value="per-shift">保留每个偏移的可用配对</option><option value="same-anchors">使用完全相同的 A 行</option></select></label>
      <p class="s-chart-note lag-wide">{{ policy === 'same-anchors' ? '只有在所有偏移下都能使用的 A 行才保留。换取一致的 A 范围，但可能损失较多样本。' : '每个偏移单独使用可配对的行。样本可能不同，不能只看相关系数的高低。' }}</p>
      <p v-if="a===b" class="lag-wide s-chart-note">请选择两列不同的变量。</p>
      <div class="lag-wide"><button class="s-button small" type="submit" :disabled="busy || !connected || a===b || !radiusValid">{{ busy ? '正在检查原数据…' : '计算偏移关联' }}</button></div>
    </form>
    <p v-if="error" role="alert" class="s-chart-note">{{ error }}</p>
    <template v-if="report && selected">
      <p role="status" class="s-chart-note">
        {{ report.rows }} 行原数据 · {{ report.columns[0] }} × {{ report.columns[1] }}。
        {{ report.clock === 'verified-cadence' ? '多数间隔 ' + report.typical_interval + ' ' + unit + '；已剔除经过非典型间隔的配对。' : '仅按原行序：没有可用于换算的多数时间间隔，偏移不代表经过时间。' }}
        逐个查看不同偏移，不把最高值当作因果或显著性证据。
      </p>
      <div class="s-table-wrap lag-scroll" role="region" aria-label="滚动查看偏移关联表" tabindex="0">
        <table class="s-table"><caption>Pearson 相关与有效配对数 · 至少 {{ report.min_pairs }} 对才计算</caption>
          <thead><tr><th scope="col">B 相对 A</th><th scope="col">相关 r</th><th scope="col">有效 / 边界内</th><th scope="col">因间隔剔除</th></tr></thead>
          <tbody><tr v-for="row in report.results" :key="row.shift" :class="{selected:row.shift===selected.shift}">
            <th scope="row"><button type="button" class="s-button small shift-action" :aria-pressed="row.shift===selected.shift" @click="shift=row.shift">{{ signed(row.shift) }} 行</button></th>
            <td>{{ row.r === null ? (row.unavailable === 'constant' ? '无变化' : '样本不足') : row.r.toFixed(3) }}</td><td>{{ row.used }} / {{ row.possible }}</td><td>{{ row.excluded }}</td>
          </tr></tbody>
        </table>
      </div>
      <section class="lag-detail" aria-label="所选偏移的配对证据">
        <h3>偏移 {{ signed(selected.shift) }} 行<small v-if="selected.elapsed!==null">（{{ signed(selected.elapsed) }} {{ unit }}）</small></h3>
        <div class="lag-examples">
          <div><h4>有效配对示例</h4><ol v-if="selected.included_examples.length"><li v-for="pair in selected.included_examples" :key="pair.anchor_row">{{ rowPair(pair) }}</li></ol><p v-else class="s-chart-note">没有可用配对。</p></div>
          <div><h4>间隔剔除示例</h4><p v-if="report.policy==='same-anchors'" class="s-chart-note">同一 A 行的完整 ±{{ report.radius }} 行范围有非典型间隔；当前 A/B 两行之间未必有间隔异常。</p>
          <ol v-if="selected.excluded_examples.length"><li v-for="pair in selected.excluded_examples" :key="pair.anchor_row">{{ rowPair(pair) }}</li></ol><p v-else class="s-chart-note">本偏移没有因间隔被剔除的配对。</p></div>
        </div>
        <p class="s-chart-note">每类最多显示 {{ report.max_examples }} 对。JSON 保留当前偏移、各偏移汇总及所选配对的行号。不含观测值、时间戳、文件名或令牌；包含列名和数据指纹，分享前请检查。</p>
        <button class="s-button small" type="button" @click="download">下载所选偏移凭证 JSON</button>
      </section>
    </template>
  </details>
</template>

<script setup>
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
const props = defineProps({dataset:{type:Object,required:true},connected:Boolean,maxRadius:{type:Number,required:true},load:{type:Function,required:true}})
const a=ref(props.dataset.columns[0]), b=ref(props.dataset.columns[1]), radius=ref(Math.min(6,props.maxRadius)), policy=ref('per-shift')
const busy=ref(false), error=ref(''), report=shallowRef(null), shift=ref(0)
const radiusValid=computed(()=>Number.isInteger(radius.value)&&radius.value>=1&&radius.value<=props.maxRadius)
const selected=computed(()=>report.value?.results.find(row=>row.shift===shift.value))
const unit=computed(()=>report.value?.interval_unit==='seconds'?'秒':'时间列单位')
const signed=value=>Number(value)>0?'+'+value:String(value).replace(/^-0(?:\.0+)?$/,'0')
const rowPair=pair=>pair.anchor_csv_line ? 'CSV 第 '+pair.anchor_csv_line+' 行 → 第 '+pair.shifted_csv_line+' 行' :
  '观测 '+pair.anchor_row+' → '+pair.shifted_row
let inflight
function invalidate(){
  inflight?.abort();inflight=null;busy.value=false;error.value='';report.value=null;shift.value=0
}
watch([a,b,radius,policy,()=>props.connected,()=>props.dataset.source_sha256,()=>props.dataset.source_csv_sha256],invalidate,{flush:'sync'})
onBeforeUnmount(invalidate)
async function run(){
  if(busy.value||!props.connected||a.value===b.value||!radiusValid.value)return
  invalidate()
  const controller=new AbortController(), data=props.dataset
  inflight=controller;busy.value=true
  const cfg={dataset_id:data.id,source_sha256:data.source_sha256,source_csv_sha256:data.source_csv_sha256??null,
    columns:[a.value,b.value],radius:radius.value,policy:policy.value}
  try{
    const result=await props.load(cfg,{signal:controller.signal})
    if(inflight!==controller)return
    if(result?.method!=='source-shift-pearson-v1'||result.dataset_id!==cfg.dataset_id||
       result.source_sha256!==cfg.source_sha256||result.source_csv_sha256!==cfg.source_csv_sha256||
       result.columns?.[0]!==cfg.columns[0]||result.columns?.[1]!==cfg.columns[1]||
       result.radius!==cfg.radius||result.policy!==cfg.policy||!Array.isArray(result.results)||
       result.results.length!==2*cfg.radius+1||!result.results.every((row,i)=>row?.shift===i-cfg.radius&&
          (row.r===null||Number.isFinite(row.r))&&Array.isArray(row.included_examples)&&Array.isArray(row.excluded_examples))){
      error.value='未收到本次数据与配置匹配的结果，请刷新资产后重试。';return
    }
    report.value=result
  }catch(cause){
    if(inflight===controller)error.value=cause.response?.data?.error||'无法查看偏移，请确认工作台已连接再试。'
  }finally{
    if(inflight===controller){busy.value=false;inflight=null}
  }
}
function download(){
  if(!report.value||!selected.value)return
  const r=report.value
  const body={method:r.method,source_sha256:r.source_sha256,source_csv_sha256:r.source_csv_sha256,
    columns:r.columns,rows:r.rows,policy:r.policy,radius:r.radius,clock:r.clock,typical_interval:r.typical_interval,interval_unit:r.interval_unit,
    min_pairs:r.min_pairs,max_examples:r.max_examples,selected:selected.value,
    results:r.results.map(({shift,elapsed,r,possible,used,excluded,unavailable})=>({shift,elapsed,r,possible,used,excluded,unavailable}))}
  const link=document.createElement('a'), url=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)+'\n'],{type:'application/json'}))
  link.href=url;link.download='shuprophet-source-lag-evidence.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>

<style scoped>
.lag-inspector{margin:1rem 0;padding:.75rem 0;border-block:1px solid var(--s-line,#ccd9d2)}
.lag-inspector summary{font-weight:650;cursor:pointer}
.lag-controls,.lag-examples{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem .8rem}
.lag-controls .s-field{margin:0;min-width:0}
.lag-controls :is(select,input){width:100%;min-width:0;min-height:44px}
.lag-wide{grid-column:1/-1}
.lag-scroll{max-height:17rem;margin-top:.6rem}
.lag-scroll table{min-width:23rem}
.lag-scroll caption,.lag-detail{padding:.6rem 0;text-align:left}
.shift-action{min-height:34px;min-width:4rem;white-space:nowrap}
.lag-detail h3,.lag-detail h4{margin:.45rem 0}
.lag-detail ol{margin:.4rem 0;padding-left:1.3rem}
@media(max-width:540px){.lag-examples{grid-template-columns:1fr}.lag-controls .s-button,.shift-action{min-height:44px}}
</style>

<template>
  <section id="quality-train-regime" class="s-panel tr-panel" tabindex="-1" aria-labelledby="tr-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">TRAINING BASELINE</span><h2 id="tr-heading">训练前后段，是否还是同一基线？</h2></div>
      <label v-if="exact?.status==='measured'" class="s-inline-field">基线变量<select v-model.number="index">
        <option v-for="(v,i) in exact.variables" :key="i" :value="i">{{ v.variable }}</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'训练行范围与实验记录不符，未显示推断。':'此历史实验未存储训练前后段核对。' }}</p>
    <template v-else>
      <p>在原始训练段第 {{ exact.early.end }} 行固定分界，而非平分已分析前缀。每个训练行只计算一次，完全不读取留出或合成行。</p>
      <div class="tr-sides">
        <article v-for="[label,side] in halves" :key="label" :aria-label="label">
          <h3>{{ label }}</h3>
          <p>训练数据第 {{ side.start }}–{{ side.end }} 行</p>
          <p><strong>{{ side.distinct_rows }} / {{ side.end-side.start+1 }} 个不同训练行</strong></p>
          <meter min="0" :max="side.end-side.start+1" :value="side.distinct_rows" :aria-label="label+'的分析覆盖'"></meter>
          <p v-if="side.distinct_rows">覆盖范围第 {{ side.first }}–{{ side.last }} 行，范围内可能有空档。</p>
          <p v-else>没有覆盖这一半，不能判定稳定。</p>
        </article>
      </div>
      <p v-if="exact.status==='insufficient'" class="s-chart-note">每半段至少需要 {{ exact.minimum }} 个不同训练行才核对。可检查窗口步长或前缀上限再另开一个结构实验，不会自动改参数。</p>
      <template v-else>
        <p><strong>{{ picked.variable }}</strong> · 所有数值沿用变量原单位，标准化项除外。</p>
        <div class="tr-result">
          <div><span>前半段 P10 至 P90</span><strong>{{ num(picked.early_p10) }} 至 {{ num(picked.early_p90) }}</strong></div>
          <div><span>前 → 后半段中位数</span><strong>{{ num(picked.early_median) }} → {{ num(picked.late_median) }}</strong></div>
          <div><span>前 → 后半段四分位距（IQR）</span><strong>{{ num(picked.early_iqr) }} → {{ num(picked.late_iqr) }}</strong></div>
          <div><span>中位偏移 · 前半段 IQR 倍数</span><strong>{{ picked.median_shift_iqr===null?'无可用尺度':num(picked.median_shift_iqr) }}</strong></div>
        </div>
        <ul class="tr-outcomes">
          <li>后半段低于前半段 P10：<strong>{{ picked.late_below }} / {{ exact.late.distinct_rows }} 行（{{ pct(picked.late_below,exact.late.distinct_rows) }}）</strong></li>
          <li>后半段高于前半段 P90：<strong>{{ picked.late_above }} / {{ exact.late.distinct_rows }} 行（{{ pct(picked.late_above,exact.late.distinct_rows) }}）</strong></li>
        </ul>
      </template>
      <p class="s-chart-note">{{ ['ascending','generated'].includes(exact.order)?'按源数据顺序；不以经过时间等分。':'未核实时间顺序，只按原始行序比较。' }} 这不是统计显著性检验，也不根据留出数据调参。</p>
      <button v-if="receipt" type="button" class="s-button" @click="download">下载训练基线凭证 JSON</button>
      <p class="s-muted">只包含来源指纹、训练覆盖和所选变量汇总；没有原始观测或留出指标。摘要须审阅后分享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed,ref} from 'vue'
import {exactTrainRegime,regimeFile} from '../../utils/basicTrainRegime.mjs'
const props=defineProps({evidence:Object,jobId:String,discoveryId:String,columns:Array,window:Number,stride:Number,train:Number,split:Object})
const exact=computed(()=>exactTrainRegime(props.evidence,props))
const halves=computed(()=>[['训练前半段',exact.value.early],['训练后半段',exact.value.late]])
const index=ref(0),picked=computed(()=>exact.value?.variables?.[index.value])
const receipt=computed(()=>regimeFile(exact.value,index.value,props.jobId,props.discoveryId))
const f=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const num=n=>n!==0&&(Math.abs(n)<.00001||Math.abs(n)>=1e8)?n.toExponential(4):f.format(n)
const pct=(n,d)=>n>0&&100*n/d<.05?'<0.1%':(100*n/d).toFixed(1)+'%'
function download(){
 if(!receipt.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(receipt.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-training-baseline.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.tr-panel{margin-block:1rem;scroll-margin-top:16px}.tr-panel button,.tr-panel select{min-height:44px}
.tr-sides,.tr-result{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.6rem}
article,.tr-result div{background:#f0f6f2;border-radius:8px;padding:.7rem;min-width:0}
article h3{margin:0}.tr-panel meter{width:100%;accent-color:#27765b}
.tr-result{margin:.75rem 0}.tr-result span,.tr-result strong{display:block}
.tr-panel p,.tr-panel strong{overflow-wrap:anywhere}
</style>

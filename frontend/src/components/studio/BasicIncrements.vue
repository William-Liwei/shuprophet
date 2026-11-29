<template>
  <section id="quality-increments" class="s-panel inc-panel" tabindex="-1" aria-labelledby="inc-heading">
    <div class="s-section-heading">
      <div><span class="s-eyebrow">HORIZON DIFFERENCES</span><h2 id="inc-heading">不同跨度的波动还在吗？</h2></div>
      <label v-if="exact" class="s-inline-field">变化口径<select v-model="mode">
        <option v-for="(label,id) in incrementModes" :key="id" :value="id">{{ label }}</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'该记录与当前实验不一致，不显示未经核实的跨度。':'此历史实验未保存跨步证据；不会由预览曲线补算。' }}</p>
    <template v-else>
      <p><strong>{{ exact.variable }}</strong> · {{ mode==='raw'?'在同一个窗口里计算后点数值减前点数值。':'减去各窗口的最小二乘直线斜率乘以步数，保留绕趋势线的变化。拟合用整窗，只用于描述，不是预测。' }}</p>
      <p class="s-chart-note">先看绝对幅度 P90（较大的变化），选一步数展开变化方向和样本范围。</p>
      <ul class="inc-spans" aria-label="各跨度留出与合成的绝对幅度 P90">
        <li v-for="h in exact.horizons" :key="h.steps">
          <button type="button" :aria-pressed="h.steps===steps" @click="steps=h.steps">
            <strong>{{ h.steps }} 步</strong><small>留出 {{ num(h.holdout[mode].absolute_p90) }}</small><small>合成 {{ num(h.synthetic[mode].absolute_p90) }}</small>
          </button>
        </li>
      </ul>
      <div class="inc-grid" role="group" :aria-label="selected.steps+' 步详情'">
        <article v-for="[label,s] in sides" :key="label" :aria-label="label">
          <h3>{{ label }}</h3>
          <dl>
            <div><dt>有方向的变化 P10 / P50 / P90</dt><dd>{{ num(s.signed_p10) }} / {{ num(s.signed_p50) }} / {{ num(s.signed_p90) }}</dd></div>
            <div><dt>绝对幅度 P50 / P90</dt><dd>{{ num(s.absolute_p50) }} / {{ num(s.absolute_p90) }}</dd></div>
            <div><dt>可比较的点对</dt><dd>{{ s.pairs }} 对次</dd></div>
          </dl>
        </article>
      </div>
      <p class="s-chart-note">这档留出 {{ selected.holdout[mode].pairs }} 对次来自 {{ selected.holdout_distinct_pairs }} 个不同源点对；窗口重叠可重复计入，趋势估计也可能不同。单位与原变量一致；步数不是秒数，窗口不拼接，两边未做逐点配对。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载所选跨度证据 JSON</button>
      <p class="s-muted">仅导出当前变量、跨度、口径、来源指纹与汇总，不含观测。变量名和汇总亦须审阅后共享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed,ref} from 'vue'
import {exactIncrements,incrementFile,incrementModes} from '../../utils/basicIncrements.mjs'
const p=defineProps({evidence:Object,jobId:String,columns:Array,channel:Number,window:Number,stride:Number,holdout:Number,synthetic:Number})
const mode=ref('raw'), steps=ref(1)
const exact=computed(()=>exactIncrements(p.evidence,p))
const selected=computed(()=>exact.value?.horizons.find(x=>x.steps===steps.value)||exact.value?.horizons[0])
const sides=computed(()=>[['留出点对',selected.value.holdout[mode.value]],['合成点对',selected.value.synthetic[mode.value]]])
const file=computed(()=>incrementFile(exact.value,selected.value?.steps,mode.value,p.jobId))
const f=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const num=n=>n!==0&&(Math.abs(n)<.00001||Math.abs(n)>=1e8)?n.toExponential(4):f.format(n)
function download(){
  if(!file.value)return
  const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
  a.href=href;a.download='shu-window-horizon-'+selected.value.steps+'.json'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.inc-panel{margin-block:1rem;scroll-margin-top:16px}.inc-panel select,.inc-panel button{min-height:44px}
.inc-spans{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,6.2rem),1fr));gap:.45rem}
.inc-spans button{display:grid;gap:.2rem;width:100%;text-align:left;border:1px solid #d3e3db;background:#f9fbf9;border-radius:8px;color:#234637;padding:.45rem;overflow-wrap:anywhere}
.inc-spans button[aria-pressed=true]{background:#e1efe6;border-color:#22684e}
.inc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:.75rem}
article{background:#f3f7f3;border-radius:9px;padding:.85rem;min-width:0}article h3{margin:0}
dl{display:grid;gap:.35rem;margin:.6rem 0 0}dl div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.2rem .65rem}dd{margin:0;font-weight:700}
.inc-panel p,.inc-grid dd{overflow-wrap:anywhere}
</style>

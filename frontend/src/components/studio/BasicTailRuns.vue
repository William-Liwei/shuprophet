<template>
  <section id="quality-tail-runs" class="s-panel tail-panel" tabindex="-1" aria-labelledby="tail-heading">
    <div class="s-section-heading">
      <div><span class="s-eyebrow">TAIL PERSISTENCE</span><h2 id="tail-heading">极端值出现后，会持续多久？</h2></div>
      <label v-if="exact" class="s-inline-field">检查规则<select v-model="ruleId">
        <option v-for="(label,id) in tailRules" :key="id" :value="id">{{ label }}</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'当前变量或运行配置与记录不一致，不显示未核对的尾部证据。':'此历史实验未保存尾部证据；不从预览曲线猜测。' }}</p>
    <template v-else>
      <p><strong>{{ exact.variable }}</strong> · {{ tailRules[selected.id] }}（阈值 <strong>{{ value(selected.threshold) }}</strong>，原单位，等于阈值不计）。仅用 <strong>{{ exact.calibration_rows }}</strong> 个不同训练行设阈值，留出和合成用同一规则。</p>
      <p v-if="exact.flat_training||exact.calibration_rows<20" class="s-chart-note">{{ exact.flat_training?'训练值恒定，两侧阈值相同；依据严格不等判断。':'训练支持不足 20 行，尾部阈值不稳定。' }}</p>
      <div class="tail-grid">
        <article v-for="[label,entry] in sides" :key="label" :aria-label="label">
          <h3>{{ label }}</h3>
          <p><strong class="tail-rate">{{ share(entry.tail_visits,entry.point_visits) }}</strong> 尾部占比 · {{ entry.tail_visits }} / {{ entry.point_visits }} 行次</p>
          <dl>
            <div><dt>命中窗口</dt><dd>{{ entry.hit_windows }} / {{ entry.windows }} 窗</dd></div>
            <div><dt>窗内可见开始</dt><dd>{{ entry.starts_observed }} 次</dd></div>
            <div><dt>碰到窗口边界</dt><dd>{{ entry.boundary_segments }} 段</dd></div>
            <div><dt>完整持续段</dt><dd>{{ entry.complete }} 段</dd></div>
            <div><dt>完整段中位 / 最长</dt><dd>{{ entry.median_complete===null?'不展示':entry.median_complete+' 步' }} / {{ entry.longest_complete===null?'无完整段':entry.longest_complete+' 步' }}</dd></div>
          </dl>
          <ul v-if="entry.complete" class="run-bins" :aria-label="label+'完整持续段分布'">
            <li v-for="(count,i) in entry.bins" :key="i"><span>{{ runLabels[i] }}</span><meter min="0" :max="entry.complete" :value="count" :aria-label="runLabels[i]+'持续段'"></meter><strong>{{ count }}</strong></li>
          </ul>
        </article>
      </div>
      <p class="s-chart-note">留出覆盖 {{ exact.holdout_distinct_rows }} 个不同数据行，重叠窗口会重复计行次。只比较窗口内部连续步，不跨窗拼接；截断段不进入长度统计。完整段少于 4 段时不显示中位数。这不是自然时间、可靠告警阈值或生产验收。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载本规则证据 JSON</button>
      <p class="s-muted">导出仅含当前变量、规则、来源指纹和汇总；阈值与变量名仍需审阅，不含原始观测行。</p>
    </template>
  </section>
</template>

<script setup>
import {computed,ref} from 'vue'
import {exactTailRuns,tailRunFile,tailRules,runLabels} from '../../utils/basicTailRuns.mjs'
const p=defineProps({evidence:Object,jobId:String,columns:Array,channel:Number,window:Number,stride:Number,train:Number,holdout:Number,synthetic:Number})
const ruleId=ref('high95')
const exact=computed(()=>exactTailRuns(p.evidence,p))
const selected=computed(()=>exact.value?.rules.find(row=>row.id===ruleId.value))
const sides=computed(()=>[['留出窗口',selected.value.holdout],['合成窗口',selected.value.synthetic]])
const number=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:8})
const value=n=>n!==0&&Math.abs(n)<0.00001?n.toExponential(4):number.format(n)
const share=(a,b)=>{const percent=100*a/b;return !b?'未计算':percent>0&&percent<.01?'<0.01%':percent.toFixed(2)+'%'}
const file=computed(()=>tailRunFile(exact.value,ruleId.value,p.jobId))
function download(){
  if(!file.value)return
  const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), link=document.createElement('a')
  link.href=href;link.download='shu-tail-'+ruleId.value+'.json'
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.tail-panel{margin-block:1rem;scroll-margin-top:16px}
.tail-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:.75rem}
article{background:#f3f7f3;border-radius:10px;padding:.85rem;min-width:0}
article h3{margin:0}.tail-rate{font-size:clamp(1.2rem,4.5vw,1.7rem);color:#17583c}
dl{margin:0;font-size:.88rem;display:grid;gap:.3rem}dl div{display:flex;justify-content:space-between;gap:.2rem .55rem;flex-wrap:wrap}
dd{margin:0;font-weight:600}.tail-grid p{overflow-wrap:anywhere}
.tail-panel select,.tail-panel button{min-height:44px}
.run-bins{list-style:none;padding:0;font-size:.83rem}
.run-bins li{display:grid;grid-template-columns:6.2rem minmax(2rem,1fr) 1.8rem;gap:.35rem;align-items:center}
meter{width:100%;accent-color:#278369}
</style>

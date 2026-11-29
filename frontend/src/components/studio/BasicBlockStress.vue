<template>
  <section id="quality-block-stress" class="s-panel bs-panel" tabindex="-1" aria-labelledby="bs-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">BLOCK SENSITIVITY</span><h2 id="bs-heading">结论是否被某一段留出数据带偏？</h2></div>
      <label v-if="exact" class="s-inline-field">比较统计<select v-model="kind"><option v-for="(label,id) in stressMeasures" :key="id" :value="id">{{ label }}</option></select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'留出分段与运行证据不一致，不展示未经核实的结论。':'此历史实验没有分段敏感性证据。' }}</p>
    <template v-else>
      <p><strong>{{ exact.variable }}</strong> · 在原始留出段固定分四段，按位置保留最早可用的不重叠窗口。移除跨段 {{ exact.excluded.boundary }} 窗、重叠 {{ exact.excluded.overlap }} 窗；不添加任何原来未分析的窗口。</p>
      <div class="bs-panels">
        <div><span>合成基准（{{ exact.synthetic_windows }} 窗）</span><strong>{{ f(data.synthetic) }}</strong></div>
        <div><span>合成 − 可比较留出</span><strong>{{ data.gap===null?'无可比较段':f(data.gap) }}</strong></div>
        <div><span>每次移除一段后的差值范围</span><strong>{{ data.range ? f(data.range[0])+' 至 '+f(data.range[1]) : '支持不足' }}</strong></div>
      </div>
      <p v-if="data.range&&data.range[0]<0&&data.range[1]>0" class="s-chart-note">移除不同段后，差值方向会改变；不要把汇总差当成所有时段共有的方向。</p>
      <p v-else-if="!data.range" class="s-chart-note">至少 {{ exact.min_periods }} 段各有 {{ exact.min_windows }} 个不重叠窗口，才可逐段移除。</p>
      <ul class="bs-quarters" aria-label="选择留出分段">
        <li v-for="(block,i) in exact.blocks" :key="i"><button type="button" :aria-pressed="i===chosen" @click="chosen=i">第 {{ i+1 }} 段 · {{ block.used }} 窗</button></li>
      </ul>
      <article class="bs-detail" aria-label="所选留出段">
        <h3>原始数据第 {{ block.start }}–{{ block.end }} 行</h3>
        <p>实际保留 {{ block.used }} 个不重叠窗口、{{ block.used*exact.window }} 个不同数据行。<template v-if="block.used">样本落在第 {{ block.first }}–{{ block.last }} 行，可能有间隔。</template></p>
        <p>仅与本段比较：<strong>{{ data.holdout_means[chosen]===null?'本段支持不足':f(data.synthetic-data.holdout_means[chosen]) }}</strong></p>
        <p>去掉本段，其他段的合成 − 留出：<strong>{{ data.dropped[chosen]===null?'不计算':f(data.dropped[chosen]) }}</strong></p>
      </article>
      <p class="s-chart-note">各段按留存窗数合并。窗均值与相邻步幅都沿用变量原单位；相邻是行序而非经过时间。四段的差值范围不是置信区间；不重叠也不保证统计独立。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载分段核对凭证 JSON</button>
      <p class="s-muted">凭证含当前变量、统计与所选段的摘要，不含原始观测。请审查后分享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed,ref} from 'vue'
import {exactBlockStress,stressFile,stressMeasures} from '../../utils/basicBlockStress.mjs'
const p=defineProps({evidence:Object,columns:Array,channel:Number,window:Number,stride:Number,split:Object,holdout:Number,synthetic:Number,jobId:String})
const chosen=ref(0), kind=ref('level')
const exact=computed(()=>exactBlockStress(p.evidence,p))
const data=computed(()=>exact.value?.measures?.[kind.value])
const block=computed(()=>exact.value?.blocks?.[chosen.value])
const file=computed(()=>stressFile(exact.value,kind.value,chosen.value,p.jobId))
const n=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const f=x=>x!==0&&(Math.abs(x)<.00001||Math.abs(x)>=1e8)?x.toExponential(4):n.format(x)
function download(){
 if(!file.value)return
 const url=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=url;a.download='shu-holdout-block-'+(chosen.value+1)+'.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>
<style scoped>
.bs-panel{margin-block:1rem;scroll-margin-top:16px}.bs-panel select,.bs-panel button{min-height:44px}
.bs-panels,.bs-quarters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.6rem}
.bs-panels div,.bs-detail{background:#edf5ef;border-radius:8px;padding:.65rem}
.bs-panels span,.bs-panels strong{display:block}.bs-panels strong{font-size:1.2rem;color:#1b543e}
.bs-quarters{list-style:none;padding:0}.bs-quarters button{width:100%;border:1px solid #c9dbcf;border-radius:7px;color:#163d2b;background:#f6f9f6}
.bs-quarters button[aria-pressed=true]{border-color:#1a6a4d;background:#dceee1;font-weight:700}
.bs-detail h3,.bs-detail p{margin:.4rem 0}.bs-panel p{overflow-wrap:anywhere}
</style>

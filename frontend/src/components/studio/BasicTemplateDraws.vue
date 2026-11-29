<template>
  <section id="quality-template-draws" class="s-panel draws-panel" tabindex="-1" aria-labelledby="draws-heading">
    <span class="s-eyebrow">TEMPLATE ORIGINALS</span><h2 id="draws-heading">实际抽中了多少训练模板？</h2>
    <p v-if="!summary" class="s-muted">{{ evidence?'抽样凭证与实验参数不符，不用合成模式反推模板。':'此历史实验未保存抽中的模板统计。' }}</p>
    <template v-else>
      <p>扰动前有放回抽样，最多可从 {{ summary.candidate.windows }} 个真实训练模板、{{ summary.candidate.distinct_rows }} 个不同训练行中取样。</p>
      <div class="draws-grid">
        <div><span>实际抽中的不同模板</span><strong>{{ summary.distinct_templates }} / {{ summary.candidate.windows }}</strong></div>
        <div><span>重复抽中 · 单模板最高</span><strong>{{ summary.reuse_draws }} · {{ summary.max_template_draws }} 次</strong></div>
        <div><span>实际覆盖的不同训练行</span><strong>{{ summary.drawn_distinct_rows }} / {{ summary.candidate.distinct_rows }}</strong></div>
        <div><span>抽取次数 × 窗口内步数</span><strong>{{ summary.selected_draws }} 次 · {{ summary.drawn_point_visits }} 行次</strong></div>
      </div>
      <p class="s-chart-note">抽中模板的低 / 中 / 高分类：{{ summary.mode_draws.join(' / ') }} 次。这是加扰动前的来源模式，不是生成后结果的模式；重复抽样与窗口重叠均不算新增真实证据。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载模板抽样凭证 JSON</button>
      <p class="s-muted">只包含实验、来源指纹和汇总；不包含逐次抽取、模板原始值或窗口身份。</p>
    </template>
  </section>
</template>
<script setup>
import {computed} from 'vue'
import {exactTemplateDraws,templateFile} from '../../utils/basicTemplateProvenance.mjs'
const p=defineProps({evidence:Object,window:Number,stride:Number,target:Number,requested:Number,trainCounts:Array,jobId:String,discoveryId:String})
const summary=computed(()=>exactTemplateDraws(p.evidence,p))
const file=computed(()=>templateFile(summary.value,p.jobId,p.discoveryId))
function download(){
 if(!file.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-template-draws.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.draws-panel{margin-block:1rem;scroll-margin-top:16px}.draws-panel button{min-height:44px}
.draws-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.65rem}
.draws-grid div{background:#eef6f0;border-radius:8px;padding:.75rem;min-width:0}
.draws-grid span,.draws-grid strong{display:block}.draws-grid strong{font-size:1.15rem}
</style>

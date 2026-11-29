<template>
  <section id="quality-window-phases" tabindex="-1" class="s-panel phase-panel" aria-labelledby="phase-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">WINDOW PHASES</span><h2 id="phase-heading">变化在窗口的哪个阶段失真？</h2></div>
      <label v-if="exact" class="s-inline-field">比较阶段<select v-model="phaseId">
        <option v-for="item in exact.phases" :key="item.id" :value="item.id">{{ phaseLabels[item.id] }}（第 {{ item.first_step }}–{{ item.last_step }} 步）</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence ? '记录与当前实验或变量不一致，未显示未经核实的分段值。' : '此实验未保存窗口阶段证据；不会根据少量预览曲线推断。' }}</p>
    <template v-else>
      <p>当前变量：<strong>{{ exact.variable }}</strong>。每个窗口先减去自己的首点，再求该阶段的平均变化；在同一批相对步上比较两组窗口。</p>
      <ul class="phase-map" aria-label="按阶段查看合成与留出中位数差">
        <li v-for="item in exact.phases" :key="item.id">
          <button type="button" :aria-pressed="phaseId===item.id" @click="phaseId=item.id">
            <strong>{{ phaseLabels[item.id] }}</strong><small v-if="item.holdout.windows>=4">中位差 {{ num(item.synthetic.median-item.holdout.median) }}</small><small v-else>留出不足 4 窗</small>
          </button>
        </li>
      </ul>
      <p class="s-chart-note">中位差 = 合成 − 留出（原单位）。只用于定位差异，不是统计显著性或合格阈值。</p>
      <div class="phase-grid" role="group" :aria-label="phaseLabels[selected.id]+'对比'">
        <article v-for="[name,side] in sides" :key="name" :aria-label="name">
          <h3>{{ name }}</h3>
          <p class="phase-median">{{ num(side.median) }} <small>变化中位数 · 原始单位</small></p>
          <dl><div><dt>中间 50% 窗口</dt><dd>{{ side.q1===null?'少于 4 窗，不展示':num(side.q1)+' 至 '+num(side.q3) }}</dd></div>
            <div><dt>下降 / 无变化 / 上升</dt><dd>{{ side.negative }} / {{ side.flat }} / {{ side.positive }} 窗</dd></div>
            <div><dt>有效窗口 / 行次</dt><dd>{{ side.windows }} 窗 / {{ side.point_visits }} 行次</dd></div></dl>
        </article>
      </div>
      <p class="s-chart-note">这一阶段的留出窗口共有 {{ selected.holdout.point_visits }} 行次，来自 {{ selected.holdout_distinct_rows }} 个不同数据行；同一行可进入多个窗口。两边没有按编号配对，短窗或少量样本不能代表稳定规律。相对步不是连续时间。</p>
      <button v-if="exportable" type="button" class="s-button" @click="download">下载此阶段证据 JSON</button>
      <p class="s-muted">下载仅包含当前实验、变量、来源指纹和本阶段汇总，不含原始观测；汇总和变量名也需审查后再分享。</p>
    </template>
  </section>
</template>

<script setup>
import {computed,ref} from 'vue'
import {exactWindowPhases,phaseLabels,windowPhaseFile} from '../../utils/basicWindowPhases.mjs'
const props=defineProps({evidence:Object, columns:Array, jobId:String, window:Number, stride:Number, holdout:Number, synthetic:Number, channel:Number})
const phaseId=ref('early')
const exact=computed(()=>exactWindowPhases(props.evidence,props))
const selected=computed(()=>exact.value?.phases.find(p=>p.id===phaseId.value)||exact.value?.phases[0])
const sides=computed(()=>[['留出窗口',selected.value.holdout],['合成窗口',selected.value.synthetic]])
const formatter=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const num=x=>x===null?'未记录':x!==0&&Math.abs(x)<0.001?x.toExponential(3):formatter.format(x)
const exportable=computed(()=>windowPhaseFile(exact.value,selected.value?.id,props.jobId))
function download(){
  if(!exportable.value)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(exportable.value,null,2)+'\n'],{type:'application/json'}))
  const link=document.createElement('a');link.href=url;link.download='shu-window-phase-'+selected.value.id+'.json'
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>

<style scoped>
.phase-panel{margin-block:1rem;scroll-margin-top:16px}
.phase-panel select{min-height:44px}
.phase-map{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:0;gap:.4rem;list-style:none}
.phase-map button{border:1px solid #cadcd0;border-radius:8px;width:100%;background:#fff;color:#143928;text-align:left;padding:.4rem .5rem;line-height:1.25;overflow-wrap:anywhere}
.phase-map button[aria-pressed=true]{border-color:#1b684c;background:#e2f1e7}
.phase-map small{display:block;margin:0}
.phase-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:.75rem;margin:.75rem 0}
article{padding:.8rem 1rem;min-width:0;background:#f1f6f2;border-radius:10px}
article h3{margin:0}.phase-median{font-size:clamp(1.15rem,4vw,1.7rem);font-weight:700;overflow-wrap:anywhere;margin:.4rem 0}
small{font-size:.75rem;font-weight:500;margin-left:.2rem;white-space:normal}
dl{margin:0;display:grid;gap:.35rem;font-size:.87rem}dl div{display:flex;flex-wrap:wrap;gap:.25rem 1rem;justify-content:space-between}
dd{margin:0;font-weight:600;overflow-wrap:anywhere}.phase-panel button{min-height:44px}.phase-panel p{overflow-wrap:anywhere}
</style>

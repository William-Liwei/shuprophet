<template>
  <section id="quality-empirical-w1" class="s-panel ew-panel" tabindex="-1" aria-labelledby="ew-title">
    <div class="s-section-heading"><div><span class="s-eyebrow">EXACT DISTRIBUTION DISTANCE</span><h2 id="ew-title">完整分布距离：不让稀有值从近似中消失</h2></div></div>
    <p v-if="!data" class="s-muted">{{ evidence?'报告计数或尺度不一致，不显示未核实的精确值。':'此旧实验没有精确分布距离；保留其原近似指标。' }}</p>
    <template v-else>
      <p><strong>{{ data.selected.variable }}</strong> · 经验 W1 是完整累计分布之间的面积，保留真实与合成各自的原单位。原有固定 128 分位近似另行保留。</p>
      <div class="ew-grid">
        <article><h3>精确 W1 · 原单位</h3><strong>{{ data.selected.native_below_float?'低于可表示范围':fmt(data.selected.native) }}</strong></article>
        <article><h3>精确标准化 W1</h3><strong>{{ data.selected.normalized===null?'不适用':fmt(data.selected.normalized) }}</strong>
          <p v-if="data.selected.normalization==='constant-holdout'">留出标准差为零，原单位距离仍有效。</p>
          <p v-else-if="data.selected.normalization==='unrepresentable-scale'">比例超出可表示范围，原单位仍可比较。</p>
          <p v-else-if="data.selected.normalization==='native-below-float'">原单位距离非常小，不报告为零。</p>
          <p v-else>以留出标准差 {{ fmt(data.selected.holdout_sd) }} 为分母。</p>
        </article>
        <article><h3>原 128 分位近似 · 标准化</h3><strong>{{ Number.isFinite(legacy)?fmt(legacy):'原报告未计算' }}</strong></article>
      </div>
      <p>精确标准化均值：<strong>{{ data.normalized_mean===null?'未计算':fmt(data.normalized_mean) }}</strong> · 纳入 {{ data.normalized_contributors }} / {{ data.variable_count }} 变量<template v-if="data.contributor_names.length">（{{ data.contributor_names.join('、') }}）</template>。不把不同的原单位混合求平均。</p>
      <h3>有多少值在另一侧的实际范围之外？</h3>
      <ul class="ew-counts">
        <li>留出低于 / 高于合成观测范围：<strong>{{ data.selected.holdout_below }} / {{ data.selected.holdout_above }}</strong>（共 {{ data.holdout_visits }} 行次）</li>
        <li>合成低于 / 高于留出观测范围：<strong>{{ data.selected.synthetic_below }} / {{ data.selected.synthetic_above }}</strong>（共 {{ data.synthetic_visits }} 行次）</li>
      </ul>
      <p class="s-chart-note">每侧按各自总行次计权，留出覆盖 {{ data.distinct_holdout_rows }} 个不同数据行，窗重叠会重复纳入。同值不算越界。越界计数只是这个样本中的描述，不等同于故障或隐私认证。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载所选变量距离 JSON</button>
      <p class="s-muted">仅包含汇总，不输出极值本身或原始观测。请审阅变量名和统计再分享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed} from 'vue'
import {exactEmpiricalW1,empiricalFile} from '../../utils/basicEmpiricalW1.mjs'
const p=defineProps({evidence:Object,columns:Array,channel:Number,window:Number,stride:Number,holdout:Number,synthetic:Number,jobId:String,legacy:Number})
const data=computed(()=>exactEmpiricalW1(p.evidence,p))
const file=computed(()=>empiricalFile(data.value,p.jobId))
const n=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:8})
const fmt=x=>x!==0&&(x<.00001||x>=1e8)?x.toExponential(5):n.format(x)
function download(){
 if(!file.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-exact-w1.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.ew-panel{margin-block:1rem;scroll-margin-top:16px}.ew-panel button{min-height:44px}
.ew-grid{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))}
.ew-grid article{padding:.7rem;background:#eef7f1;border-radius:8px;min-width:0}.ew-grid strong{font-size:1.3rem;color:#17563e}
.ew-grid h3,.ew-grid p{margin:.25rem 0}.ew-panel p,.ew-panel strong{overflow-wrap:anywhere}
</style>

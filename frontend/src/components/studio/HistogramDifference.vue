<template>
  <div class="difference-panel">
    <button type="button" class="s-button small" :aria-expanded="expanded" aria-controls="histogram-difference-content" @click="expanded=!expanded">定位分布差异</button>
    <div v-show="expanded" id="histogram-difference-content">
    <p v-if="model.status==='incomplete'" class="s-muted" role="status">本变量缺少 12 个完整的同位置分箱，不计算差值或差异量。</p>
    <p v-else-if="model.status==='mass-conflict'" class="s-muted" role="status">报告中至少一边的分箱总占比不是约 100%，不计算差值或差异量。</p>
    <template v-else>
      <p><strong>分箱差异量：{{ deltaLabel(model.totalVariation) }}%</strong>。约有这么多概率质量需要在本报告的分箱之间移动，才能与留出集匹配。</p>
      <ul class="difference-peaks">
        <li v-if="model.gain.length">合成占比最大偏多：中心 <code>{{ model.gain[0].label }}</code>，{{ deltaLabel(model.gain[0].delta,{signed:true}) }} 个百分点。</li>
        <li v-if="model.loss.length">合成占比最大偏少：中心 <code>{{ model.loss[0].label }}</code>，{{ deltaLabel(model.loss[0].delta,{signed:true}) }} 个百分点。</li>
        <li v-if="!model.gain.length&&!model.loss.length">报告分箱的占比相同，不表示原始分布完全相同。</li>
      </ul>
      <label class="s-field difference-filter">差值筛选
        <select v-model="filter"><option value="all">所有分箱（按中心）</option><option value="gain">只看合成偏多（差值最大在前）</option><option value="loss">只看合成偏少（差值最大在前）</option></select>
      </label>
      <p class="s-muted" role="status">显示 {{ rows.length }} / {{ model.rows.length }} 个分箱 · {{ model.gain.length }} 个偏多 · {{ model.loss.length }} 个偏少 · {{ model.unchanged }} 个持平</p>
      <table v-if="rows.length" class="difference-table">
        <caption>分箱占比与差值（合成 − 留出）</caption>
        <thead><tr><th scope="col">中心值</th><th scope="col">留出 %</th><th scope="col">合成 %</th><th scope="col">差值<br>百分点</th></tr></thead>
        <tbody><tr v-for="row in rows" :key="row.index"><th scope="row">{{ row.label }}</th><td>{{ deltaLabel(row.hold) }}</td><td>{{ deltaLabel(row.synth) }}</td>
          <td :class="{gain:row.delta>0,loss:row.delta<0}">{{ deltaLabel(row.delta,{signed:true}) }}</td></tr></tbody>
      </table>
      <p v-else class="s-muted">本报告没有这个方向的差异。</p>
      <p class="s-chart-note">按报告四舍五入的占比计算，并对舍入造成的极小总和误差作归一化；仅反映当前变量和当前分箱，不是原始值差异、检验显著性或隐私指标。</p>
    </template>
    </div>
  </div>
</template>
<script setup>
import { computed,ref,watch } from 'vue'
import { deltaLabel,histogramDifference } from '../../utils/histogramDifference.mjs'
const props=defineProps({ pair:Object,channel:Number })
const model=computed(()=>histogramDifference(props.pair)), filter=ref('all'), expanded=ref(false)
const rows=computed(()=>filter.value==='all'?model.value.rows:model.value[filter.value])
watch([()=>props.channel,()=>props.pair],()=>{filter.value='all'})
</script>
<style scoped>
.difference-panel{border-top:1px solid #d7e5de;padding:9px 0 0;margin-top:10px}
.difference-panel .s-button{font-weight:650}
.difference-panel > div{margin-top:8px}
.difference-peaks{padding-inline-start:18px}
.difference-panel code,.difference-table th,.difference-table td{overflow-wrap:anywhere}
.difference-filter{margin-top:10px}
.difference-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.difference-table caption{text-align:left;padding:4px 0;font-weight:600}
.difference-table th,.difference-table td{text-align:right;padding:6px 3px;border-bottom:1px solid #dce8e0}
.difference-table th:first-child{text-align:left}
.difference-table .gain{color:#126144}.difference-table .loss{color:#9a3726}
</style>

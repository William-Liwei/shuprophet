<template>
  <section class="s-panel forecast-evidence" aria-labelledby="forecast-title">
    <div class="s-section-heading">
      <div><span class="s-eyebrow">DOES THE DATA HELP?</span><h2 id="forecast-title">下游预测检查</h2></div>
      <span class="s-pill">{{ evidence.visible ? '报告中的 MAE' : '未评估或未记录' }}</span>
    </div>
    <template v-if="evidence.visible">
      <p class="s-muted">MAE 是平均绝对误差，越低越小。现有报告未核实预测器、步长与尺度是否一致，不假定这些值已经标准化，不用于跨实验排序。</p>
      <div class="s-table-wrap forecast-table">
        <table class="s-table">
          <caption>报告中的预测与参照误差</caption>
          <thead><tr><th scope="col">训练或参照方式</th><th scope="col">报告 MAE</th><th scope="col">用途</th></tr></thead>
          <tbody><tr v-for="row in evidence.rows" :key="row.key">
            <th scope="row">{{ row.label }}</th><td>{{ formatForecastValue(row.value) }}</td><td>{{ row.role }}</td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="evidence.paired" class="s-info-note forecast-difference">
        <p><strong>混合误差 − 真实数据误差：{{ signed(evidence.difference) }}。</strong>
          <template v-if="evidence.zeroBaseline">真实数据基线为 0，相对百分比不可算。</template>
          <template v-else-if="evidence.relativeChange!==null">按这两个报告值算术换算：{{ signed(evidence.relativeChange) }}%。</template>
          <template v-else>现有数字无法稳定计算相对百分比。</template>
          这只是同一报告里的数值差，不是预测收益证明。
        </p>
      </div>
    </template>
    <p v-else role="status">{{ basic
      ? '基础版没有运行下游预测，不把缺失值写成 0，也不以分布相似代替预测检验。'
      : '此报告没有可读的下游预测误差；分布相似不能代替预测检验。' }}</p>
    <p v-if="evidence.hasOnlyReportedRatio" class="forecast-limit" role="status">报告只留下变化百分比，缺少成对误差，无法核算；不采用该百分比。</p>
    <p v-else-if="evidence.ratioMismatch" class="forecast-limit" role="status">报告中的收益百分比与两项误差不一致（按 0.1 个百分点容差检查），未采用报告宣称的收益。</p>
    <p class="s-chart-note">要判断是否有可重复收益，应让模型、预测步长、评价尺度及留出范围一致，并使用新的测试数据确认；这不是置信区间或生产表现。</p>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import { forecastEvidence, formatForecastValue } from '../../utils/forecastEvidence.mjs'
const props=defineProps({ utility:Object, basic:Boolean })
const evidence=computed(()=>forecastEvidence(props.utility))
const signed=value=>(value>0?'+':'')+formatForecastValue(value)
</script>
<style scoped>
.forecast-evidence{margin-top:16px;min-width:0}
.forecast-table caption{font-weight:650;text-align:start;padding:8px}
.forecast-table td,.forecast-table th{padding:9px}
.forecast-difference{margin-top:12px}
.forecast-difference p{margin:0}
.forecast-limit{color:#725719;font-weight:600}
</style>

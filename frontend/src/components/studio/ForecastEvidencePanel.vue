<template>
  <section class="s-panel forecast-evidence" aria-labelledby="forecast-title">
    <div class="s-section-heading">
      <div><span class="s-eyebrow">DOES THE DATA HELP?</span><h2 id="forecast-title">下游预测检查</h2></div>
      <span class="s-pill">{{ probe ? (probe.status==='measured' ? '同一留出段 · 一步预测' : '留出样本不足') : evidence.visible ? '报告中的 MAE' : '未评估或未记录' }}</span>
    </div>
    <template v-if="probe">
      <label v-if="columns?.length>1" class="s-inline-field">预测试验变量<select :value="channel" @change="$emit('pick-channel',$event.target.value)">
        <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.name }}</option>
      </select></label>
      <p class="s-muted">变量：<strong>{{ probe.variable }}</strong>。同一批独立留出记录，预测下一次观测值；误差使用该变量原单位。固定线性模型，不代表生产表现。</p>
      <p class="s-muted">真实训练 {{ probe.real_pairs.toLocaleString() }} 对；合成训练 {{ probe.synthetic_pairs.toLocaleString() }} 对；真实留出 {{ probe.holdout_pairs.toLocaleString() }} 对。真实重叠窗口去重，不跨窗口或缺口拼接。</p>
      <p v-if="probe.status!=='measured'" role="status">至少需要 16 对独立留出观测；本次不报告预测误差。</p>
      <template v-else>
        <div class="s-table-wrap forecast-table">
          <table class="s-table"><caption>每种方法使用同一批留出记录</caption>
            <thead><tr><th scope="col">方法</th><th scope="col">MAE</th><th scope="col">RMSE</th></tr></thead>
            <tbody><tr v-for="row in probe.rows" :key="row.key"><th scope="row">{{ row.label }}</th>
              <td>{{ row.metric ? showProbeError(row.metric.mae) : '未评估' }}</td>
              <td>{{ row.metric ? showProbeError(row.metric.rmse) : '未评估' }}</td></tr></tbody>
          </table>
        </div>
        <p class="s-chart-note">误差越低越好；RMSE 对较大误差更敏感。变量恒定、训练不足或无法稳定计算时不填零。</p>
        <p v-if="probe.paired" class="s-info-note">混合训练相对仅真实训练：误差更小 {{ probe.paired.lower }} 对，持平 {{ probe.paired.tied }} 对，更大 {{ probe.paired.higher }} 对。相邻对并非独立试验，这不是显著性检验。</p>
      </template>
    </template>
    <template v-else-if="evidence.visible">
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
import { basicForecastRows, showProbeError } from '../../utils/basicForecastProbe.mjs'
const props=defineProps({ utility:Object, basic:Boolean, basicProbe:Object, channel:Number, columns:Array })
defineEmits(['pick-channel'])
const probe=computed(()=> {
  const row=basicForecastRows(props.basicProbe,props.channel,props.basic)
  return row && props.columns?.some(c=>c.index===props.channel && c.name===row.variable) ? row : null
})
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

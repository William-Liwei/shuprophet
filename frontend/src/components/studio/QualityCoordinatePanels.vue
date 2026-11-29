<template>
  <div class="s-two-col coordinate-grid" aria-label="当前变量的质量证据">
    <section class="s-panel" aria-labelledby="coordinate-hist-title">
      <h3 id="coordinate-hist-title">数值分布</h3>
      <p v-if="basic" class="s-muted variable-score">本变量标准化 Wasserstein <strong>{{ diagnostics.wasserstein === null ? '未计算或未记录' : shownNumber(diagnostics.wasserstein) }}</strong>。上方均值不代表此变量。</p>
      <StudioChart v-if="histogram" :option="histogram" :height="240" accessible-name="数值分布：留出集与合成数据" :axis-label="basic ? '原始值分箱中心' : '分箱中心'" />
      <p v-else class="s-muted" role="status">{{ diagnostics.histogram.reason }}</p>
      <p class="s-chart-note">纵轴为分箱频数占比（0–1）。<span v-if="histogram">双方均有效：{{ diagnostics.histogram.paired }} / {{ diagnostics.histogram.total }} 个分箱。</span></p>
      <HistogramDifference v-if="basic" :pair="diagnostics.histogram" :channel="channel" />
    </section>
    <section class="s-panel" aria-labelledby="coordinate-acf-title">
      <h3 id="coordinate-acf-title">时间依赖</h3>
      <StudioChart v-if="acf" :option="acf" :height="240" accessible-name="时间依赖：留出集与合成数据" axis-label="滞后采样点数" />
      <p v-else class="s-muted" role="status">{{ diagnostics.acf.reason }}</p>
      <p class="s-chart-note">横轴是滞后点数，纵轴为自相关系数（−1 至 1）。<span v-if="acf">双方均有效：{{ diagnostics.acf.paired }} / {{ diagnostics.acf.total }} 个滞后。</span></p>
    </section>
    <section class="s-panel coordinate-wide" aria-labelledby="coordinate-freq-title">
      <h3 id="coordinate-freq-title">频谱结构</h3>
      <StudioChart v-if="spectrum" :option="spectrum" :height="240" accessible-name="频谱结构：留出集与合成数据" :axis-label="spectralAxis" />
      <p v-else class="s-muted" role="status">{{ diagnostics.spectrum.reason }}</p>
      <p class="s-chart-note">
        <template v-if="diagnostics.sampledFrequency">横轴为每采样点的周期数，不是 Hz；不使用未验证的真实时间间隔。</template>
        <template v-else>频率物理单位未声明；只显示报告中的频率位置序号。</template>
        <span v-if="basic"> 纵轴为归一化功率占比（0–1）。</span>
        <span v-if="spectrum"> 双方均有效：{{ diagnostics.spectrum.paired }} / {{ diagnostics.spectrum.total }} 个位置。</span>
      </p>
    </section>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import HistogramDifference from './HistogramDifference.vue'
import StudioChart from './StudioChart.vue'
import { lines } from './chartOptions'
import { qualityCoordinates } from '../../utils/qualityCoordinates.mjs'
const props=defineProps({ evaluation:Object, channel:Number, basic:Boolean, windowLength:Number })
const diagnostics=computed(()=>qualityCoordinates(props.evaluation,props.channel,props))
const shownNumber=value=>value===0?'0':value.toPrecision(6).replace(/(\.[0-9]*?[1-9])0+(?=e|$)|\.0+(?=e|$)/,'$1')
function chart(pair,unit,min,max) {
  if (!pair.paired) return null
  const result=lines([{name:'源数据留出集',data:pair.real},{name:'合成数据',data:pair.synthetic,lineStyle:{type:'dashed',width:2}}],pair.labels)
  return {...result,grid:{...result.grid,top:46},yAxis:{...result.yAxis,name:unit,min,max}}
}
const histogram=computed(()=>chart(diagnostics.value.histogram,'频率占比',0,1))
const acf=computed(()=>chart(diagnostics.value.acf,'自相关系数',-1,1))
const spectrum=computed(()=>chart(diagnostics.value.spectrum,props.basic?'功率占比':'报告值',0,undefined))
const spectralAxis=computed(()=>diagnostics.value.sampledFrequency?'频率（周期/采样点）':'频率位置序号')
</script>
<style scoped>
.coordinate-wide{grid-column:1/-1}
.variable-score{margin:0 0 4px}
.variable-score strong{font-variant-numeric:tabular-nums}
</style>

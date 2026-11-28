<template>
  <section class="s-panel mode-coverage" aria-labelledby="mode-coverage-heading">
    <h3 id="mode-coverage-heading">模式覆盖</h3>
    <p class="s-muted">计数与占比都按对应的训练、留出或生成窗口侧解读。覆盖训练模式不证明捕获了未知工况。</p>
    <template v-if="data.rows.length">
      <div v-if="directed" class="s-info-note mode-target">
        <p v-if="data.targetRow"><strong>定向目标：{{ data.targetRow.label }}。</strong>
          <template v-if="data.targetRow.cells.synthetic.count!==null">
            生成结果有 {{ number(data.targetRow.cells.synthetic.count) }} 个窗口被归到此目标
            <template v-if="data.targetRow.cells.synthetic.share!==null">（占 {{ percent(data.targetRow.cells.synthetic.share) }}）</template>。
          </template>
          <template v-else>报告未提供该目标的生成计数。</template>
          生成目标与评估时的实际归类不是一回事。
        </p>
        <p v-else>本实验是定向生成，但现有报告无法把计数位置核对为目标 ID；不推测命中数。</p>
      </div>
      <p v-if="data.computed" class="s-muted">按完整分组计数可核对：生成覆盖 {{ data.computed.seen }} / {{ data.computed.eligible }} 个非空训练模式。</p>
      <StudioChart v-if="chart" :option="chart" :height="240" accessible-name="模式覆盖占比：留出集与合成数据" axis-label="训练模式或报告位置" />
      <p v-else class="s-muted" role="status">留出和生成两侧未提供完整非零分母，图表不把空值当作 0。</p>
      <div class="s-table-wrap mode-counts">
        <table class="s-table">
          <caption>逐模式窗口数与各自占比</caption>
          <thead><tr><th scope="col">{{ data.mapping ? '模式' : '报告位置（不等于模式 ID）' }}</th><th scope="col">训练</th><th scope="col">留出</th><th scope="col">生成</th></tr></thead>
          <tbody>
            <tr v-for="row in data.rows" :key="row.key" :class="{ 'mode-target-row': row.key===data.targetRow?.key }">
              <th scope="row">{{ row.label }}<small v-if="row.key===data.targetRow?.key">所选目标</small><small v-if="row.novel">训练计数为 0</small></th>
              <td v-for="side in sides" :key="side">{{ displayCount(row.cells[side].count, number) }}<small>{{ row.cells[side].share===null ? '占比不可算' : percent(row.cells[side].share) }}</small></td>
            </tr>
          </tbody>
          <tfoot><tr><th scope="row">报告合计</th><td v-for="side in sides" :key="side">{{ displayCount(data.totals[side], number) }}</td></tr></tfoot>
        </table>
      </div>
      <ul v-if="data.notices.length" class="mode-notices" aria-label="覆盖证据需要核对的事项"><li v-for="notice in data.notices" :key="notice">{{ notice }}</li></ul>
    </template>
    <p v-else class="s-muted" role="status">本实验未提供可读的逐模式计数。</p>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import StudioChart from './StudioChart.vue'
import { base, number, percent } from './chartOptions'
import { displayCount } from './experimentEvidence.mjs'
import { coverageDiagnostic } from '../../utils/coverageDiagnostic.mjs'
const props=defineProps({evidence:Object,basic:Boolean,target:Number,clusters:Array,train:Number,holdout:Number,synthetic:Number})
const sides=['train','holdout','synthetic']
const data=computed(()=>coverageDiagnostic(props.evidence,props))
const directed=computed(()=>Number.isSafeInteger(props.target)&&props.target>=0)
const chart=computed(()=>{
 const result=data.value
 if (!result.rows.length || !(result.totals.holdout>0&&result.totals.synthetic>0)) return null
 const labels=result.rows.map(row=>row.id===null?row.label:`ID ${row.id}`)
 const series=(side,name)=>({name,type:'bar',barMaxWidth:24,data:result.rows.map(row=>+(row.cells[side].share*100).toFixed(4))})
 return {...base,xAxis:{...base.xAxis,boundaryGap:true,data:labels},yAxis:{...base.yAxis,name:'各侧占比 %',min:0,max:100},
  series:[series('holdout','源数据留出集'),series('synthetic','合成数据')]}
})
</script>
<style scoped>
.mode-coverage{min-width:0;margin-top:16px}
.mode-counts caption{font-weight:650;text-align:start;padding:10px}
.mode-counts th,.mode-counts td{padding:9px}
.mode-counts th small,.mode-counts td small{display:block;color:#526e5a;margin-top:4px}
.mode-counts .mode-target-row{background:#eafaed}
.mode-target{margin:9px 0}
.mode-target p{margin:0}
.mode-notices{color:#725719;margin:10px 0 0;padding-inline-start:22px}
</style>

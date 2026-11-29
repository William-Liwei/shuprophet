<template>
  <section class="template-supply" aria-labelledby="template-supply-title">
    <h3 id="template-supply-title">这份配方能从多少不同训练行取样？</h3>
    <p v-if="!pool" class="s-muted">此来源尚无可核对的候选范围。不用训练窗口数猜测不同行数。</p>
    <template v-else>
      <p>当前目标 <strong>{{ pool.selected.windows }} 个模板 / {{ pool.selected.distinct_rows }} 个不同训练行</strong>；整体可用 {{ pool.global.windows }} 个模板 / {{ pool.global.distinct_rows }} 个不同训练行。</p>
      <p>目标内窗口总计 {{ pool.selected.point_visits }} 行次；同一训练行可能在相邻窗重复。</p>
      <p v-if="expected!==null">按请求抽取 {{ count }} 次，预计至少被抽中一次的模板数（期望）：<strong>{{ estimate }}</strong>。</p>
      <p class="s-muted">估计仅基于有放回均匀抽样，不消耗任务，也不保证实际抽中数；一个接近的模板不是一份新增真实观测。</p>
    </template>
  </section>
</template>
<script setup>
import {computed} from 'vue'
import {templateSupply,expectedTemplates} from '../../utils/basicTemplateProvenance.mjs'
const p=defineProps({source:Object,target:String,count:[Number,String]})
const pool=computed(()=>templateSupply(p.source?.result?.template_supply,p.source,p.target))
const expected=computed(()=>expectedTemplates(pool.value?.selected.windows,p.count))
const f=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2})
const estimate=computed(()=>expected.value===null?'':f.format(expected.value))
</script>
<style scoped>
.template-supply{border:1px solid #d3e3d6;background:#f1f7f2;border-radius:9px;padding:.75rem;margin:.75rem 0;font-size:.9rem}
h3{margin:0}p{margin:.4rem 0}
</style>

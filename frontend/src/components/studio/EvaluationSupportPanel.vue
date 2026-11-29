<template>
  <section aria-labelledby="support-heading" class="s-panel support-panel">
    <div class="s-section-heading"><div><span class="s-eyebrow">EVALUATION SAMPLE SUPPORT</span><h2 id="support-heading">窗口数背后，有多少源数据？</h2></div></div>
    <p v-if="support.status==='unknown'" class="s-muted">这份报告未确认基础版切窗方法；不推算窗口重叠、截断或参与行数。</p>
    <p v-else-if="support.status==='incomplete'" class="s-muted">这份旧记录缺少切分行数、变量或原始窗口配置；不会用当前数据或其他实验推算。</p>
    <p v-else-if="support.status==='conflicting'" class="s-muted">本次记录的切分、窗口计数或来源配置不一致；不展示推算值。请核对原实验。</p>
    <template v-else>
      <p class="s-muted">按这次归档的切分与配方核对：窗口 {{ support.window }} 步 · 步长 {{ support.stride }} 步。训练与留出的原始行不相交，同一个分片内仍可能重复使用同一行。</p>
      <div class="support-splits">
        <article v-for="block in blocks" :key="block.title" :aria-label="block.title">
          <div><h3>{{ block.title }}</h3><strong>{{ fmt(block.stats.uniqueRows) }} / {{ fmt(block.stats.rows) }} 行参与</strong></div>
          <div class="support-rail" aria-hidden="true">
            <span :style="{ width: block.stats.uniqueRows/block.stats.rows*100+'%' }"></span>
            <span :style="{ width: block.stats.gapRows/block.stats.rows*100+'%' }"></span>
          </div>
          <dl>
            <dt>使用 / 可切窗口</dt><dd>{{ fmt(block.stats.windows) }} / {{ fmt(block.stats.possible) }}</dd>
            <dt>重复使用的行次</dt><dd>{{ fmt(block.stats.repeatedPositions) }}</dd>
            <dt>窗口之间未使用</dt><dd>{{ fmt(block.stats.gapRows) }} 行</dd>
            <dt>末尾未使用</dt><dd>{{ fmt(block.stats.tailRows) }} 行</dd>
          </dl>
          <p v-if="block.stats.capSkippedWindows" class="s-chart-note">受每段 180 窗口上限限制，未使用后续 {{ fmt(block.stats.capSkippedWindows) }} 个原本可切窗口。</p>
        </article>
      </div>
      <p class="s-chart-note">进度条展示参与行、窗口间空档与末尾未使用行的占比，不代表这些行在时间轴上的位置。「行次」按窗口计，同一源数据行在多个窗口中使用会重复计入。行次不是独立样本数；此处不估算有效独立样本量或置信区间。</p>
      <details>
        <summary>查看各指标使用的样本与变量</summary>
        <p v-if="support.synthetic">数值分布按每个变量汇总留出的 {{ fmt(support.holdout.windowPositions) }} 行次与合成的 {{ fmt(support.synthetic.windowPositions) }} 行次（{{ fmt(support.synthetic.windows) }} 个合成窗口）。这不是逐个窗口配对。</p>
        <p v-else>这条记录的采样统计不完整或与请求数不符，不推算合成侧行次。</p>
        <div class="support-metrics" role="list" aria-label="各变量的指标证据">
          <article v-for="col in support.columns" :key="col.index" role="listitem">
            <strong>{{ col.name }}</strong>
            <dl><dt>数值分布直方图</dt><dd>{{ col.histogram ? '双方完整' : '缺少完整配对' }}</dd>
              <dt>标准化分布距离</dt><dd>{{ col.distance ? '已记录' : '无可用值' }}</dd>
              <dt>自相关曲线</dt><dd>{{ col.acf ? '双方完整' : '缺少完整配对' }}</dd>
              <dt>频谱曲线</dt><dd>{{ col.spectrum ? '双方完整' : '缺少完整配对' }}</dd></dl>
          </article>
        </div>
        <p v-for="issue in issues" :key="issue.name" class="s-chart-note">{{ issue.name }}：{{ issue.text }}</p>
        <p class="s-chart-note">标准化分布距离需要留出侧足够波动；自相关与频谱会跳过缺少波动的窗口。本报告未记录逐变量跳过数，不用总窗口数冒充参与这些指标的窗口数。</p>
      </details>
    </template>
  </section>
</template>
<script setup>
import { computed } from 'vue'
const props=defineProps({support:{type:Object,required:true}})
const fmt=n=>n.toLocaleString('zh-CN')
const blocks=computed(()=>[{title:'训练段',stats:props.support.train},{title:'留出段',stats:props.support.holdout}])
const issues=computed(()=>Object.entries(props.support.summaries ?? {}).flatMap(([key,status])=>{
  const name={distance:'平均分布距离',acf:'时间依赖差异',spectrum:'频谱差异'}[key]
  return status==='summary-only' ? [{name,text:'有汇总，但当前记录没有对应的完整变量证据。'}]
    : status==='inconsistent' ? [{name,text:'有变量证据，但缺少汇总；不补算汇总。'}] : []
}))
</script>
<style scoped>
.support-panel h2{margin:0}
.support-splits,.support-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.support-panel article{border:1px solid #d7e5de;border-radius:9px;padding:10px;min-width:0;overflow-wrap:anywhere}
.support-panel article h3{margin:0 0 3px}
.support-panel article dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;margin:0}
.support-panel article dd{margin:0;text-align:right;font-weight:600}
.support-rail{display:flex;height:9px;border-radius:5px;background:#e5ebe6;overflow:hidden;margin:9px 0}
.support-rail span:first-child{background:#217256}
.support-rail span:nth-child(2){background:repeating-linear-gradient(45deg,#a58748 0 2px,#f2e6ca 2px 5px)}
.support-panel details{margin-top:12px;border-top:1px solid #d7e5de;padding-top:9px}
.support-panel summary{cursor:pointer;font-weight:600}
@media(max-width:560px){.support-splits,.support-metrics{grid-template-columns:1fr}}
</style>

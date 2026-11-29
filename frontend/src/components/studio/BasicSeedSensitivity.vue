<template>
  <details v-if="study" class="seed-study">
    <summary>只改随机种子，结果变化多少？</summary>
    <section aria-labelledby="seed-study-heading">
      <h3 id="seed-study-heading">基础版 · 种子敏感度</h3>
      <p>只比较当前工作区可见的已完成实验。固定同一结构实验、留出范围、变量顺序、目标、窗口数和扰动幅度，不提交新任务。</p>
      <dl class="seed-recipe">
        <div><dt>结构实验</dt><dd><RouterLink :to="{name:'experiments',query:{job:study.fixed.discovery_id}}"><code>{{ study.fixed.discovery_id }}</code></RouterLink></dd></div>
        <div><dt>分析变量</dt><dd>{{ study.columns.join(' → ') }}</dd></div>
        <div><dt>目标／请求窗口</dt><dd>{{ study.fixed.target===null ? '整体分布' : '模式 '+study.fixed.target }} · {{ study.fixed.count }} 窗</dd></div>
        <div><dt>扰动／窗口步长</dt><dd>{{ display(study.fixed.strength) }} · {{ study.fixed.window }} / {{ study.fixed.stride }}</dd></div>
        <div><dt>共同留出数据</dt><dd>{{ study.fixed.holdout_rows }} 行 · {{ study.fixed.holdout_windows }} 窗</dd></div>
      </dl>
      <p role="status">
        <strong>{{ study.eligible }} 个可比较的不同种子</strong>。合并 {{ study.equalRepeats }} 条指标一致的同种子重复记录；排除 {{ study.conflicts }} 个有冲突的种子、{{ study.excluded }} 条同源但设置不同或证据不足的记录。
      </p>
      <p v-if="study.eligible < 2">至少有两个不同种子才显示变化范围。可从实验详情「从记录复跑」仅更改种子，再回来检查。</p>
      <div v-else class="seed-metrics">
        <article v-for="metric in study.summaries" :key="metric.id">
          <h4>{{ metric.label }}</h4>
          <p>可用 {{ metric.support }} / {{ study.eligible }} 个种子</p>
          <template v-if="metric.span!==null">
            <p><strong>{{ display(metric.minimum) }} 至 {{ display(metric.maximum) }}</strong></p>
            <p>差幅 {{ display(metric.span) }}<span v-if="metric.span===0"> · 此项有效值相同</span><span v-else> · 两端种子 {{ metric.lowSeed }} / {{ metric.highSeed }}</span></p>
          </template>
          <p v-else>{{ metric.support===1 ? '仅一份有效值，不计算差幅。' : '没有记录有效值，不补零。' }}</p>
        </article>
      </div>
      <details class="seed-records">
        <summary>查看每个种子的记录和确切报告</summary>
        <ul>
          <li v-for="row in study.seeds" :key="row.seed">
            <strong>种子 {{ row.seed }}</strong> <span v-if="row.seed===study.anchorSeed">（当前种子）</span>
            <p v-if="row.conflict">同一种子记录的指标或缺失项不一致，整组不纳入差幅。</p>
            <p v-else>{{ metricValues(row) }}</p>
            <ul class="seed-links">
              <li v-for="id in row.records" :key="id"><RouterLink :to="{path:'/evaluate',query:{job:id}}">查看报告 <code>{{ id }}</code></RouterLink></li>
            </ul>
          </li>
        </ul>
      </details>
      <p class="s-muted">差幅只描述已查看的这些种子，不是统计显著性、未来稳定性或产品审批。导出仅含实验编号、固定参数和汇总指标，不含数据集名称、列名、观察值或令牌；分享前请确认允许公开内部编号。</p>
      <button v-if="study.eligible >= 2" type="button" class="s-button small" @click="download">下载种子敏感度 JSON</button>
    </section>
  </details>
</template>

<script setup>
import { computed } from 'vue'
import { basicSeedSensitivity, portableSeedSensitivity } from '../../utils/basicSeedSensitivity.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'

const props = defineProps({ anchor:Object, jobs:Array })
const study = computed(()=>basicSeedSensitivity(props.anchor,props.jobs))
function display(value) {
  if (value===null) return '未提供'
  if (value === 0) return '0'
  return String(Number(value.toPrecision(8)))
}
const metricValues = row => study.value.summaries.map(m=>m.label+' '+display(row.values[m.id])).join(' · ')
function download() {
  const data=portableSeedSensitivity(props.anchor,props.jobs)
  if (!data) return
  const id=data.anchor.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,64)
  saveDownload(new Blob([JSON.stringify(data,null,2)+'\n'],{ type:'application/json' }), 'shuprophet-'+id+'-seeds.json')
}
</script>

<style scoped>
.seed-study { margin-block: .8rem; border: 1px solid #d7e5dc; border-radius: 10px; padding: .75rem .9rem; background:#f7fbf8; }
summary { cursor:pointer; font-weight:650; }
h3 { margin-top: .85rem; }
.seed-recipe, .seed-metrics { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr)); gap:.65rem; }
.seed-recipe { grid-template-columns:repeat(auto-fit,minmax(min(100%,125px),1fr)); }
.seed-recipe div, .seed-metrics article { min-width:0; background:#eef5ef; padding:.65rem .75rem; border-radius:8px; }
.seed-recipe dt { color:#415950; font-size:.9rem; }
.seed-recipe dd { margin: .18rem 0 0; overflow-wrap:anywhere; }
.seed-metrics p { margin:.32em 0; }
.seed-metrics h4 { margin:.25em 0; }
.seed-records { margin-top:1rem; }
.seed-records ul { padding-inline-start:1.2rem; }
.seed-records li { overflow-wrap:anywhere; margin-bottom:.15rem; }
.seed-records p { margin:.15rem 0; }
.seed-links { margin-bottom:.5rem; }
.seed-links a { text-decoration:underline; text-underline-offset:3px; }
</style>

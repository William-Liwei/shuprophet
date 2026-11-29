<template>
  <section class="s-panel pair-panel" aria-labelledby="basic-pairwise-heading">
    <span class="s-eyebrow">PAIRWISE STRUCTURE</span>
    <h2 id="basic-pairwise-heading">两种信号是否仍然一起变化？</h2>
    <p v-if="!evidence" class="s-muted">此记录没有存储双变量检查。不会用单变量指标推断关系。</p>
    <p v-else-if="single" class="s-muted">本实验只有一个变量，无法评估两变量之间的相关。</p>
    <p v-else-if="!measured" class="s-muted">此记录的双变量证据不完整或与变量不一致，未显示推测值。</p>
    <template v-else>
      <p><strong>{{ evidence.columns.join(' × ') }}</strong> · 对每个窗口的同一步计算 Pearson，再比较两边分布。</p>
      <div class="pair-grid">
        <article v-for="[title,side] in sides" :key="title" :aria-label="title">
          <h3>{{ title }}</h3>
          <p>有效 {{ side.valid }} / {{ side.total }} 窗；含恒定信号而跳过 {{ side.constant }} 窗。</p>
          <p v-if="!side.valid">没有可计算的相关数据，不等于相关为零。</p>
          <p v-else>中位数 <strong>{{ exact(side.median) }}</strong> · 四分位范围 {{ side.q1===null ? '至少需要 4 个有效窗口' : exact(side.q1)+' 至 '+exact(side.q3) }}</p>
          <ul v-if="side.valid" :aria-label="title+'相关分布'">
            <li v-for="(label,i) in binLabels" :key="label">
              <span>{{ label }}</span><meter min="0" :max="side.valid" :value="side.bins[i]" :aria-label="label+'窗口数量'"></meter><strong>{{ side.bins[i] }}</strong>
            </li>
          </ul>
        </article>
      </div>
      <p class="s-chart-note">两边窗口数可不同，未按编号配对。相关只描述线性同动，不是因果、预测效用或通过标准。导出不含原始留出曲线。</p>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
const p=defineProps({ evidence:Object, columns:Array })
const count=n=>Number.isSafeInteger(n)&&n>=0
const r=n=>Number.isFinite(n)&&n>=-1&&n<=1
const exact=n=>n===0?'0':String(n)
const method=()=>p.evidence?.method==='same-step-window-pearson-v1'
const single=computed(()=>method()&&p.evidence.status==='single-channel'&&p.columns?.length===1)
const valid=x=>x&&count(x.total)&&count(x.valid)&&count(x.constant)&&x.total===x.valid+x.constant
 && Array.isArray(x.bins)&&x.bins.length===5&&x.bins.every(count)&&x.bins.reduce((a,b)=>a+b,0)===x.valid
 && (x.valid?r(x.median):x.median===null)
 && (x.valid>=4?r(x.q1)&&r(x.q3)&&x.q1<=x.median&&x.median<=x.q3:x.q1===null&&x.q3===null)
const measured=computed(()=>method()&&p.evidence.status==='measured'&&p.columns?.length===2
 && Array.isArray(p.evidence.columns)&&p.evidence.columns.length===2
 && p.evidence.columns.every((n,i)=>n===p.columns[i])
 && Array.isArray(p.evidence.cuts)&&p.evidence.cuts.join(',')==='-0.6,-0.2,0.2,0.6'
 && valid(p.evidence.holdout)&&valid(p.evidence.synthetic))
const sides=computed(()=>[['留出窗口',p.evidence?.holdout],['合成窗口',p.evidence?.synthetic]])
const binLabels=['−1 至 <−0.6','−0.6 至 <−0.2','−0.2 至 <0.2','0.2 至 <0.6','0.6 至 1']
</script>

<style scoped>
.pair-panel { margin-block: 1rem; }
.pair-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr)); gap:1rem; }
article { background:#f4f8f5; padding:.8rem; border-radius:8px; min-width:0; }
ul { list-style:none; padding:0; margin:0; }
li { display:grid; grid-template-columns:6.6rem minmax(2rem,1fr) 1.75rem; gap:.35rem; align-items:center; font-variant-numeric:tabular-nums; }
li strong { text-align:right; }
meter { width:100%; accent-color:#278369; }
</style>

<template>
  <section id="quality-near-copy" class="s-panel near-panel" tabindex="-1" aria-labelledby="near-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">TRAINING PROXIMITY</span>
      <h2 id="near-heading">没有完全重复，就离训练数据够远吗？</h2></div>
      <label v-if="exact?.status==='measured'" class="s-inline-field">距离上限<select v-model.number="band">
        <option :value="0">≤ 0.01</option><option :value="1">≤ 0.05</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'记录与运行配置不一致，不显示未核实的距离。':'此历史实验未保存近邻统计；不从预览或完全重复率推算。' }}</p>
    <template v-else>
      <p>用 {{ exact.calibration_rows }} 个不同训练行的尺度，在同一步寻找 {{ exact.train_windows }} 个已分析训练窗中的最近窗。留出是同协议的参考，不与合成窗口配对。</p>
      <p v-if="exact.unscaled_columns.length" class="s-chart-note">没有可用训练尺度的变量不计入距离：{{ exact.unscaled_columns.join('、') }}。四位小数完全重合仍检查全部变量。</p>
      <p v-if="exact.status!=='measured'" class="s-muted">所选变量全部没有可用训练尺度，距离不可计算，不显示为零。</p>
      <template v-else>
        <p>距离使用 {{ exact.scaled_columns.join('、') }} 的原值，以训练标准差换算。例：<strong>0.01</strong> 表示每个坐标的均方根差约为训练标准差的 1%。</p>
        <div class="near-grid">
          <article v-for="[label,row] in sides" :key="label" :aria-label="label">
            <h3>{{ label }}</h3>
            <p>距离 ≤ {{ exact.thresholds[band] }} · <strong class="near-value">{{ row.within[band] }} / {{ row.probed }} 窗</strong></p>
            <dl>
              <div><dt>其中近似但不完全重合</dt><dd>{{ row.within_not_exact[band] }} 窗</dd></div>
              <div><dt>全部抽样窗的四位小数完全重合</dt><dd>{{ row.round_exact }} / {{ row.probed }} 窗</dd></div>
              <div><dt>最近距离中位（RMS）</dt><dd>{{ row.median_censored?'≥':'' }}{{ num(row.median_rms) }}</dd></div>
              <div><dt>覆盖 / 到达距离上界</dt><dd>{{ row.probed }} / {{ row.available }} 窗；{{ row.capped }} 窗 ≥ {{ exact.ceiling }}</dd></div>
            </dl>
          </article>
        </div>
        <p class="s-chart-note">每侧最多等距取 {{ exact.probe_limit }} 个可用窗口（含首、末），不外推到未检测窗口。距离 ≥ {{ exact.ceiling }} 记为下界；周期或相似工况也会带来近邻。阈值只便于横向比较，不是通过标准。不能证明隐私或安全发布。</p>
        <button v-if="file" type="button" class="s-button" @click="download">下载近邻汇总 JSON</button>
        <p class="s-muted">凭证涵盖两档阈值，不列出原始观测、最近邻身份或逐窗距离；汇总和变量名也需审阅后再共享。</p>
      </template>
    </template>
  </section>
</template>

<script setup>
import {computed,ref} from 'vue'
import {exactNearCopy,nearCopyFile} from '../../utils/basicNearCopy.mjs'
const p=defineProps({evidence:Object,jobId:String,columns:Array,window:Number,stride:Number,train:Number,holdout:Number,synthetic:Number})
const band=ref(0)
const exact=computed(()=>exactNearCopy(p.evidence,p))
const sides=computed(()=>[['留出窗口',exact.value.holdout],['合成窗口',exact.value.synthetic]])
const file=computed(()=>nearCopyFile(exact.value,p.jobId))
const f=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const num=n=>n!==0&&n<.00001?n.toExponential(4):f.format(n)
function download(){
 if(!file.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-near-training.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.near-panel{margin-block:1rem;scroll-margin-top:16px}.near-panel select,.near-panel button{min-height:44px}
.near-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:.75rem}
article{background:#f1f7f3;border-radius:10px;padding:.85rem;min-width:0}article h3{margin:0}
.near-value{font-size:clamp(1.15rem,5vw,1.75rem);color:#18523d}
dl{margin:0;display:grid;gap:.35rem;font-size:.875rem}dl div{display:flex;justify-content:space-between;gap:.2rem .65rem;flex-wrap:wrap}
dd{margin:0;font-weight:700}.near-panel p{overflow-wrap:anywhere}
</style>

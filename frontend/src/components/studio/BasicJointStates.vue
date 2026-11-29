<template>
  <section id="quality-joint-states" class="s-panel joint-panel" tabindex="-1" aria-labelledby="joint-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">JOINT STATES</span><h2 id="joint-heading">两个变量的组合仍然相同吗？</h2></div>
      <label v-if="active" class="s-inline-field">矩阵显示<select v-model="mode">
        <option value="gap">合成 − 留出</option><option value="holdout">留出份额</option><option value="synthetic">合成份额</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'状态记录与实验或校验计数不一致，未显示推测值。':'此历史实验没有联合状态证据；不会用相关系数倒推共现。' }}</p>
    <p v-else-if="exact.status==='single-channel'" class="s-muted">只选择了一个变量，无法核对两个变量的状态组合。</p>
    <p v-else-if="exact.status==='flat-training'" class="s-muted">训练值恒定的变量：{{ exact.flat.join('、') }}。无法定义有意义的两轴分档。</p>
    <template v-else-if="active">
      <p>用 {{ exact.calibration_rows }} 个不同训练行定切点，两种窗口使用同样的分档。相关系数可能掩盖某些组合；点选矩阵即可核对实际计数。</p>
      <div class="joint-tv">
        <div><span>两变量连在一起 · 总变差</span><strong>{{ percent(exact.tv.joint) }}</strong></div>
        <div v-for="(name,i) in exact.columns" :key="i"><span>{{ name }} 单独看</span><strong>{{ percent(exact.tv.marginal[i]) }}</strong></div>
      </div>
      <p class="s-chart-note">总变差是对齐分档后占比绝对差之和的一半，0% 代表这张表中一样，不是万无一失或显著性检验。</p>
      <div class="joint-grid">
        <table class="joint-matrix" aria-label="同一步两变量状态组合">
          <thead><tr><th scope="col">A × B</th><th v-for="j in cols" :key="j" scope="col">B{{ j }}</th></tr></thead>
          <tbody><tr v-for="i in rows" :key="i"><th scope="row">A{{ i }}</th>
            <td v-for="j in cols" :key="j"><button type="button" :aria-pressed="chosen[0]===i-1&&chosen[1]===j-1"
                :aria-label="'A'+i+' 与 B'+j+'：'+matrixValue(i-1,j-1)" @click="chosen=[i-1,j-1]">{{ matrixValue(i-1,j-1) }}</button></td>
          </tr></tbody>
        </table>
        <article class="joint-detail" aria-label="所选组合">
          <h3>A{{ picked.a_band }} × B{{ picked.b_band }}</h3>
          <p>{{ exact.columns[0] }} {{ band(exact.cuts[0],picked.a_band) }}；{{ exact.columns[1] }} {{ band(exact.cuts[1],picked.b_band) }}</p>
          <dl><div v-for="[key,label] in labels" :key="key"><dt>{{ label }}</dt><dd>{{ picked.counts[key] }} / {{ exact.totals[key] }} · {{ percent(picked.shares[key]) }}</dd></div></dl>
          <p v-if="picked.counts.train===0">已分析的训练行未观察到此组合。</p>
          <p v-if="picked.counts.holdout>0&&picked.counts.synthetic===0">留出观察到了此组合，合成样本中未出现。</p>
        </article>
      </div>
      <p class="s-chart-note">值等于切点时归较低档；相同切点合并。留出 {{ exact.totals.holdout }} 行次覆盖 {{ exact.holdout_distinct_rows }} 个不同数据行，重复行次不是独立证据。未观察到不等于不可能。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载联合状态证据 JSON</button>
      <p class="s-muted">含所选组合和整张汇总表，不含原始观测。变量名、切点及小样本计数仍应审阅后再分享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed,ref} from 'vue'
import {exactJoint,emphasizedCell,jointFile} from '../../utils/basicJointStates.mjs'
const p=defineProps({evidence:Object,jobId:String,columns:Array,window:Number,stride:Number,train:Number,holdout:Number,synthetic:Number})
const exact=computed(()=>exactJoint(p.evidence,p))
const active=computed(()=>exact.value?.status==='measured')
const rows=computed(()=>exact.value.cuts[0].length+1),cols=computed(()=>exact.value.cuts[1].length+1)
const mode=ref('gap'),chosen=ref([0,0])
const picked=computed(()=>emphasizedCell(exact.value,...chosen.value))
const file=computed(()=>jointFile(exact.value,...chosen.value,p.jobId))
const labels=[['train','训练'],['holdout','留出'],['synthetic','合成']]
const np=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:5})
const percent=n=>n>0&&n<.001?'<0.1%':(n*100).toFixed(1)+'%'
const gap=n=>Math.abs(n)<.001&&n!==0?(n>0?'+':'−')+'<0.1':(n>0?'+':'')+(n*100).toFixed(1)
const band=(cuts,j)=>j===1?'≤ '+np.format(cuts[0]):(j>cuts.length?'> '+np.format(cuts.at(-1)):'> '+np.format(cuts[j-2])+' 至 ≤ '+np.format(cuts[j-1]))
function matrixValue(r,c){
 const row=emphasizedCell(exact.value,r,c)
 return mode.value==='gap'?gap(row.difference)+' 点':percent(row.shares[mode.value])
}
function download(){
 if(!file.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-joint-states.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.joint-panel{margin-block:1rem;scroll-margin-top:16px}.joint-panel select,.joint-panel button{min-height:44px}
.joint-tv,.joint-grid{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))}
.joint-tv div,article{background:#f1f7f2;padding:.75rem;border-radius:8px;min-width:0}
.joint-tv span,.joint-tv strong{display:block}.joint-tv strong{font-size:1.5rem;color:#19503c}
.joint-matrix{width:100%;table-layout:fixed}.joint-matrix th{font-size:.85rem}.joint-matrix td{padding:2px}
.joint-matrix button{width:100%;background:#f1f7f2;border:1px solid #c8dcd0;border-radius:6px;color:#173f30;padding:2px;font-size:.83rem;overflow-wrap:anywhere}
.joint-matrix button[aria-pressed=true]{border-color:#1f6148;background:#dcefe4;font-weight:700}
.joint-detail h3{margin:0}.joint-detail p{overflow-wrap:anywhere}.joint-detail dl{margin:0}
.joint-detail dl div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.2rem .5rem}.joint-detail dd{margin:0;font-weight:650}
</style>

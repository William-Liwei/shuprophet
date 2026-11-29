<template>
  <section id="quality-joint-dynamics" class="s-panel jd-panel" tabindex="-1" aria-labelledby="jd-heading">
    <div class="s-section-heading"><div><span class="s-eyebrow">STATE TRANSITIONS</span><h2 id="jd-heading">从同一状态出发，下一步去哪里？</h2></div>
      <label v-if="measured" class="s-inline-field">选择起点<select v-model.number="choice">
        <option v-for="i in order" :key="i" :value="i">{{ state(i) }} · 留出 {{ exact.comparison.origins[i].holdout }} 次起点</option>
      </select></label>
    </div>
    <p v-if="!exact" class="s-muted">{{ evidence?'归档状态分档或对次有冲突，不显示未经核实的转移。':'此历史实验未保存状态转移；不能从静态占比推断下一步。' }}</p>
    <p v-else-if="!measured" class="s-muted">必须有两个训练中有变化的变量才能核对联合状态转移。</p>
    <template v-else>
      <p>沿用联合占比的相同训练分档。每次只看同一个窗口内的相邻样本，不补接窗口或换算实际经过时间。</p>
      <ul class="jd-summary">
        <li><span>共能比较的留出起点</span><strong>{{ exact.comparison.comparable_holdout_visits }} / {{ exact.totals.holdout }} 对次</strong></li>
        <li><span>同起点条件差异</span><strong>{{ exact.comparison.weighted_tv===null?'支持不足':pct(exact.comparison.weighted_tv) }}</strong></li>
      </ul>
      <p class="s-chart-note">同起点两边各有至少 {{ exact.min_origin }} 次才计算条件总变差，再按留出起点数量加权；只是样本门槛，不代表独立、显著性或未来概率。零次不是零概率。</p>
      <article class="jd-detail" aria-label="所选起点详情">
        <h3>{{ state(current.origin) }} · 从该状态出发</h3>
        <p>{{ exact.columns[0] }} {{ bounds(exact.cuts[0],Math.floor(current.origin/cols)) }}；{{ exact.columns[1] }} {{ bounds(exact.cuts[1],current.origin%cols) }}</p>
        <p>同起点条件总变差：<strong>{{ current.conditional_tv===null?'至少一侧支持不足':pct(current.conditional_tv) }}</strong></p>
        <label class="s-inline-field">查看下一状态<select v-model.number="dest">
          <option v-for="(_,i) in exact.comparison.origins" :key="i" :value="i">{{ state(i) }}{{ i===current.origin?'（留在本状态）':'' }}</option>
        </select></label>
        <div class="jd-sides">
          <div v-for="[k,label] in sides" :key="k">
            <h4>{{ label }}</h4>
            <dl>
              <div><dt>起点总数</dt><dd>{{ current.measures[k].starts }}</dd></div>
              <div><dt>留在本状态</dt><dd>{{ value(current.measures[k],current.measures[k].stay) }}</dd></div>
              <div><dt>转向 {{ state(dest) }}</dt><dd>{{ value(current.measures[k],current.measures[k].destinations[dest]) }}</dd></div>
            </dl>
          </div>
        </div>
      </article>
      <p class="s-chart-note">留出总 {{ exact.totals.holdout }} 对次由 {{ exact.distinct_holdout_pairs }} 个不同源点对覆盖；仅训练计数对重叠点对去重。开始状态变化和转移变化是两回事。</p>
      <button v-if="file" type="button" class="s-button" @click="download">下载所选起点证据 JSON</button>
      <p class="s-muted">含所选起点的各下一状态计数和整体覆盖，不含原始观测。切点和小样本计数仍需审查后再共享。</p>
    </template>
  </section>
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import {exactDynamics,transitionOrigin,transitionFile} from '../../utils/basicJointDynamics.mjs'
const p=defineProps({evidence:Object,occupancy:Object,jobId:String,columns:Array,window:Number,stride:Number,train:Number,holdout:Number,synthetic:Number})
const exact=computed(()=>exactDynamics(p.evidence,p.occupancy,p))
const measured=computed(()=>exact.value?.status==='measured')
const cols=computed(()=>exact.value?.cuts?.[1]?.length+1)
const order=computed(()=>exact.value?.comparison?.origins.map((_,i)=>i).sort((a,b)=>exact.value.comparison.origins[b].holdout-exact.value.comparison.origins[a].holdout||a-b)||[])
const choice=ref(0),dest=ref(0)
watch(order,items=>{choice.value=items[0]??0},{immediate:true})
watch(choice,i=>{dest.value=i},{immediate:true})
const current=computed(()=>transitionOrigin(exact.value,choice.value))
const state=i=>'A'+(Math.floor(i/cols.value)+1)+'×B'+(i%cols.value+1)
const sides=[['train','训练'],['holdout','留出'],['synthetic','合成']]
const pct=x=>x>0&&x<.001?'<0.1%':(x*100).toFixed(1)+'%'
const value=(row,n)=>row.starts?n+' / '+row.starts+' · '+pct(n/row.starts):'没有该起点'
const f=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:6})
const bounds=(a,i)=>i===0?'≤ '+f.format(a[0]):i===a.length?'> '+f.format(a[i-1]):'> '+f.format(a[i-1])+' 至 ≤ '+f.format(a[i])
const file=computed(()=>transitionFile(exact.value,choice.value,p.jobId))
function download(){
 if(!file.value)return
 const href=URL.createObjectURL(new Blob([JSON.stringify(file.value,null,2)+'\n'],{type:'application/json'})), a=document.createElement('a')
 a.href=href;a.download='shu-state-origin-'+choice.value+'.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)
}
</script>
<style scoped>
.jd-panel{margin-block:1rem;scroll-margin-top:16px}.jd-panel select,.jd-panel button{min-height:44px}
.jd-summary,.jd-sides{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));gap:.6rem;list-style:none;padding:0}
.jd-summary li,.jd-sides>div{background:#edf6f1;padding:.65rem;border-radius:8px;min-width:0}
.jd-summary strong,.jd-summary span{display:block}.jd-summary strong{font-size:1.4rem;color:#1b5640}
.jd-detail h4{margin:0}.jd-detail dl{margin:0}.jd-detail dl div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.2rem .5rem}.jd-detail dd{margin:0;font-weight:650}
.jd-panel p,.jd-panel dd{overflow-wrap:anywhere}
</style>

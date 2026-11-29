<template>
  <section class="sample-steps" aria-label="逐步检查窗口样例">
    <details @toggle="showMarker($event)">
      <summary>逐步核对图中窗口</summary>
      <p class="s-muted">这里读的是各独立窗口内相对步数，不是时间戳或互相对齐的事件。缺值不会画点。</p>
      <div class="step-controls">
        <button class="s-button small" type="button" :disabled="step<=1" @click="go(step-1)">上一步</button>
        <label class="s-field">窗口内步数
          <input type="number" inputmode="numeric" :max="total" min="1" step="1" :value="inputStep" @input="inputStep=$event.target.value" @change="chooseStep">
        </label>
        <button class="s-button small" type="button" :disabled="step>=total" @click="go(step+1)">下一步</button>
      </div>
      <p v-if="stepError" class="s-muted" role="status">{{ stepError }}</p>
      <table class="sample-step-table" aria-label="当前步的所有可见窗口">
        <caption>变量 {{ variable }} · 第 {{ step }} / {{ total }} 步</caption>
        <thead><tr><th scope="col">窗口</th><th scope="col">记录值</th></tr></thead>
        <tbody><tr v-for="row in values" :key="row.key"><th scope="row">{{ row.source==='holdout'?'留出':'合成' }}窗口 {{ row.window }}</th>
          <td><code>{{ showValue(row.value) }}</code></td></tr></tbody>
      </table>
      <p class="reading-update" role="status">选择第 {{ step }} 步。有效值 {{ values.filter(row=>row.value!==null).length }} / {{ values.length }}。</p>
    </details>
    <details v-if="maxSynthetic" class="sample-export">
      <summary>审阅并导出合成窗口的步数区间</summary>
      <p class="s-muted">只导出当前图中选中的合成窗口和当前变量；不带原始留出值、列名、实验编号或文件名。行号以窗口为单位，不是原文件行号。合成值仍可能反映训练数据，分享前请检查。</p>
      <form class="step-controls range-controls" @submit.prevent="review">
        <label class="s-field">导出起始步<input v-model.number="first" type="number" min="1" :max="maxSynthetic" step="1" required></label>
        <label class="s-field">导出末尾步<input v-model.number="last" type="number" min="1" :max="maxSynthetic" step="1" required></label>
        <button class="s-button small" type="submit">预览合成 CSV</button>
      </form>
      <p v-if="candidate?.error" role="status">{{ candidate.error }}</p>
      <div v-else-if="candidate" class="candidate-box">
        <p role="status">变量 {{ variable }} · 第 {{ candidate.start }}–{{ candidate.end }} 步 · {{ candidate.windows }} 个合成窗口，{{ candidate.rowCount }} 行（{{ candidate.missing }} 个缺值将留空）。</p>
        <table class="sample-step-table" aria-label="预览将下载的合成值">
          <caption>前 {{ candidate.examples.length }} 行</caption>
          <thead><tr><th scope="col">合成窗口</th><th scope="col">步</th><th scope="col">记录值</th></tr></thead>
          <tbody><tr v-for="row in candidate.examples" :key="row.window+':'+row.step">
            <th scope="row">{{ row.window }}</th><td>{{ row.step }}</td><td><code>{{ showValue(row.value) }}</code></td></tr></tbody>
        </table>
        <button class="s-button small" type="button" @click="download">下载已审阅的合成 CSV</button>
      </div>
    </details>
  </section>
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import {sampleValuesAt,reviewSyntheticSlice} from '../../utils/generationSampleSteps.mjs'
const props=defineProps({series:{type:Array,required:true},channel:{type:Number,required:true},variable:{type:String,required:true}})
const emit=defineEmits(['marker'])
const step=ref(1),inputStep=ref('1'),stepError=ref(''),open=ref(false)
const first=ref(1),last=ref(1),candidate=ref(null)
const total=computed(()=>Math.max(1,...props.series.map(row=>row.data.length)))
const maxSynthetic=computed(()=>Math.max(0,...props.series.filter(row=>row.source==='synthetic').map(row=>row.data.length)))
const values=computed(()=>sampleValuesAt(props.series,step.value))
const showValue=v=>v===null?'未提供':Object.is(v,-0)?'-0':String(v)
function go(n){
 if(!Number.isSafeInteger(n)||n<1||n>total.value){stepError.value='请输入 1 至 '+total.value+' 的整数。仍显示上一次核对的步。';return}
 step.value=n;inputStep.value=String(n);stepError.value=''
 if(open.value)emit('marker',n)
}
function chooseStep(){go(Number(inputStep.value))}
function showMarker(e){
 open.value=e.target.open
 emit('marker',open.value?step.value:null)
}
watch(total,value=>{if(step.value>value)go(value)})
watch([()=>props.series,()=>props.channel,first,last],()=>{candidate.value=null},{flush:'sync'})
watch(maxSynthetic,(n,before)=>{if(!before||last.value>n){first.value=1;last.value=n||1}},{immediate:true})
function review(){candidate.value=reviewSyntheticSlice(props.series,props.channel,first.value,last.value)}
function download(){
 if(!candidate.value?.csv)return
 const url=URL.createObjectURL(new Blob([candidate.value.csv],{type:'text/csv;charset=utf-8'}))
 const anchor=document.createElement('a')
 anchor.href=url;anchor.download='shuprophet-synthetic-preview.csv';anchor.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}
</script>
<style scoped>
.sample-steps{margin:.6rem 0}
.sample-steps>details,.candidate-box{background:#f2f8f4;border:1px solid #d7e6dc;border-radius:9px;padding:.35rem .65rem .55rem;margin:.45rem 0}
.sample-steps summary{min-height:44px;align-content:center;cursor:pointer;font-weight:700}
.sample-steps p{font-size:.86rem;margin:.3rem 0}
.sample-steps :focus-visible{outline:2px solid #18765d;outline-offset:2px}
.step-controls{display:flex;align-items:flex-end;gap:6px;flex-wrap:wrap;margin:.45rem 0}
.step-controls .s-field{width:7.2rem;margin:0}.step-controls .s-field input{width:100%;min-width:0}
.step-controls :is(button,input){min-height:42px}
.sample-step-table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:.85rem;background:white}
.sample-step-table caption{text-align:start;padding:.28rem;color:#3c5c4d}
.sample-step-table :is(td,th){padding:.35rem .5rem;border-bottom:1px solid #dce8df;text-align:start;overflow-wrap:anywhere}
.reading-update{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.candidate-box button{margin-top:.55rem;min-height:42px}
</style>

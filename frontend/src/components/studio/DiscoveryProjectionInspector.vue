<template>
  <details class="projection-details" @toggle="notify">
    <summary>检查一个投影点</summary>
    <p class="s-muted">只浏览当前图中有效点。切换模式后，控件会跟随原图筛选。</p>
    <div class="projection-select">
      <button type="button" class="s-button small" :disabled="index<=0" @click="select(index-1)">上一点</button>
      <label class="s-field">图中点的顺序<input type="number" v-model="position" min="1" :max="records.length" step="1" inputmode="numeric" @change="applyControl"></label>
      <button type="button" class="s-button small" :disabled="index>=records.length-1" @click="select(index+1)">下一点</button>
    </div>
    <p v-if="positionError" role="status" class="s-muted">{{ positionError }}</p>
    <div v-if="point" class="projection-point" aria-live="polite">
      <p><strong>{{ index+1 }} / {{ records.length }}</strong> · {{ point.label }}</p>
      <p>{{ xLabel }}：{{ point.x }} · {{ yLabel }}：{{ point.y }}</p>
      <p v-if="point.window">训练窗口 {{ point.window.index }} · 原始数据第 {{ point.window.first }}–{{ point.window.last }} 行</p>
      <p v-else>此实验没有可核对的行范围，不会推测来源。</p>
    </div>
    <form v-if="canSearch" class="projection-search" @submit.prevent="search">
      <label class="s-field">找覆盖这一数据行的点<input type="number" min="1" :max="maxSourceRow" step="1" inputmode="numeric" required v-model="sourceRow"></label>
      <button class="s-button small" type="submit">定位数据行</button>
    </form>
    <p v-if="searchNote" class="s-muted" role="status">{{ searchNote }}</p>
    <p v-if="canSearch" class="s-muted">数据行从 1 开始，不含表头和空白行；不是文件物理行号或时间戳。重叠窗口可能覆盖同一数据行。</p>
  </details>
</template>

<script setup>
import {computed,ref} from 'vue'
const props=defineProps({
  records:{type:Array,required:true}, canSearch:{type:Boolean,default:false}, maxSourceRow:{type:Number,default:0},
  xLabel:{type:String,required:true}, yLabel:{type:String,required:true},
})
const emit=defineEmits(['highlight'])
const index=ref(0),position=ref(1),positionError=ref(''),sourceRow=ref(''),searchNote=ref(''),open=ref(false)
const point=computed(()=>props.records[index.value])
function select(i,clearSearch=true) {
  if(!Number.isSafeInteger(i)||i<0||i>=props.records.length)return
  index.value=i;position.value=i+1;positionError.value=''
  if(clearSearch)searchNote.value=''
  if(open.value)emit('highlight',point.value?.key??null)
}
function applyControl() {
  const n=position.value
  if (typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>props.records.length) {
    positionError.value='请输入 1 至 '+props.records.length+' 的整数。已保留之前的点。'
    return
  }
  select(n-1)
}
function search() {
  const row=sourceRow.value
  if(typeof row!=='number'||!Number.isSafeInteger(row)||row<1||row>props.maxSourceRow)return
  const hits=props.records.map((p,i)=>[p,i]).filter(([p])=>p.window&&p.window.first<=row&&p.window.last>=row)
  if(hits.length){select(hits[0][1],false);searchNote.value='当前筛选有 '+hits.length+' 个点覆盖第 '+row+' 行，已定位第一个。'}
  else searchNote.value='当前筛选没有覆盖第 '+row+' 行的点；检查模式筛选和窗口步长。'
}
function notify(event){
  open.value=event.currentTarget.open
  emit('highlight',open.value?point.value?.key??null:null)
}
</script>

<style scoped>
.projection-details{margin-top:.72rem;border-top:1px solid #dbe7df;padding-top:.35rem;font-size:.88rem}
.projection-details summary{cursor:pointer;color:#24483b;font-weight:700;min-height:44px;align-content:center}
.projection-select,.projection-search{display:flex;align-items:flex-end;gap:7px;flex-wrap:wrap;margin:.55rem 0}
.projection-select .s-field{flex:1 1 95px}
.projection-search .s-field{flex:0 1 180px}
.projection-select .s-field,.projection-search .s-field{min-width:65px;max-width:100%}
.projection-details button,.projection-details input{min-height:42px}
.projection-details :focus-visible{outline:2px solid #18745a;outline-offset:2px}
.projection-point{padding:.45rem .62rem;border:1px solid #cce6d9;background:#f3faf5;border-radius:.52rem}
.projection-details p{margin:.28rem 0}
.projection-point p{overflow-wrap:anywhere}
</style>

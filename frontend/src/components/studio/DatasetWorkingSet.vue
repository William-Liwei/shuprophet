<template>
  <details class="s-panel working-set">
    <summary>本标签页的数据对照清单 <span class="s-muted">{{ rows.length }} / {{ limit }}</span></summary>
    <p class="s-chart-note">在数据资产里加入清单，再对照任意两份。加入、排序和对照不会切换当前工作数据，也不改动引擎记录。</p>
    <p v-if="writeBlocked" class="s-chart-note" role="status">浏览器不允许保存清单，刷新后可能丢失。</p>
    <p v-if="!rows.length" class="s-muted">清单还没有数据集。</p>
    <p v-else-if="!connected" class="s-muted">引擎尚未连接。重新连接前不核对，也不替换清单中的记录。</p>
    <template v-else>
      <ol class="working-list" aria-label="数据对照清单">
        <li v-for="(row,i) in rows" :key="row.id">
          <div>
            <strong>{{ row.dataset?.name || '找不到原记录' }}</strong>
            <small v-if="row.dataset">{{ row.id }} · {{ number(row.dataset.rows) }} 行</small>
            <small v-else>不会用同名数据代替；这条记录可单独移出清单。</small>
          </div>
          <div class="working-actions">
            <button v-if="row.dataset" type="button" class="s-button small" :aria-label="'定位 '+row.id" @click="$emit('locate',row.id)">定位</button>
            <button type="button" class="s-button small" :aria-label="'上移清单项 '+(i+1)" :disabled="i===0" @click="$emit('move',i,-1)">上移</button>
            <button type="button" class="s-button small" :aria-label="'移出清单项 '+(i+1)" @click="$emit('remove',row.id)">移出</button>
          </div>
        </li>
      </ol>
      <div v-if="available.length>=2" class="working-fields">
        <label class="s-field">清单基准数据<select v-model="left">
          <option value="">选择基准</option>
          <option v-for="row in available" :key="row.id" :value="row.id" :disabled="row.id===right">{{ row.dataset.name }} · {{ row.id }}</option>
        </select></label>
        <label class="s-field">清单对照数据<select v-model="right">
          <option value="">选择对照</option>
          <option v-for="row in available" :key="row.id" :value="row.id" :disabled="row.id===left">{{ row.dataset.name }} · {{ row.id }}</option>
        </select></label>
        <button v-if="comparison" type="button" class="s-button small" @click="swap">交换对照方向</button>
      </div>
      <section v-if="comparison" class="working-comparison" aria-label="清单两份数据对照">
        <p>基准 {{ a.dataset.name }} · {{ number(comparison.rows[0]) }} 行 / 对照 {{ b.dataset.name }} · {{ number(comparison.rows[1]) }} 行</p>
        <p class="s-chart-note">仅同名变量才计算均值差（对照减基准）；不对齐时间，不推断同名变量的单位。</p>
        <div class="s-table-wrap"><table class="s-table">
          <caption>清单变量与均值差</caption>
          <thead><tr><th scope="col">变量</th><th scope="col">基准</th><th scope="col">对照</th><th scope="col">均值差</th></tr></thead>
          <tbody><tr v-for="row in comparison.columns" :key="row.name"><th scope="row">{{ row.name }}</th>
            <td>{{ row.inLeft ? number(row.base?.mean) : '无此列' }}</td>
            <td>{{ row.inRight ? number(row.reference?.mean) : '无此列' }}</td>
            <td>{{ number(row.meanChange) }}</td>
          </tr></tbody>
        </table></div>
      </section>
    </template>
    <slot />
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { datasetProfileCompare } from '../../utils/datasetProfileCompare.mjs'
import { number } from './chartOptions'
const p=defineProps({ rows:{type:Array,required:true},limit:Number,connected:Boolean,writeBlocked:Boolean })
defineEmits(['locate','move','remove'])
const left=ref(''),right=ref('')
const available=computed(()=>p.rows.filter(row=>row.dataset))
const a=computed(()=>available.value.find(row=>row.id===left.value))
const b=computed(()=>available.value.find(row=>row.id===right.value))
const comparison=computed(()=>a.value&&b.value&&a.value!==b.value ? datasetProfileCompare(a.value.dataset,b.value.dataset,'basic') : null)
function swap(){ [left.value,right.value]=[right.value,left.value] }
watch(available,rows=>{
  if (left.value&&!rows.some(row=>row.id===left.value)) left.value=''
  if (right.value&&!rows.some(row=>row.id===right.value)) right.value=''
})
</script>

<style scoped>
summary{cursor:pointer;font-weight:650}
summary span{margin-left:.5rem}
.working-list{padding-left:1.6rem}
.working-list li{margin:.55rem 0;padding:.32rem 0;border-top:1px solid var(--s-line,#ccd9d2)}
.working-list strong,.working-list small{display:block;overflow-wrap:anywhere}
.working-actions{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.4rem}
.working-fields{display:flex;flex-wrap:wrap;align-items:end;gap:.65rem;margin:.9rem 0}
.working-fields label{flex:1 1 12rem;min-width:0}
.working-fields select{width:100%;min-height:44px}
.working-comparison .s-table{min-width:380px}
</style>

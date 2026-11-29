<template>
  <section class="comparison-reading" aria-label="阅读对照数据">
    <div class="reading-controls">
      <label class="s-field">对照阅读布局
        <select v-model="layout">
          <option value="auto">随屏幕</option><option value="cards">逐项卡片</option><option value="table">标准表格</option>
        </select>
      </label>
      <label class="review-filter"><input type="checkbox" v-model="changedOnly" ref="changedControl">只看配方不同项</label>
      <label class="review-filter"><input type="checkbox" v-model="deltaOnly" ref="deltaControl">只看能计算差值的指标</label>
    </div>
    <p class="s-muted review-status" role="status">显示配方 {{ fields.length }} / {{ comparison.fields.length }} 项；指标 {{ metrics.length }} / {{ comparison.metrics.length }} 项。筛选只改变本页阅读，不改变实验或导出的完整对照。</p>
    <section class="review-block" aria-labelledby="compare-recipe-title">
      <h3 id="compare-recipe-title">生成配方</h3>
      <p v-if="!fields.length" class="s-muted">没有已确认的不同配方项。缺少记录不等于相同。<button class="s-button small" type="button" @click="clearFilter('recipe')">显示全部配方</button></p>
      <div v-else :class="['review-scroll', 'reading-'+layout]" tabindex="0" role="region" aria-label="配方表格，可滚动">
        <table class="s-table compare-table" role="table" aria-labelledby="compare-recipe-title">
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">记录项目</th><th scope="col" role="columnheader">A</th><th scope="col" role="columnheader">B</th></tr></thead>
          <tbody role="rowgroup">
            <tr v-for="field in fields" :key="field.key" :class="{ changed: field.changed }" role="row">
              <th scope="row" role="rowheader">{{ field.label }}<small v-if="field.changed">不同</small></th>
              <td role="cell"><span aria-hidden="true" class="side-label" data-label="A / 基线"></span><span>{{ recipeValue(field,'a') }}</span></td>
              <td role="cell"><span aria-hidden="true" class="side-label" data-label="B / 对照"></span><span>{{ recipeValue(field,'b') }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <section class="review-block" aria-labelledby="compare-metrics-title">
      <h3 id="compare-metrics-title">报告指标</h3>
      <p v-if="comparison.reasons.length" class="s-muted delta-note">仅并列展示，不计算差值：{{ comparison.reasons.join(' ') }}</p>
      <p v-if="!metrics.length" class="s-muted">没有能计算差值的指标。<button class="s-button small" type="button" @click="clearFilter('metrics')">显示全部指标</button></p>
      <div v-else :class="['review-scroll', 'reading-'+layout]" tabindex="0" role="region" aria-label="指标表格，可滚动">
        <table class="s-table compare-table metrics-table" role="table" aria-labelledby="compare-metrics-title">
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">报告指标</th><th scope="col" role="columnheader">A</th><th scope="col" role="columnheader">B</th><th scope="col" role="columnheader">B − A</th></tr></thead>
          <tbody role="rowgroup">
            <template v-for="field in metrics" :key="field.key">
              <tr role="row">
                <th scope="row" role="rowheader">
                  {{ field.label }}<small>{{ field.hint }}</small>
                  <button type="button" class="precision-toggle" :aria-expanded="opened.has(field.key)" :aria-controls="opened.has(field.key) ? precisionId(field.key) : undefined" @click="toggle(field.key)">精确记录与口径<span class="reading-sr">：{{ field.label }}</span></button>
                </th>
                <td role="cell"><span aria-hidden="true" class="side-label" data-label="A / 基线"></span><span>{{ metricValue(field,'a') }}</span></td>
                <td role="cell"><span aria-hidden="true" class="side-label" data-label="B / 对照"></span><span>{{ metricValue(field,'b') }}</span></td>
                <td role="cell"><span aria-hidden="true" class="side-label" data-label="B − A"></span><span>{{ metricValue(field,'delta') }}</span></td>
              </tr>
              <tr v-if="opened.has(field.key)" role="row" class="precision-row" :id="precisionId(field.key)">
                <td role="cell" colspan="4">
                  <p>{{ field.percent ? '记录以比例表示；上表将 A、B 转成百分比、差值转成百分点。' : '按引擎返回的数值展示，不再为阅读四舍五入。' }} 计算差值不会增加原测量的精度。</p>
                  <dl><div><dt>A 记录</dt><dd><code>{{ recorded(field.a) }}</code></dd></div>
                    <div><dt>B 记录</dt><dd><code>{{ recorded(field.b) }}</code></dd></div>
                    <div><dt>B − A · 由记录计算</dt><dd><code>{{ field.delta === null ? '不计算' : recorded(field.delta) }}</code></dd></div></dl>
                  <p v-if="field.delta===null">{{ field.key==='utility.augmented_mae' ? '历史记录缺少可比较的预测配方，不计算预测误差差值。' : '至少一侧无有效值，或两次实验的口径不可比；不以零代替。' }}</p>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>
  </section>
</template>

<script setup>
import {computed,nextTick,ref} from 'vue'
const props=defineProps({comparison:{type:Object,required:true},recipeValue:{type:Function,required:true},metricValue:{type:Function,required:true}})
const layout=ref('auto'),changedOnly=ref(false),deltaOnly=ref(false),opened=ref(new Set())
const changedControl=ref(null),deltaControl=ref(null)
async function clearFilter(kind){
 const recipe=kind==='recipe'
 const state=recipe?changedOnly:deltaOnly
 state.value=false
 await nextTick()
 ;(recipe?changedControl:deltaControl).value?.focus()
}
const fields=computed(()=>changedOnly.value?props.comparison.fields.filter(f=>f.changed):props.comparison.fields)
const metrics=computed(()=>deltaOnly.value?props.comparison.metrics.filter(f=>f.delta!==null):props.comparison.metrics)
function toggle(key){
 const next=new Set(opened.value)
 if(next.has(key))next.delete(key);else next.add(key)
 opened.value=next
}
const precisionId=key=>'compare-precision-'+key.replace(/[^a-zA-Z0-9]+/g,'-')
const recorded=value=>value===null?'未提供':Object.is(value,-0)?'-0':String(value)
</script>

<style scoped>
.comparison-reading{min-width:0}
.reading-controls{display:flex;flex-wrap:wrap;align-items:flex-end;gap:7px 12px;padding:.75rem;border:1px solid #d5e4da;border-radius:9px;background:#f4f9f5}
.reading-controls .s-field{flex:0 1 160px;margin:0}
.review-filter{display:inline-flex;min-height:43px;align-items:center;gap:7px;color:#284839;font-size:.83rem}
.review-filter input{margin:0;width:1.08rem;height:1.08rem}
.review-status,.delta-note{font-size:.84rem;margin:.6rem 0}
.review-block{margin:1rem 0}
.review-block h3{font-size:1rem;margin:0 0 .5rem}
.review-scroll{overflow:auto;max-width:100%;border:1px solid #dce7df;border-radius:8px}
.review-scroll:focus-visible,.comparison-reading :focus-visible{outline:2px solid #176d58;outline-offset:2px}
.compare-table{margin:0;min-width:100%;width:100%}
.compare-table th,.compare-table td{padding:8px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.compare-table th small{display:block;color:#4f6355;font-weight:400}
.compare-table .changed th{color:#1f5a44}.compare-table .changed th small{font-weight:700}
.side-label{display:none}.side-label::before{content:attr(data-label)}
.precision-toggle{cursor:pointer;color:#195544;background:transparent;border:0;text-decoration:underline;text-underline-offset:.23em;font:inherit;font-size:.77rem;font-weight:650;line-height:1.3;padding:.17rem 0;min-height:36px;text-align:start}
.precision-row>td{padding:.7rem;background:#edf6f0;white-space:normal}
.precision-row p{margin:.35rem 0;font-size:.87rem}
.precision-row dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr));gap:7px;margin:.5rem 0}
.precision-row dt{font-size:.8rem;font-weight:700}.precision-row dd{margin:.2rem 0;color:#1d4538}.precision-row code{overflow-wrap:anywhere}
.reading-table .compare-table{min-width:440px}
.reading-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.reading-cards .compare-table{display:block;width:100%;min-width:0}
.reading-cards .compare-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.reading-cards .compare-table tbody{display:block}
.reading-cards .compare-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:.45rem;margin:.42rem;border:1px solid #dce7df;border-radius:8px}
.reading-cards .metrics-table tr{grid-template-columns:repeat(3,minmax(0,1fr))}
.reading-cards .compare-table :is(th,.precision-row td){grid-column:1/-1}
.reading-cards .compare-table :is(th,td){min-width:0;border:0;white-space:normal;padding:.35rem}
.reading-cards .side-label{display:block;font-size:.69rem;font-weight:700;color:#526c5e;margin-bottom:.17rem}
@media(max-width:690px){
  .reading-auto .compare-table{display:block;width:100%;min-width:0}
  .reading-auto .compare-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .reading-auto .compare-table tbody{display:block}
  .reading-auto .compare-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:.45rem;margin:.42rem;border:1px solid #dce7df;border-radius:8px}
  .reading-auto .metrics-table tr{grid-template-columns:repeat(3,minmax(0,1fr))}
  .reading-auto .compare-table :is(th,.precision-row td){grid-column:1/-1}
  .reading-auto .compare-table :is(th,td){min-width:0;border:0;white-space:normal;padding:.35rem}
  .reading-auto .side-label{display:block;font-size:.69rem;font-weight:700;color:#526c5e;margin-bottom:.17rem}
}
</style>

<template>
  <section class="s-panel quality-criteria" aria-labelledby="criteria-title">
    <div class="s-section-heading"><div><span class="s-eyebrow">DESCRIPTIVE REVIEW</span>
      <h2 id="criteria-title">用自己的条件核对报告</h2></div><span class="s-pill">只核对当前报告</span>
    </div>
    <p class="s-muted" id="criteria-guide">这里没有预设标准。填入你要核对的条件，不影响实验或原报告。等于边界也算在范围内；缺失或冲突的指标不会算作满足。</p>
    <details>
      <summary>设定报告核对条件</summary>
      <div class="criteria-list" aria-describedby="criteria-guide">
        <div class="criteria-row" v-for="row in checks" :key="row.key">
          <div><strong>{{ row.label }}</strong> <RouterLink :to="sectionLocation(row.reference)">查看证据</RouterLink>
            <p class="s-muted">报告：{{ formatted(row) }}</p>
          </div>
          <label>{{ row.label }} {{ row.direction==='min' ? '至少' : '至多' }}{{ row.percentage ? '（%）' : '' }}
            <input v-model="inputs[row.key]" inputmode="decimal" maxlength="48" autocomplete="off"
              :aria-invalid="row.state==='invalid' || undefined" :aria-describedby="'criterion-'+row.key"
              :placeholder="row.limit===null ? '非负数' : '0–'+row.limit">
          </label>
          <span :id="'criterion-'+row.key" :data-result="row.state" class="criteria-result">{{ labels[row.state] }}</span>
        </div>
      </div>
      <p class="s-muted" aria-live="polite">{{ status }}</p>
      <p class="s-chart-note">模式覆盖和重复率按百分比填写。核对用原始指标数值，不按屏幕舍入值计算；不把满足条件当作质量评分、发布批准或隐私证明。</p>
      <div class="criteria-actions">
        <button type="button" class="s-button small" :disabled="!Object.values(inputs).some(value=>value.trim())" @click="inputs={}">清除本次条件</button>
        <button type="button" class="s-button small" :disabled="!portable" @click="download">下载核对记录 JSON</button>
      </div>
      <p class="s-muted">下载只含实验编号、核对条件与报告指标，不含数据集名称、原始观测、令牌或窗口；分享前仍请审阅统计结果。</p>
    </details>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { criteriaRecord, evaluateCriteria } from '../../utils/basicQualityCriteria.mjs'
const props=defineProps({ jobId:String, method:String, report:Object, train:Number, synthetic:Number, sectionLocation:Function })
const inputs=ref({})
const counts=computed(()=>({ train:props.train, synthetic:props.synthetic }))
const checks=computed(()=>evaluateCriteria(props.report,counts.value,inputs.value))
const portable=computed(()=>criteriaRecord(props.jobId,props.method,props.report,counts.value,inputs.value))
const labels={ unset:'未设条件', invalid:'条件数值无效', within:'在条件范围内', outside:'超出条件范围', unresolved:'证据缺失或不一致' }
const formatted=row=>row.observed===null ? '不可核对' : row.percentage
  ? new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:12}).format(row.observed) : String(row.observed)
const status=computed(()=>{
  const sums=Object.fromEntries(Object.keys(labels).map(key=>[key,checks.value.filter(row=>row.state===key).length]))
  return sums.unset===checks.value.length ? '尚未设定条件。' :
    `在范围内 ${sums.within} 项；超范围 ${sums.outside} 项；证据不可核对 ${sums.unresolved} 项；输入无效 ${sums.invalid} 项。`
})
function download() {
  if (!portable.value) return
  const url=URL.createObjectURL(new Blob([JSON.stringify(portable.value,null,2)+'\n'],{type:'application/json;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url;link.download='shuprophet-criteria-'+props.jobId+'.json'
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>
<style scoped>
.quality-criteria{margin:14px 0;min-width:0}
.quality-criteria summary{cursor:pointer;font-weight:650;padding:8px 0}
.criteria-list{display:grid;gap:8px;margin:8px 0}
.criteria-row{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(8rem,auto);align-items:center;gap:8px 14px;border:1px solid #d9e5dc;border-radius:9px;padding:9px 12px}
.criteria-row a{margin-inline-start:5px;color:#196041;font-size:.83rem}
.criteria-row p{margin:4px 0}
.criteria-row label{display:grid;gap:4px;font-size:.88rem}
.criteria-row input{width:100%;min-width:0;padding:6px 8px;border:1px solid #b3cbb8;border-radius:5px;font:inherit}
.criteria-row input[aria-invalid]{border-color:#9e4226}
.criteria-result{font-size:.87rem;font-weight:650}
.criteria-result[data-result="outside"],.criteria-result[data-result="invalid"]{color:#8d3a23}
.criteria-result[data-result="within"]{color:#176342}
.criteria-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
@media(max-width:660px){.criteria-row{grid-template-columns:minmax(0,1fr) auto}.criteria-row>div{grid-column:1/-1}.criteria-row input{font-size:16px}}
@media(max-width:360px){.criteria-row{grid-template-columns:minmax(0,1fr)}}
</style>

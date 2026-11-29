<template>
  <details class="sampling-inspector">
    <summary>检查 CSV 采样间隔与行号</summary>
    <p v-if="review.state==='no-column'" class="s-chart-note">未找到时间列，无法判断采样间隔。</p>
    <p v-else-if="review.state==='unverified'" class="s-chart-note">时间列未通过格式验证；只按原有行序使用，不能定位时间间隔。</p>
    <p v-else-if="!report" class="s-chart-note">此数据集没有可验收的间隔位置记录。可重新导入原文件进行检查；不会从预览数据推断。</p>
    <template v-else>
      <p class="s-chart-note">按相邻观测的实际差值计算，共 {{ report.intervals }} 个间隔。仅定位，不重排、不补点，也不估算丢失行数。</p>
      <p v-if="report.typical !== null" class="s-chart-note">
        多数间隔：{{ report.typical }} {{ unit }}。较长 {{ report.longer_count }} 个，较短 {{ report.shorter_count }} 个。
      </p>
      <p v-else class="s-chart-note">没有超过半数的间隔，不能定义多数间隔或判断长短偏离。</p>
      <dl class="cadence-frequency" aria-label="最常见间隔">
        <div v-for="item in report.frequency" :key="item.interval"><dt>{{ item.interval }} {{ unit }}</dt><dd>{{ item.count }} 次</dd></div>
        <div v-if="report.other_intervals"><dt>其他间隔</dt><dd>{{ report.other_intervals }} 次</dd></div>
      </dl>
      <div v-if="report.locations.length">
        <div class="cadence-controls">
          <label class="s-field">筛选偏离<select v-model="direction"><option value="all">全部偏离</option><option value="longer">较长</option><option value="shorter">较短</option></select></label>
          <label class="s-field">查看顺序<select v-model="sort"><option value="source">按文件行号</option><option value="deviation">按偏离大小</option></select></label>
        </div>
        <p class="s-chart-note" role="status">已定位 {{ visible.length }} / {{ countForFilter }} 个偏离间隔。若有较多偏离，每类最多保留偏离最大的 {{ report.max_locations_per_direction }} 个。</p>
        <div v-if="visible.length" class="s-table-wrap">
          <table class="s-table"><caption>相邻观测在原 CSV 中的起始行号</caption>
            <thead><tr><th scope="col">原文件行号</th><th scope="col">间隔（{{ unit }}）</th><th scope="col">相对多数值的差值</th></tr></thead>
            <tbody><tr v-for="item in visible" :key="item.from_csv_line">
              <th scope="row">第 {{ item.from_csv_line }} 行 → 第 {{ item.to_csv_line }} 行</th>
              <td>{{ item.interval }}</td><td>{{ item.direction==='longer' ? '+' : '' }}{{ item.deviation }}</td>
            </tr></tbody>
          </table>
        </div>
      </div>
      <p class="s-chart-note">JSON 导出完整的已定位结果，不随筛选切换。不含数据值、原始时间戳、文件名或凭据；间隔与行号仍可能反映采样模式，分享前请检查。</p>
      <button type="button" class="s-button small" @click="download">下载间隔检查 JSON</button>
    </template>
  </details>
</template>

<script setup>
import {computed, ref} from 'vue'
import {datasetCadenceReview} from '../../utils/datasetCadenceReview.mjs'
const props=defineProps({dataset:{type:Object,required:true}})
const review=computed(()=>datasetCadenceReview(props.dataset))
const report=computed(()=>review.value.report)
const unit=computed(()=>report.value?.unit==='seconds'?'秒':'时间列单位')
const direction=ref('all'), sort=ref('source')
const visible=computed(()=>(report.value?.locations||[]).filter(row=>direction.value==='all'||direction.value===row.direction)
  .sort((a,b)=> (sort.value==='deviation'?compareMagnitude(b.deviation,a.deviation):0) || a.from_csv_line-b.from_csv_line))
const countForFilter=computed(()=>direction.value==='all'?report.value.longer_count+report.value.shorter_count:
  report.value[direction.value+'_count'])
function compareMagnitude(a,b){
  const [a0,a1='']=a.replace(/^-/,'').split('.'),[b0,b1='']=b.replace(/^-/,'').split('.')
  const width=Math.max(a1.length,b1.length)
  return a0.length-b0.length || (a0>b0?1:a0<b0?-1:0) ||
    (a1.padEnd(width,'0')>b1.padEnd(width,'0')?1:a1.padEnd(width,'0')<b1.padEnd(width,'0')?-1:0)
}
function download(){
  if(!report.value)return
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([JSON.stringify(report.value,null,2)+'\n'],{type:'application/json'}))
  link.href=url;link.download='shuprophet-csv-intervals.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>
<style scoped>
.sampling-inspector{margin:1rem 0;padding:.75rem 0;border-block:1px solid var(--s-line,#ccd9d2)}
.sampling-inspector summary{cursor:pointer;font-weight:650}
.cadence-frequency{display:flex;flex-wrap:wrap;gap:.45rem .7rem;margin:.6rem 0}
.cadence-frequency div{padding:.35rem .6rem;border:1px solid var(--s-line,#ccd9d2);border-radius:.55rem}
.cadence-frequency dd{margin:0;font-weight:650}
.cadence-controls{display:flex;flex-wrap:wrap;gap:.7rem}
.cadence-controls .s-field{flex:1 1 9rem;max-width:18rem}
</style>

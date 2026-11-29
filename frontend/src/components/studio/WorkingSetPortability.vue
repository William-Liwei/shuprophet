<template>
  <details class="portable-set">
    <summary>备份或恢复这份对照清单</summary>
    <p class="s-muted">备份只带顺序、数据集编号和指纹，不含文件名、原始观测、实验结果或令牌。它不是数据备份；恢复缺失的数据需单独导入原文件。</p>
    <div class="s-actions"><button type="button" class="s-button small" :disabled="!marks.length" @click="backup">下载清单备份 JSON</button></div>
    <label class="s-field">选择清单备份 JSON<input type="file" accept="application/json,.json" :disabled="!connected" @change="read" /></label>
    <template v-if="plan">
      <div class="review" aria-label="恢复数据清单预览" role="region">
        <strong>待核对：{{ plan.eligible }} / {{ plan.rows.length }} 条可恢复</strong>
        <p class="s-muted">只把已核对的文件项目按备份顺序放在前面，其他当前清单项保持原顺序。只有原始字节与手动时间解释（如有）都一致时才把原清单的旧编号更新为新编号。缺失或冲突不加入，也不会用名称或数值相似的文件替代。</p>
        <ol aria-label="备份项目核对">
          <li v-for="row in plan.rows" :key="row.mark.id">
            <b>{{ labels[row.state] }}</b> · <code>{{ row.mark.id }}</code>
            <small v-if="row.match">{{ row.match.name }}<template v-if="row.state==='same-bytes'"> · 新编号 <code>{{ row.match.id }}</code></template></small>
            <small v-if="row.state==='missing'">指纹 {{ row.mark.evidence.slice(0,12) }}；可找回原文件后再核对。</small>
            <small v-if="row.state==='conflict'">编号、来源或同一指纹不唯一，未选择替代项。</small>
          </li>
        </ol>
        <p>预览顺序：<span v-if="!plan.after.length">空</span><span v-else><code v-for="(item,i) in plan.after" :key="item.id">{{ i?' → ':'' }}{{ item.id }}</code></span></p>
        <p v-if="plan.over" class="s-amber" role="status">合并将超过 8 项；请先移出不需要的清单项，不会静默裁剪。</p>
        <p v-else-if="plan.same" class="s-muted">当前清单已是此顺序，或没有可加入的新项目。</p>
        <p v-if="stale" class="s-amber" role="status">清单或数据资产已变化。请重新核对预览，再决定是否应用。</p>
        <div class="s-actions">
          <button type="button" class="s-button small" @click="cancel">取消恢复清单</button>
          <button v-if="stale" type="button" class="s-button small" :disabled="!connected" @click="refresh">重新核对恢复预览</button>
          <button v-else type="button" class="s-button small primary" :disabled="!connected || plan.over || plan.same || !plan.eligible"
            @click="apply">确认应用清单顺序</button>
        </div>
      </div>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { parseWorkingSetManifest, previewWorkingSet, WORKING_SET_FILE_LIMIT, workingSetManifest } from '../../utils/workingSetPortability.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({marks:{type:Array,required:true},registry:{type:Array,required:true},connected:Boolean,recover:{type:Function,required:true}})
const manifest=shallowRef(null),plan=shallowRef(null),message=ref('')
const labels={exact:'编号与指纹一致','same-bytes':'原始字节完全一致',missing:'当前缺失',conflict:'当前冲突'}
const live=computed(()=>manifest.value?previewWorkingSet(manifest.value,props.marks,props.registry):null)
const stale=computed(()=>Boolean(plan.value && live.value?.stamp!==plan.value.stamp))
let seq=0
function refresh(){plan.value=live.value;message.value='只是预览，尚未更改清单。'}
function backup(){
  if(!props.marks.length)return
  const result=workingSetManifest(props.marks,props.registry)
  const payload=JSON.stringify(result,null,2)
  if(parseWorkingSetManifest(payload).error){message.value='当前清单包含无法区分的条目，没有下载。';return}
  saveDownload(new Blob([payload],{type:'application/json;charset=utf-8'}),'shuprophet-shortlist.json')
  message.value='已请求下载清单备份，没有包含原始文件。'
}
async function read(event){
  const file=event.target.files?.[0];event.target.value=''
  const n=++seq;manifest.value=null;plan.value=null;message.value=''
  if(!file)return
  if(file.size>WORKING_SET_FILE_LIMIT){message.value='清单备份超过 4 KiB。';return}
  try{
    const checked=parseWorkingSetManifest(await file.text())
    if(n!==seq)return
    if(checked.error){message.value=checked.error;return}
    manifest.value=checked.manifest;refresh()
  }catch{if(n===seq)message.value='无法读取此清单备份。'}
}
function cancel(){seq++;manifest.value=null;plan.value=null;message.value='已取消，清单不变。'}
function apply(){
  if(!plan.value||stale.value||!props.connected)return
  if(!props.recover(manifest.value,plan.value.stamp)){message.value='未应用；清单可能已变化，或浏览器未允许保存。';return}
  manifest.value=null;plan.value=null;message.value='已保存核对后的清单顺序，当前数据和实验不变。'
}
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.portable-set{border-block-start:1px solid #d6e5da;margin-top:1.15rem;padding-top:.75rem;overflow-wrap:anywhere}
.portable-set summary{font-weight:650;cursor:pointer}
.portable-set p{margin:.55rem 0}
.portable-set label{margin-top:.65rem}
.portable-set input{max-width:100%}
.review{padding:12px;border:1px solid #d6e5da;border-radius:9px}
.review ol{padding-inline-start:22px}
.review li{margin:.35rem 0;overflow-wrap:anywhere}
.review li small{display:block}
</style>

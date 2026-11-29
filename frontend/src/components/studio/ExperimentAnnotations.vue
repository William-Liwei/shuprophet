<template>
  <details class="review-notes">
    <summary>整理此实验 · 我的标签和备注</summary>
    <p class="s-muted">标记只在此浏览器标签页保存，刷新可继续。不会改写实验、发送给引擎或跟随实验链接；关闭标签页或更换工作区前可自行备份。</p>
    <div class="review-edit">
      <label class="s-field">实验标签<input v-model="tags" :disabled="Boolean(preview)" maxlength="150" placeholder="例如 待核对，基线" /></label>
      <label class="s-field">私用实验备注<textarea v-model="note" :disabled="Boolean(preview)" rows="3" maxlength="500" /></label>
      <p class="s-muted">最多 6 个标签，逗号分隔；每个至多 22 字符。备注 {{ note.length }} / 500。</p>
      <div class="s-actions">
        <button type="button" class="s-button small primary" :disabled="!value || !dirty || Boolean(preview)"
          @click="commit(value)">保存个人标记</button>
        <button v-if="dirty" type="button" class="s-button small" :disabled="Boolean(preview)" @click="reset">还原未保存编辑</button>
      </div>
      <p v-if="!value" class="s-amber" role="status">标签或备注超出支持格式。</p>
    </div>
    <details v-if="saved" class="review-file">
      <summary>下载本条标记备份</summary>
      <p class="s-muted">默认为标签与实验身份，不含备注、原始观测、质量报告或凭据。分享标签前也请注意隐私。</p>
      <label v-if="saved.note"><input type="checkbox" v-model="includeNote" /> 同时导出私用备注</label>
      <button type="button" class="s-button small" @click="download">下载标记 JSON</button>
    </details>
    <label class="s-field">预览标记 JSON<input ref="chooser" type="file" accept="application/json,.json"
      :disabled="dirty" @change="loadFile" /></label>
    <p v-if="dirty" class="s-muted">先保存或还原未保存编辑，再读取备份。</p>
    <div v-if="preview" class="review-compare">
      <strong>核对合并结果 · {{ identity.id }}</strong>
      <dl>
        <dt>当前标签</dt><dd>{{ describe(saved?.tags) }}</dd>
        <dt>文件标签</dt><dd>{{ describe(preview.value.tags) }}</dd>
        <dt>备注</dt><dd v-if="!preview.includesNote">文件未含备注，保留本标签页的原备注。</dd>
        <dd v-else>当前：{{ saved?.note || '无' }}<br />导入后：{{ preview.value.note || '无' }}</dd>
      </dl>
      <div class="s-actions">
        <button type="button" class="s-button small" @click="cancelPreview">取消导入标记</button>
        <button type="button" class="s-button small primary" @click="commit(preview.value)">确认应用标记</button>
      </div>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { annotationFromInputs, portableAnnotation, previewAnnotation } from '../../utils/experimentAnnotations.mjs'
import { saveDownload } from '../../utils/studioDownload.mjs'
const props=defineProps({identity:{type:Object,required:true},saved:{type:Object,default:null},write:{type:Function,required:true}})
const tags=ref(''),note=ref(''),message=ref(''),preview=ref(null),includeNote=ref(false),chooser=ref(null)
const initial=()=>({tags:props.saved?.tags.join('，') || '',note:props.saved?.note || ''})
const value=computed(()=>annotationFromInputs(tags.value,note.value))
const dirty=computed(()=>tags.value!==initial().tags || note.value!==initial().note)
function reset() {
  const from=initial();tags.value=from.tags;note.value=from.note;message.value=''
}
watch(()=>props.saved,reset,{immediate:true})
function commit(next) {
  if (!props.write(props.identity,next)) { message.value='无法保存到当前标签页，先保留已有标记。';return }
  preview.value=null
  tags.value=next.tags.join('，');note.value=next.note;includeNote.value=false
  // Allow props to update before setting the confirmation, so reset from the
  // updated parent value cannot erase an otherwise successful save notice.
  queueMicrotask(()=>{message.value='个人标记已保存；实验和报告没有修改。'})
}
function download(){
  const entry=portableAnnotation(props.identity,props.saved,includeNote.value)
  if (entry) saveDownload(new Blob([JSON.stringify(entry,null,2)],{type:'application/json;charset=utf-8'}),`shuprophet-mark-${props.identity.id}.json`)
}
let seq=0
async function loadFile(event) {
  const file=event.target.files?.[0]
  event.target.value=''
  const id=++seq
  preview.value=null;message.value=''
  if(!file)return
  if(file.size>8000){message.value='标记文件过大。';return}
  try{
    const raw=await file.text()
    if (id!==seq) return
    if (dirty.value){message.value='读取期间发生编辑；没有应用备份。';return}
    const checked=previewAnnotation(raw,props.identity,props.saved)
    if (checked.error) message.value=checked.error
    else{ preview.value=checked;message.value='只是预览，没有写入。' }
  }catch{
    if (id===seq) message.value='无法读取标记文件。'
  }
}
function cancelPreview(){seq++;preview.value=null;message.value='已取消；原标记保留。';chooser.value?.focus()}
onBeforeUnmount(()=>seq++)
const describe=tags=>tags?.length ? tags.join(' · ') : '无'
</script>
<style scoped>
.review-notes{border:1px solid #d5e6dc;border-radius:10px;padding:12px;overflow-wrap:anywhere}
.review-notes summary{cursor:pointer;font-weight:680}
.review-notes textarea{display:block;width:100%;min-height:75px;padding:8px 10px;border:1px solid #c4d7ca;background:#fff;color:#183227;border-radius:8px;resize:vertical;box-sizing:border-box;font:inherit}
.review-edit,.review-file,.review-compare{padding:10px 0;margin:6px 0;border-bottom:1px solid #d5e6dc}
.review-file label{display:block;margin:6px 0}
.review-compare dl{margin:8px 0;display:grid;grid-template-columns:minmax(78px,auto) minmax(0,1fr);gap:7px}
.review-compare dd{white-space:pre-wrap;margin:0}
</style>

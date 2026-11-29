<template>
  <details v-if="process" ref="shelf" class="s-panel quality-shelf">
    <summary>本机证据书签</summary>
    <p class="s-muted">保存准确实验、变量位次和章节。仅在此浏览器、此基础版运行会话有效，不保存原始数据、变量名、地址或令牌；服务重启后，旧实验不会自动恢复。</p>
    <div v-if="choices.length && job" class="shelf-actions">
      <label class="s-field">要保存的证据章节<select v-model="section">
        <option v-for="entry in choices" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
      </select></label>
      <button type="button" class="s-button small" :disabled="!currentPin||alreadyPinned||items.length>=MAX_QUALITY_PINS" @click="save">
        {{ alreadyPinned?'此证据已保存':'保存当前变量和章节' }}
      </button>
    </div>
    <p v-if="items.length>=MAX_QUALITY_PINS" class="s-muted">已保存 {{ MAX_QUALITY_PINS }} 项，移除一项后可保存新的证据。</p>
    <p v-if="notice" class="s-muted" role="status">{{ notice }}</p>
    <ul v-if="items.length" class="shelf-list">
      <li v-for="item in items" :key="qualityPinKey(item)">
        <strong>{{ title(item.section) }}</strong>
        <p class="s-muted">实验 <code>{{ item.identity.id }}</code> · 变量位次 {{ item.channel+1 }}</p>
        <div class="s-actions shelf-actions">
          <button type="button" class="s-button small" :disabled="!connected||Boolean(checking)" :aria-label="'核对书签 '+item.identity.id+' '+title(item.section)" @click="check(item)">核对书签</button>
          <button type="button" class="s-button small" :aria-label="'移除书签 '+item.identity.id+' '+title(item.section)" @click="drop(item)">移除</button>
        </div>
        <p v-if="checking===qualityPinKey(item)" class="s-muted" role="status">正在核对原实验、变量和章节…</p>
        <p v-if="detail.key===qualityPinKey(item)" class="s-muted" role="status">{{ detail.message }}</p>
        <div v-if="detail.ok&&detail.key===qualityPinKey(item)" class="s-actions shelf-actions">
          <RouterLink class="s-button primary small" :to="qualityPinLocation(item)">打开已核对章节</RouterLink>
          <label class="s-field">干净的证据链接<input readonly :value="cleanLink(item)" @focus="$event.target.select()"></label>
        </div>
      </li>
    </ul>
    <p v-else class="s-muted">本会话还没有证据书签。</p>
  </details>
</template>
<script setup>
import {computed,nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import {useRouter} from 'vue-router'
import {browserStore} from '../../utils/studioRecords.mjs'
import {QUALITY_SHELF,MAX_QUALITY_PINS,availableQualitySections,verifiedQualityPin,readQualityShelf,qualityPinEqual,qualityPinKey,qualityPinLocation} from '../../utils/qualityShelf.mjs'
const props=defineProps({
 process:{type:String,required:true}, connected:{type:Boolean,default:false}, job:{type:Object,default:null}, channel:{type:Number,default:null},
 anchor:{type:String,default:''}, nav:{type:Array,default:()=>[]}, read:{type:Function,required:true},
})
const router=useRouter(),shelf=ref(null),items=ref([]),section=ref('quality-navigation'),notice=ref(''),checking=ref(''),detail=ref({})
let ctrl
const dictionary={
 'quality-navigation':'证据目录','quality-coordinates':'分布与时间结构','quality-coverage':'模式覆盖','quality-forecast':'下游预测','quality-copying':'复制诊断',
 'quality-sample-support':'评估样本','quality-window-phases':'窗口阶段','quality-tail-runs':'尾部持续性','quality-near-copy':'训练样本接近程度',
 'quality-increments':'跨步波动','quality-joint-states':'变量组合','quality-joint-dynamics':'相同起点的下一状态',
 'quality-train-regime':'训练前后基线','quality-template-draws':'真实训练模板',
}
const title=id=>dictionary[id]
const choices=computed(()=>{
 const usable=availableQualitySections(props.job)
 return [{id:'quality-navigation',label:'证据目录'},...props.nav].filter(item=>usable.includes(item.id))
})
watch([()=>props.process,()=>props.connected],([process])=>{
 ctrl?.abort();ctrl=null;notice.value='';checking.value='';detail.value={}
 items.value=readQualityShelf(browserStore('localStorage',QUALITY_SHELF),process)
},{immediate:true})
watch([()=>props.job?.id,()=>props.anchor,choices],([,anchor,next])=>{
 if(anchor && next.some(item=>item.id===anchor))section.value=anchor
 else if(!next.some(item=>item.id===section.value))section.value='quality-navigation'
},{immediate:true})
function refreshStored(e){
 if(e.key!==QUALITY_SHELF&&e.key!==null)return
 items.value=readQualityShelf(browserStore('localStorage',QUALITY_SHELF),props.process)
 if(!items.value.some(item=>qualityPinKey(item)===detail.value.key))detail.value={}
}
onMounted(()=>window.addEventListener('storage',refreshStored))
onBeforeUnmount(()=>{ctrl?.abort();window.removeEventListener('storage',refreshStored)})
const currentPin=computed(()=>props.connected ? verifiedQualityPin(props.job,props.channel,section.value) : null)
const alreadyPinned=computed(()=>items.value.some(pin=>qualityPinEqual(pin,currentPin.value)))
function write(next){
 if(!props.process)return false
 const expected=JSON.stringify({process:props.process,items:next})
 browserStore('localStorage',QUALITY_SHELF,expected)
 if(browserStore('localStorage',QUALITY_SHELF)!==expected){notice.value='浏览器未确认保存；未改动当前书签。';return false}
 items.value=next
 return true
}
function save(){
 const pin=currentPin.value
 if(!pin)return
 const live=readQualityShelf(browserStore('localStorage',QUALITY_SHELF),props.process)
 if(live.some(item=>qualityPinEqual(item,pin))||live.length>=MAX_QUALITY_PINS){items.value=live;return}
 if(write([pin,...live]))notice.value='已保存确切实验、变量位次与章节。'
}
async function drop(item){
 const live=readQualityShelf(browserStore('localStorage',QUALITY_SHELF),props.process)
 if(write(live.filter(existing=>!qualityPinEqual(existing,item)))){
  if(detail.value.key===qualityPinKey(item))detail.value={}
  if(checking.value===qualityPinKey(item)){ctrl?.abort();checking.value=''}
  notice.value='已移除书签，未移除实验。'
  await nextTick();shelf.value?.querySelector('summary')?.focus({preventScroll:true})
 }
}
async function check(item){
 if(!props.connected||checking.value)return
 const epoch=props.process,c=new AbortController(), key=qualityPinKey(item)
 ctrl=c;checking.value=key;detail.value={};notice.value=''
 try{
  const job=await props.read(item.identity.id,{signal:c.signal})
  if(c.signal.aborted||epoch!==props.process)return
  const exact=verifiedQualityPin(job,item.channel,item.section)
  const ok=qualityPinEqual(exact,item)
  detail.value={key,ok,message:ok?'已核对原实验、变量位次和章节。尚未切换工作台。':'此原记录、变量或章节无法核对。没有换成其他实验。'}
 }catch{
  if(!c.signal.aborted&&epoch===props.process)detail.value={key,ok:false,message:'暂时无法核对。可重试，书签未改动。'}
 }finally{if(ctrl===c){checking.value='';ctrl=null}}
}
const cleanLink=item=>new URL(router.resolve(qualityPinLocation(item)).href,location.origin).href
</script>
<style scoped>
.quality-shelf{margin:12px 0;scroll-margin:16px}
.quality-shelf summary{min-height:44px;align-content:center;cursor:pointer;font-weight:700}
.quality-shelf p{font-size:.86rem;margin:.35rem 0}
.shelf-actions{display:flex;align-items:flex-end;flex-wrap:wrap;gap:7px}
.shelf-actions .s-field{margin:0;min-width:0}.shelf-actions .s-field input{width:100%;min-width:0}
.shelf-actions :is(a,button){min-height:42px}
.shelf-list{list-style:none;padding:0;margin:12px 0}.shelf-list li{border-top:1px solid #dce8df;padding:.56rem 0}
.quality-shelf :focus-visible{outline:2px solid #146b51;outline-offset:2px}
</style>

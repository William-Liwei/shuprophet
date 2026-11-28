<template>
  <el-dialog v-model="opened" title="快捷导航" width="min(480px, 92vw)" @opened="focusSearch" @closed="emit('closed')">
    <label class="s-field"><span>搜索工作区页面</span>
      <input ref="search" v-model="query" type="search" role="combobox" maxlength="120"
        autocomplete="off" spellcheck="false" placeholder="例如：报告、CSV、引擎"
        aria-autocomplete="list" aria-controls="workspace-jump-list" :aria-expanded="opened"
        :aria-activedescendant="activeItem ? optionId(active) : undefined" aria-describedby="workspace-jump-hint"
        @keydown="handleKeys" />
    </label>
    <div id="workspace-jump-hint" class="jump-hint" role="status">
      {{ results.length ? `${results.length} 个页面 · ↑/↓ 选择，回车打开` : '没有匹配页面，试试报告、历史或帮助。' }}
    </div>
    <div id="workspace-jump-list" role="listbox" aria-label="可打开的页面" class="jump-list">
      <div v-for="(item, i) in results" :id="optionId(i)" :key="item.path" role="option" class="jump-option"
           :aria-selected="i===active" @pointermove="active=i" @mousedown.prevent @click="choose(item)">
        <strong>{{ item.name }}<small v-if="pins.includes(item.path)">已固定</small><small v-if="item.path === route.path">当前页面</small></strong><span>{{ item.en }}</span>
      </div>
    </div>
    <template #footer><button type="button" class="s-button small" @click="choose({path:'/help#workspace-pins'})">管理常用页面</button></template>
  </el-dialog>
</template>
<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { findWorkspaceDestination } from '../../utils/workspaceNavigation.mjs'

const props = defineProps({ modelValue: { type:Boolean, default:false } })
const emit = defineEmits(['update:modelValue','select','closed'])
const opened = computed({ get:()=>props.modelValue, set:value=>emit('update:modelValue',value) })
const route = useRoute()
const query=ref(''), search=ref(null), active=ref(0)
const { pins, favoritePages } = inject('workspace-pins')
const results=computed(()=>{
  const matches=findWorkspaceDestination(query.value)
  return query.value.trim() || !pins.value.length ? matches : [...favoritePages.value,...matches.filter(item=>!pins.value.includes(item.path))]
})
const activeItem=computed(()=>results.value[active.value])
const optionId=i=>`workspace-jump-option-${i}`
watch(query,()=>{active.value=0})
watch(opened,on=>{if(on){query.value='';active.value=0}})
function focusSearch(){search.value?.focus()}
function choose(item){
  if(!item) return
  emit('select',item.path)
  opened.value=false
}
async function handleKeys(event){
  if(event.isComposing) return
  if(event.key==='Enter'){
    event.preventDefault()
    choose(activeItem.value)
  } else if(['ArrowDown','ArrowUp'].includes(event.key)){
    event.preventDefault()
    const count=results.value.length
    if(!count) return
    active.value=(active.value+(event.key==='ArrowDown'?1:-1)+count)%count
    await nextTick()
    document.getElementById(optionId(active.value))?.scrollIntoView({block:'nearest'})
  }
}
</script>
<style scoped>
.jump-hint { margin:8px 0; color:#496357; }
.jump-list { max-height:min(46vh,360px); overflow:auto; }
.jump-option { display:flex; justify-content:space-between; align-items:center; min-height:44px;
  gap:12px; padding:8px 10px; border:1px solid transparent; border-radius:6px; cursor:pointer; }
.jump-option[aria-selected=true] { background:#e8f4ed; border-color:#82ab96; }
.jump-option span, .jump-option small { color:#496357; font-size:12px; }
.jump-option small { margin-left:8px; font-weight:400; }
</style>

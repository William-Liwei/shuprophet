<template>
  <div class="s-page">
    <div class="s-page-heading"><div>
      <p class="s-eyebrow">WORKSPACE / PAGE NOT FOUND</p>
      <h1 ref="heading" tabindex="-1">找不到这个工作台页面</h1>
      <p>这个地址可能输错，或书签指向了已移动的页面。没有替你打开别的实验。</p>
    </div></div>
    <section class="s-panel missing-panel" aria-labelledby="missing-options-title">
      <h2 id="missing-options-title">回到需要的操作</h2>
      <ul v-if="suggestions.length" aria-label="可能匹配的页面">
        <li v-for="item in suggestions" :key="item.path"><RouterLink :to="item.path">{{ item.name }}</RouterLink></li>
      </ul>
      <p class="s-muted">如果你有实验编号，请到实验记录中按完整编号打开。仅凭打不开的网页地址无法恢复实验内容。</p>
      <div class="s-actions">
        <RouterLink to="/" class="s-button primary">返回工作台</RouterLink>
        <RouterLink to="/experiments" class="s-button">去实验记录查找</RouterLink>
        <button type="button" class="s-button" @click="openJump">搜索工作区页面</button>
        <RouterLink to="/help" class="s-text-link">连接与帮助</RouterLink>
      </div>
    </section>
  </div>
</template>
<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { likelyWorkspaceDestinations } from '../../utils/workspaceRecovery.mjs'
const route=useRoute()
const openJump=inject('open-workspace-jump')
const heading=ref(null)
const suggestions=computed(()=>likelyWorkspaceDestinations(route.path))
watch(()=>route.path,async()=>{
  await nextTick()
  heading.value?.focus({preventScroll:true})
},{immediate:true})
</script>
<style scoped>
.missing-panel ul { padding-inline-start:22px; margin:0 0 12px; }
.missing-panel li>a { text-decoration:underline; text-underline-offset:3px; }
.missing-panel .s-actions { flex-wrap:wrap; }
</style>

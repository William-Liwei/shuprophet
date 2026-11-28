<template>
  <section id="workflow-guide" class="s-panel workflow-guide" aria-labelledby="workflow-guide-title">
    <div class="s-section-heading"><div><h2 id="workflow-guide-title">按步骤自助</h2>
      <p class="s-muted">选择当前页面，查看下一步和需要核对的条件。</p></div></div>
    <label class="s-inline-field">查看页面指南
      <select :value="guide.id" @change="switchGuide($event.target.value)">
        <option v-for="item in WORKFLOW_GUIDES" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
    </label>
    <article :id="guideHash(guide.id).slice(1)" class="guide-body" tabindex="-1" :aria-labelledby="'workspace-guide-step-'+guide.id">
      <h3 :id="'workspace-guide-step-'+guide.id">{{ guide.title }}</h3>
      <ol><li v-for="step in guide.steps" :key="step">{{ step }}</li></ol>
      <p role="note" class="guide-note">{{ guide.reminder }}</p>
      <div class="s-actions"><RouterLink :to="guide.path" class="s-button">返回{{ guide.label }}</RouterLink>
        <RouterLink :to="guide.next" class="s-button primary">{{ guide.nextLabel }}</RouterLink></div>
    </article>
  </section>
</template>
<script setup>
import { computed, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { WORKFLOW_GUIDES, guideFromHash, guideHash } from '../../utils/workspaceGuide.mjs'
const route=useRoute(), router=useRouter()
const guide=computed(()=>guideFromHash(route.hash) || WORKFLOW_GUIDES[0])
function switchGuide(id) {
  const hash=guideHash(id)
  if (hash) router.replace({ path:'/help', hash })
}
watch(()=>route.hash, async hash=>{
  if(!guideFromHash(hash)) return
  await nextTick()
  requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.focus())
},{immediate:true})
</script>
<style scoped>
.workflow-guide { scroll-margin-top: 18px; }
.guide-body { margin-top: 14px; padding: 16px; background: #f1f7f2; border: 1px solid #dce8e0; border-radius: 8px; }
.guide-body h3 { margin: 0 0 10px; }
.guide-body ol { display:grid; gap:8px; padding-inline-start:24px; }
.guide-body .s-actions { flex-wrap:wrap; }
.guide-note { border-inline-start: 3px solid #88b39d; padding-inline-start:10px; color:#3e5a4e; }
</style>

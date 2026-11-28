<template>
  <template v-if="accessibleName">
    <div role="img" :aria-label="accessibleName">
      <v-chart  :option="renderOption" :data-chart-motion="motionReduced ? 'reduced' : 'normal'" autoresize class="studio-chart" aria-hidden="true" :style="{ height: `${height}px` }" />
    </div>
    <details v-if="table" class="evidence-chart-table">
      <summary>查看数据表<span class="evidence-sr-only">：{{ accessibleName }}</span></summary>
      <div class="s-table-wrap evidence-chart-scroll" tabindex="0" :aria-label="accessibleName + ' 数据表'">
        <table class="s-table">
          <caption>{{ accessibleName }}</caption>
          <thead><tr><th scope="col">{{ axisLabel }}</th><th v-for="(heading, i) in table.headers" :key="i" scope="col">{{ heading }}</th></tr></thead>
          <tbody><tr v-for="(row, i) in table.rows" :key="i"><th scope="row">{{ row.label }}</th><td v-for="(value, j) in row.values" :key="j">{{ value }}</td></tr></tbody>
        </table>
      </div>
    </details>
  </template>
  <v-chart v-else  :option="renderOption" :data-chart-motion="motionReduced ? 'reduced' : 'normal'" autoresize class="studio-chart" :style="{ height: `${height}px` }" />
</template>
<script setup>
import { computed, inject, ref } from 'vue'
import { chartMotionOption } from '../../utils/workspacePreferences.mjs'
import { chartEvidenceTable } from './experimentEvidence.mjs'
const props = defineProps({
  option: { type: Object, required: true }, height: { type: Number, default: 280 },
  accessibleName: { type: String, default: '' }, axisLabel: { type: String, default: '位置' },
})
const motionReduced = inject('workspace-reduce-motion', ref(false))
const renderOption = computed(() => chartMotionOption(props.option, motionReduced.value))
const table = computed(() => props.accessibleName ? chartEvidenceTable(props.option) : null)
</script>
<style scoped>
.evidence-chart-table { margin-top: .65rem; color: var(--s-ink, #304b3d); }
.evidence-chart-table summary { width: fit-content; cursor: pointer; }
.evidence-chart-table summary:focus-visible, .evidence-chart-scroll:focus-visible { outline: 2px solid #167563; outline-offset: 3px; }
.evidence-chart-scroll { margin-block: .7rem; max-height: 19rem; overflow: auto; }
.evidence-chart-scroll caption { text-align: left; padding: .65rem; font-weight: 600; }
.evidence-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
</style>

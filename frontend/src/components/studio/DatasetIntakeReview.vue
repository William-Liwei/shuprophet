<template>
  <el-dialog v-model="visible" title="核对 CSV 导入" width="min(680px,94vw)"
    :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy" @closed="$emit('clear')">
    <div v-if="review" class="intake-review">
      <p><strong>待导入：{{ review.candidate.name }}</strong> · {{ number(review.candidate.rows) }} 行</p>
      <p class="s-muted">变量：{{ review.candidate.columns.join('、') }} · {{ ordering[review.candidate.time_order] || '未记录时序依据' }}。文件已由本机基础版校验，尚未加入数据资产。</p>
      <p class="s-chart-note">候选原始 CSV 指纹 <code>{{ review.candidate.source_csv_sha256.slice(0, 12) }}</code> · 数值矩阵指纹 <code>{{ review.candidate.source_sha256.slice(0, 12) }}</code></p>
      <p v-if="conflict" class="s-info-note">找到同一原文件，但现有记录的时间列解释不同。不会将它当作此次配置，也不会覆盖；可手动查看原记录。</p>
      <p v-else-if="exact" class="s-info-note">找到字节完全一致的文件。打开已有记录不添加副本，也不占用名额。</p>
      <p v-else class="s-info-note">保留新文件会单独消耗一个名额，不覆盖旧文件或实验。即使数值矩阵相同，时间列、变量名或原始格式仍可能不同。</p>
      <div v-if="review.matches.length" class="intake-matches" role="list" aria-label="已有相似文件">
        <article v-for="item in review.matches" :key="item.id" role="listitem">
          <header><strong>{{ item.name }}</strong><span class="s-status">{{ item.schema_conflict ? '相同原始字节，不同时间解释' : labels[item.match] }}</span></header>
          <p class="s-muted">{{ number(item.rows) }} 行 · {{ item.columns.join('、') }} · {{ ordering[item.time_order] || '未记录时序依据' }}{{ item.has_experiments ? ' · 已关联实验' : '' }}</p>
          <p class="s-chart-note">原始 CSV 指纹 <code>{{ item.source_csv_sha256.slice(0, 12) }}</code> · 数值矩阵指纹 <code>{{ item.source_sha256.slice(0, 12) }}</code></p>
          <button type="button" class="s-button small" :disabled="busy" @click="$emit('existing', item.id)">打开已有记录</button>
        </article>
      </div>
      <p v-if="!exact && full" class="s-muted">上传名额已用完（{{ review.quota.used }} / {{ review.quota.limit }}）。可先取消并移除未关联实验的文件。</p>
      <p v-else class="s-muted">本机上传 {{ review.quota.used }} / {{ review.quota.limit }} 份。</p>
      <p v-if="issue" class="s-info-note" role="alert">{{ issue }}</p>
    </div>
    <template #footer>
      <button type="button" class="s-button" :disabled="busy" @click="visible = false">取消导入</button>
      <button v-if="!exact && !full" type="button" class="s-button primary" :disabled="busy" @click="$emit('retain')">作为新文件保留</button>
    </template>
  </el-dialog>
</template>
<script setup>
import { computed } from 'vue'
import { number } from './chartOptions'
const visible = defineModel({ type: Boolean, default: false })
const props = defineProps({ review: Object, busy: Boolean, issue: String })
defineEmits(['clear','existing','retain'])
const conflict = computed(() => props.review?.matches.some(x => x.match === 'bytes' && x.schema_conflict))
const exact = computed(() => props.review?.matches.some(x => x.match === 'bytes'))
const full = computed(() => props.review?.quota.used >= props.review?.quota.limit)
const ordering = { ascending:'已核验时间升序', absent:'无时间列', unverified:'时间列未验证' }
const labels = { bytes:'字节完全一致', matrix:'数值矩阵一致，原始字节不同', name:'仅同名，数值矩阵不同' }
</script>
<style scoped>
.intake-review p{margin:.5rem 0;overflow-wrap:anywhere}
.intake-matches{display:grid;gap:.65rem;max-height:43vh;overflow:auto;padding:.2rem}
.intake-matches article{border:1px solid var(--s-line,#ccd9d2);border-radius:.55rem;padding:.65rem .75rem}
.intake-matches header{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;overflow-wrap:anywhere}
.intake-matches button{min-height:38px}
</style>

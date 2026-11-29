<template>
  <section v-if="result.state !== 'none'" class="s-panel dataset-bookmark" aria-labelledby="dataset-bookmark-title">
    <h2 id="dataset-bookmark-title">来自数据集书签</h2>
    <template v-if="result.state === 'found'">
      <p>准确匹配到本工作区的「<strong>{{ result.dataset.name }}</strong>」{{ Number.isSafeInteger(result.dataset.rows) ? '，' + number(result.dataset.rows) + ' 行' : '' }}。尚未切换当前数据集。</p>
      <p v-if="typeof result.dataset.source_sha256 === 'string' && /^[0-9a-f]{64}$/.test(result.dataset.source_sha256)" class="s-muted">来源指纹 {{ result.dataset.source_sha256.slice(0, 12) }}</p>
      <div class="s-actions">
        <button type="button" class="s-button primary" :disabled="checking" @click="$emit('use', result.dataset.id)">打开此数据集</button>
        <button type="button" class="s-button" :disabled="checking" @click="$emit('explore', result.dataset.id)">用此数据进入结构发现</button>
      </div>
    </template>
    <p v-else class="s-muted" role="status">{{ messages[result.state] }}</p>
    <button type="button" class="s-button small" @click="$emit('dismiss')">关闭书签提示</button>
  </section>
</template>
<script setup>
import { number } from './chartOptions'
defineProps({ result:{ type:Object, required:true }, checking:Boolean })
defineEmits(['use','explore','dismiss'])
const messages = {
  invalid:'书签需要唯一的有效数据集标识。未更改，也没有猜测要打开哪份数据。',
  checking:'正在核对工作区中的数据资产。',
  offline:'尚未连接当前工作区，暂不能核对书签。可先检查引擎连接。',
  missing:'当前工作区找不到这条记录。基础版重启后上传项可能失效。没有回退到同名数据，也没有切换当前项。',
  ambiguous:'当前工作区有多条相同标识的记录，不能安全打开。请从下方数据列表核对。',
}
</script>
<style scoped>
.dataset-bookmark h2{margin-top:0}
.dataset-bookmark .s-actions{margin:.7rem 0}
.dataset-bookmark p{overflow-wrap:anywhere}
</style>

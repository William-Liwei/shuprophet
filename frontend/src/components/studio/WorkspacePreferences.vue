<template>
  <section id="workspace-preferences" class="s-panel preferences-panel" tabindex="-1" aria-labelledby="preferences-title">
    <h2 id="preferences-title">工作台偏好</h2>
    <p class="s-muted">只改变这个浏览器中的界面表现，不改实验、上传文件或连接凭据。</p>
    <div class="preferences-fields">
      <label class="s-field">桌面显示密度
        <select :value="preferences.density" @change="updatePreferences({ density: $event.target.value })">
          <option value="comfortable">舒展</option><option value="compact">紧凑</option>
        </select><small>在桌面收拢数据表间距；手机操作按钮不缩小。</small>
      </label>
      <label class="s-field">动画偏好
        <select :value="preferences.motion" @change="updatePreferences({ motion: $event.target.value })">
          <option value="system">跟随系统</option><option value="reduce">减少动画</option>
        </select><small>{{ motionReduced ? '当前减少页面过渡与实验图表动画。' : '当前按系统设置显示页面与图表动画。' }}</small>
      </label>
      <label class="s-field">快捷导航键
        <select :value="preferences.shortcut" @change="updatePreferences({ shortcut: $event.target.value })">
          <option v-for="(item,value) in SHORTCUTS" :key="value" :value="value">{{ item.label }}</option>
        </select><small>输入、下拉选择或使用输入法时不拦截按键。顶部按钮始终可以打开导航。</small>
      </label>
    </div>
    <button type="button" class="s-button" :disabled="isDefault" @click="resetPreferences">恢复界面默认</button>
    <p class="s-muted" role="status">{{ preferenceStatus }}</p>
    <WorkspacePreferenceTransfer />
  </section>
</template>
<script setup>
import WorkspacePreferenceTransfer from './WorkspacePreferenceTransfer.vue'
import { computed, inject } from 'vue'
import { SHORTCUTS } from '../../utils/workspaceShortcuts.mjs'
import { DEFAULT_PREFERENCES } from '../../utils/workspacePreferences.mjs'
const { preferences, motionReduced, preferenceStatus, updatePreferences, resetPreferences } = inject('workspace-preferences')
const isDefault = computed(() => Object.keys(DEFAULT_PREFERENCES).every(k => preferences.value[k] === DEFAULT_PREFERENCES[k]))
</script>
<style scoped>
.preferences-panel { scroll-margin-top: 18px; }
.preferences-fields { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px 18px; margin-bottom: 16px; }
.preferences-fields small { margin-top: 4px; font-weight: 400; color: #4a6057; }
@media (max-width: 600px) { .preferences-fields { grid-template-columns: 1fr; } }
</style>

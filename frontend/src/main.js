import { createApp, defineAsyncComponent } from 'vue'
import { createPinia } from 'pinia'
import { ElDialog, ElIcon } from 'element-plus'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/icon/style/css'
import App from './App.vue'
import router from './router'
import './assets/main.css'
import './assets/studio.css'

const app = createApp(App)

// These routes use the wide UI component surface; the core experiments do not.
const legacy = new Set(['legacy-agent','app','algorithms','solutions','about','community','login','register','profile','user-profile','admin'])
let legacyControls
router.beforeResolve(async to => {
  if (!legacy.has(to.name)) return
  legacyControls ??= import('./legacyUI').then(({ installLegacyUI }) => installLegacyUI(app)).catch(error => {
    legacyControls = undefined
    throw error
  })
  await legacyControls
})

app.use(createPinia())
app.use(router)
app.use(ElIcon)
app.use(ElDialog)
app.component('v-chart', defineAsyncComponent(() => import('./components/EChart.vue')))
app.mount('#app')

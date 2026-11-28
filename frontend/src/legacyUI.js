// Account/showcase pages opt in to their extra controls. Studio routes only
// initialize ElDialog and ElIcon from main.js.
import {
  ElButton, ElCol, ElEmpty, ElForm, ElFormItem, ElImage, ElInput, ElInputNumber,
  ElLoading, ElOption, ElPagination, ElRadioButton, ElRadioGroup, ElRow, ElSelect,
  ElTable, ElTableColumn, ElTabPane, ElTabs, ElTag, ElUpload,
} from 'element-plus'
import * as icons from '@element-plus/icons-vue'
import 'element-plus/dist/index.css'

const controls = [
  ElButton, ElCol, ElEmpty, ElForm, ElFormItem, ElImage, ElInput, ElInputNumber,
  ElLoading, ElOption, ElPagination, ElRadioButton, ElRadioGroup, ElRow, ElSelect,
  ElTable, ElTableColumn, ElTabPane, ElTabs, ElTag, ElUpload,
]

export function installLegacyUI(app) {
  for (const [name, component] of Object.entries(icons)) app.component(name, component)
  for (const control of controls) app.use(control)
}

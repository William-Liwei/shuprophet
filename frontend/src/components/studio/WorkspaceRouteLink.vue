<template>
  <RouterLink :to="to" custom v-slot="{ href, navigate, isExactActive }">
    <a v-bind="$attrs" :href="href" :aria-current="isExactActive ? 'page' : undefined" @click="open($event,navigate)"><slot /></a>
  </RouterLink>
</template>
<script setup>
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'
import { ordinaryWorkspaceActivation } from '../../utils/workspaceNavigationFlow.mjs'
defineOptions({inheritAttrs:false})
defineProps({to:{type:[String,Object],required:true}})
const emit=defineEmits(['navigated'])
const router=useRouter()
async function open(event,navigate) {
  if (!ordinaryWorkspaceActivation(event)) return
  const from=router.currentRoute.value
  const failure=await navigate(event)
  if (failure && !isNavigationFailure(failure,NavigationFailureType.duplicated)) return
  emit('navigated',{from,to:router.currentRoute.value})
}
</script>

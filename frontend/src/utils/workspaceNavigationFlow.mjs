import { guideFromHash } from './workspaceGuide.mjs'
import { qualityHash } from './qualityEvidenceNavigation.mjs'

export function workspaceManagedAnchor(location) {
  return location?.path === '/help'
    ? ['#workspace-pins','#workspace-preferences'].includes(location.hash) || Boolean(guideFromHash(location.hash))
    : location?.path === '/evaluate' && Boolean(qualityHash(location.hash))
}

export function workspaceScrollGoal(to, from, savedPosition) {
  if (workspaceManagedAnchor(to)) return false
  if (savedPosition && Number.isFinite(savedPosition.top) && Number.isFinite(savedPosition.left)) return savedPosition
  if (to.path === from.path) return false
  return { top:0,left:0 }
}

export function shellFocusOn(to, from) {
  if (!to || !from || workspaceManagedAnchor(to) || to.name === 'workspace-missing') return false
  if ((to.path === '/evaluate' || to.path === '/experiments') && typeof to.query?.job === 'string') return false
  return to.path !== from.path || to.fullPath === from.fullPath
}

export function ordinaryWorkspaceActivation(event) {
  return Boolean(event && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
    (event.button === undefined || event.button === 0) &&
    (!event.currentTarget?.getAttribute?.('target') || event.currentTarget.getAttribute('target') === '_self'))
}

export const PREFERENCE_KEY = 'shu-workspace-view-v1'
export const DEFAULT_PREFERENCES = Object.freeze({ density: 'comfortable', motion: 'system', shortcut: 'default' })

export function normalizePreferences(value) {
  return {
    density: value?.density === 'compact' ? 'compact' : DEFAULT_PREFERENCES.density,
    motion: value?.motion === 'reduce' ? 'reduce' : DEFAULT_PREFERENCES.motion,
    shortcut: ['alternate','none'].includes(value?.shortcut) ? value.shortcut : DEFAULT_PREFERENCES.shortcut,
  }
}

export function parsePreferences(raw) {
  if (typeof raw !== 'string' || raw.length > 1024) return { ...DEFAULT_PREFERENCES }
  try { return normalizePreferences(JSON.parse(raw)) } catch { return { ...DEFAULT_PREFERENCES } }
}

export const reducedWorkspaceMotion = (settings, systemPrefersReduced) =>
  settings?.motion === 'reduce' || systemPrefersReduced === true

export function chartMotionOption(option, reduce) {
  if (!reduce || !option) return option
  const quietTooltip = item => item && typeof item === 'object' ? { ...item, transitionDuration: 0 } : item
  return {
    ...option,
    animation: false, animationDuration: 0, animationDurationUpdate: 0,
    ...(option.tooltip ? { tooltip: Array.isArray(option.tooltip) ? option.tooltip.map(quietTooltip) : quietTooltip(option.tooltip) } : {}),
    ...(Array.isArray(option.series) ? { series: option.series.map(item => item && typeof item === 'object'
      ? { ...item, animation: false, animationDuration: 0, animationDurationUpdate: 0 } : item) } : {}),
  }
}

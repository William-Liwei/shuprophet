export const SHORTCUTS = Object.freeze({
  default: { label: 'Ctrl / ⌘ + K', aria: 'Control+K Meta+K' },
  alternate: { label: 'Alt / ⌥ + /', aria: 'Alt+/' },
  none: { label: '关闭键盘快捷键' },
})

export function editableShortcutTarget(event) {
  const target = event.composedPath?.()[0] || event.target
  return Boolean(target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox]'))
}

export function matchesWorkspaceShortcut(event, mode) {
  if (!event || mode === 'none' || !SHORTCUTS[mode] || event.defaultPrevented || event.isComposing ||
      event.repeat || event.shiftKey || event.getModifierState?.('AltGraph') || editableShortcutTarget(event)) return false
  if (mode === 'alternate') {
    // Option+/ can emit a layout-specific printable symbol on macOS.
    return Boolean(event.altKey && !event.ctrlKey && !event.metaKey && (event.code === 'Slash' || event.key === '/'))
  }
  return Boolean((event.ctrlKey || event.metaKey) && !event.altKey && event.key?.toLowerCase() === 'k')
}

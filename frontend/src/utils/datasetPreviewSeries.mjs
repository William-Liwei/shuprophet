export const ALL_PREVIEW_VARIABLES = Symbol('all-preview-variables')
export function datasetPreviewSeries(dataset, choice) {
  const columns = Array.isArray(dataset?.columns) ? dataset.columns : []
  const rows = Array.isArray(dataset?.preview) ? dataset.preview : []
  const selected = choice === ALL_PREVIEW_VARIABLES ? columns : columns.includes(choice) ? [choice] : []
  return {
    labels: rows.map((row, index) => String(row?.timestamp ?? row?.index ?? index + 1)),
    series: selected.map(name => {
      const column = columns.indexOf(name)
      return { name, data: rows.map(row => {
        const value = row?.values?.[column]
        return typeof value === 'number' && Number.isFinite(value) ? value : null
      }) }
    }),
  }
}

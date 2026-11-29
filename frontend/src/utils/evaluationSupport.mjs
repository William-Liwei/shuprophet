import { qualityCoordinates } from './qualityCoordinates.mjs'
const currentMethod = 'basic-resample-noise-v1'
const cap = 180
const integer = (x,min,max) => Number.isSafeInteger(x) && x>=min && x<=max
const number = n => Number.isFinite(n) && n>=0
const knownSplit = new Set(['ascending','generated','absent','unverified'])
const sameColumns = (a,b) => Array.isArray(a) && a.length===b.length && a.every((name,i)=>name===b[i])

export function splitGeometry(rows, window, stride) {
  if (!integer(rows, 1, 20000) || !integer(window,8,256) || !integer(stride,1,256)) return null
  const possible = Math.max(0, Math.floor((rows-window)/stride)+1), windows = Math.min(possible, cap)
  const uniqueRows = windows ? window+(windows-1)*Math.min(window,stride) : 0
  const extent = windows ? window+(windows-1)*stride : 0
  return { rows, possible, windows, uniqueRows, extent, windowPositions: windows*window,
    repeatedPositions:windows*window-uniqueRows, gapRows:extent-uniqueRows, tailRows:rows-extent,
    capSkippedWindows:possible-windows }
}
export function evaluationSupport(result, source, config) {
  if (result?.method!==currentMethod) return { status:'unknown' }
  const split = result.split, recipe = source?.recipeConfig
  const trainRows = split?.train_rows, holdoutRows = split?.holdout_rows
  const columns = result?.columns, window = recipe?.window, stride = recipe?.stride
  if (!knownSplit.has(split?.order) || !integer(trainRows,1,20000) || !integer(holdoutRows,1,20000) || !recipe ||
      !Array.isArray(columns) || !integer(columns.length,1,2) ||
      columns.some(name=>typeof name!=='string'||!name.trim()) ||
      !Number.isSafeInteger(source.train) || !Number.isSafeInteger(source.holdout)) return {status:'incomplete'}
  if (trainRows+holdoutRows>20000 || Math.floor((trainRows+holdoutRows)*4/5)!==trainRows ||
      new Set(columns).size!==columns.length || !sameColumns(recipe.columns,columns) ||
      (result.discovery!==undefined && !source.embedded) ||
      (source.embedded && (source.embedded.config?.window!==window || source.embedded.config?.stride!==stride ||
        !sameColumns(source.embedded.config?.columns,columns) || source.embedded.train_windows!==source.train ||
        source.embedded.holdout_windows!==source.holdout))) return {status:'conflicting'}
  const train = splitGeometry(trainRows,window,stride), holdout = splitGeometry(holdoutRows,window,stride)
  if (!train || !holdout || train.windows!==source.train || holdout.windows!==source.holdout || train.windows<3 || holdout.windows<1)
    return {status:'conflicting'}

  // Basic v1 takes exactly count windows (acceptance_rate 1); no guess from previews or other engines.
  const count=config?.count, sampling=result?.sampling
  const synthetic = integer(count,8,512) && count*window*columns.length<=150000 &&
    count===sampling?.candidates && sampling?.acceptance_rate===1 ? { windows:count, windowPositions:count*window } : null
  const evaluation = result.evaluation
  const rows = columns.map((name,index) => {
    const q = qualityCoordinates(evaluation,index,{basic:true,windowLength:window})
    const complete = (coords,length) => coords.paired===length && coords.total===length
    return { name, index,
      histogram:complete(q.histogram,12),
      distance:q.wasserstein!==null,
      acf:complete(q.acf,Math.min(12,window-1)),
      spectrum:q.sampledFrequency && complete(q.spectrum,2**Math.ceil(Math.log2(window))/2) }
  })
  const distinguish = (reported, key, max=Infinity) => {
    const n=rows.filter(row=>row[key]).length
    return number(reported) && reported<=max ? (n ? 'recorded' : 'summary-only') : n ? 'inconsistent' : 'unavailable'
  }
  return { status:'verified', window, stride, train, holdout, synthetic, columns:rows,
    summaries:{ distance:distinguish(evaluation?.wasserstein_mean,'distance'), acf:distinguish(evaluation?.acf_mae,'acf',2),
      spectrum:distinguish(evaluation?.spectral_js_distance,'spectrum',1) } }
}

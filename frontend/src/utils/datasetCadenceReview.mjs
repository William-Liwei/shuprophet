// Copy only the public fields of the local Basic cadence-evidence schema.
const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max
const decimal = (value, signed = false) =>
  typeof value === 'string' && value.length <= 54 &&
  (signed ? /^-?[0-9]+(?:\.[0-9]+)?$/ : /^[0-9]+(?:\.[0-9]+)?$/).test(value) &&
  Number(value) !== 0 && Number.isFinite(Number(value))

export function datasetCadenceReview(dataset) {
  const order = dataset?.time_order
  if (order === 'absent') return {state:'no-column'}
  if (order === 'unverified') return {state:'unverified'}
  const c = dataset?.cadence, d = c?.inspection
  if (order !== 'ascending' || !['seconds','time_column_units'].includes(c?.unit) ||
      !count(c?.intervals,19999) || c.intervals < 1 || c.intervals !== dataset.rows - 1 ||
      !['regular','irregular'].includes(c.status) || d?.version !== 1 ||
      d.max_locations_per_direction !== 16 || !Array.isArray(d.locations) || d.locations.length > 32 ||
      !Array.isArray(d.frequency) || d.frequency.length < 1 || d.frequency.length > 6 ||
      !count(d.other_intervals,c.intervals)) return {state:'unavailable'}
  const total = c.intervals
  if (d.frequency.some(row => !decimal(row?.interval) || !count(row?.count,total) || row.count < 1) ||
      new Set(d.frequency.map(row=>row.interval)).size !== d.frequency.length ||
      d.frequency.reduce((sum,row)=>sum+row.count,0) + d.other_intervals !== total) return {state:'unavailable'}
  const typical = c.typical
  if (typical === null) {
    if (c.status !== 'irregular' || c.outside_typical !== null || d.longer_count !== null || d.shorter_count !== null ||
        d.locations.length || d.frequency.some(row => row.count*2 > total)) return {state:'unavailable'}
  } else if (!decimal(typical) || !count(d.longer_count,total) || !count(d.shorter_count,total) ||
      d.longer_count + d.shorter_count !== c.outside_typical ||
      (total-c.outside_typical)*2 <= total || (c.status === 'regular') !== (c.outside_typical === 0) ||
      !d.frequency.some(row => row.interval === typical && row.count === total-c.outside_typical)) return {state:'unavailable'}
  const seen = new Set()
  for (const r of d.locations) {
    const line = n => Number.isSafeInteger(n) && n >= 2
    if (!['longer','shorter'].includes(r?.direction) || !line(r.from_csv_line) || !line(r.to_csv_line) ||
        r.to_csv_line <= r.from_csv_line || seen.has(r.from_csv_line) || !decimal(r.interval) ||
        !decimal(r.deviation,true) || r.deviation.startsWith('-') !== (r.direction === 'shorter')) return {state:'unavailable'}
    seen.add(r.from_csv_line)
  }
  if (typical !== null && ['longer','shorter'].some(key=>d.locations.filter(row=>row.direction===key).length!==Math.min(d[key+'_count'],16)))
    return {state:'unavailable'}
  return {state:'ready',report:{
    version:1, unit:c.unit, intervals:total, typical,
    longer_count:d.longer_count, shorter_count:d.shorter_count, other_intervals:d.other_intervals,
    max_locations_per_direction:16, frequency:d.frequency.map(({interval,count})=>({interval,count})),
    locations:d.locations.map(({direction,from_csv_line,to_csv_line,interval,deviation})=>({direction,from_csv_line,to_csv_line,interval,deviation})),
  }}
}

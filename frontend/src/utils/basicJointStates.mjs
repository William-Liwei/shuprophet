const method='training-joint-tertile-occupancy-v1', sides=['train','holdout','synthetic']
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const cut=x=>Array.isArray(x)&&[1,2].includes(x.length)&&x.every(Number.isFinite)&&(x.length===1||x[0]<x[1])
const valid=(x,n,m,total)=>Array.isArray(x)&&x.length===n&&x.every(row=>Array.isArray(row)&&row.length===m&&row.every(count))
 &&x.flat().reduce((a,b)=>a+b,0)===total
export function variation(a,b){
 const an=a.flat().reduce((x,y)=>x+y,0),bn=b.flat().reduce((x,y)=>x+y,0)
 const runs=row=>[row.map(r=>r.reduce((x,y)=>x+y,0)),row[0].map((_,j)=>row.reduce((s,r)=>s+r[j],0))]
 const tv=(x,y)=>x.reduce((s,v,i)=>s+Math.abs(v/an-y[i]/bn),0)/2
 const ma=runs(a), mb=runs(b)
 return {joint:tv(a.flat(),b.flat()),marginal:[tv(ma[0],mb[0]),tv(ma[1],mb[1])]}
}
export function exactJoint(e,{columns,window,stride,train,holdout,synthetic}={}){
 if(!e||e.method!==method||!digest(e.source_sha256)||!Array.isArray(columns)||![1,2].includes(columns.length)||
    !Array.isArray(e.columns)||e.columns.length!==columns.length||!e.columns.every((x,i)=>typeof x==='string'&&x===columns[i])||
    !count(window)||window<8||window>256||window!==e.window||!count(stride)||stride<1||stride!==e.stride)return null
 const base={method,source_sha256:e.source_sha256,columns:[...columns],window,stride,status:e.status}
 if(columns.length===1) return e.status==='single-channel'?base:null
 if(!count(train)||train<3||!count(holdout)||holdout<1||!count(synthetic)||synthetic<8||synthetic>512)return null
 const unique=n=>window+(n-1)*Math.min(window,stride)
 if(e.calibration_rows!==unique(train))return null
 if(e.status==='flat-training')return Array.isArray(e.flat)&&e.flat.length>0&&new Set(e.flat).size===e.flat.length&&e.flat.every(name=>columns.includes(name))
   ?{...base,flat:[...e.flat]}:null
 if(e.status!=='measured'||e.holdout_distinct_rows!==unique(holdout)||!Array.isArray(e.cuts)||
   e.cuts.length!==2||!e.cuts.every(cut))return null
 const totals={train:unique(train),holdout:holdout*window,synthetic:synthetic*window}
 const n=e.cuts[0].length+1, m=e.cuts[1].length+1
 if(!sides.every(k=>e.totals?.[k]===totals[k]&&valid(e.matrices?.[k],n,m,totals[k])))return null
 const matrices=Object.fromEntries(sides.map(key=>[key,e.matrices[key].map(row=>[...row])]))
 const tv=variation(matrices.holdout,matrices.synthetic)
 if(!Number.isFinite(e.tv?.joint)||Math.abs(e.tv.joint-tv.joint)>1e-12||
  !Array.isArray(e.tv.marginal)||e.tv.marginal.length!==2||!e.tv.marginal.every((x,i)=>Number.isFinite(x)&&Math.abs(x-tv.marginal[i])<=1e-12))return null
 return {...base,calibration_rows:totals.train,holdout_distinct_rows:unique(holdout),cuts:e.cuts.map(x=>[...x]),matrices,totals,tv}
}
export function emphasizedCell(exact,r,c){
 if(exact?.status!=='measured'||!count(r)||!count(c)||r>exact.cuts[0].length||c>exact.cuts[1].length)return null
 const counts=Object.fromEntries(sides.map(k=>[k,exact.matrices[k][r][c]]))
 const shares=Object.fromEntries(sides.map(k=>[k,counts[k]/exact.totals[k]]))
 return {a_band:r+1,b_band:c+1,counts,shares,difference:shares.synthetic-shares.holdout}
}
export function jointFile(exact,r,c,job){
 const selected=emphasizedCell(exact,r,c)
 if(!selected||typeof job!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(job))return null
 return {kind:'shuprophet-joint-state-evidence',version:1,experiment:job,...exact,selected,
  notes:'Train-only tertiles use distinct selected training rows. Equal cuts collapse; ties are assigned to the lower band. Holdout and synthetic window visits are not paired; overlapping holdout visits are not independent.'}
}

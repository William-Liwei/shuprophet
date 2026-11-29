const method='fixed-holdout-quarter-leave-block-out-v1', floor=2, minPeriods=3
export const stressMeasures={level:'窗均值',step:'平均相邻步幅'}
const count=x=>Number.isSafeInteger(x)&&x>=0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const finite=Number.isFinite
const add=a=>a.reduce((x,y)=>x+y,0)
export function blockGeometry(train,hold,w,stride,n){
 const edges=Array.from({length:5},(_,i)=>Math.floor(hold*i/4))
 const blocks=edges.slice(1).map((end,i)=>({start:train+edges[i]+1,end:train+end,first:null,last:null,used:0}))
 const excluded={overlap:0,boundary:0}
 for(let i=0;i<n;i++){
  const start=i*stride+train+1, end=start+w-1, b=blocks.find(x=>x.start<=start&&x.end>=start)
  if(!b||end>b.end)excluded.boundary++
  else if(b.last!==null&&start<=b.last)excluded.overlap++
  else { b.first??=start;b.last=end;b.used++ }
 }
 return {blocks,excluded}
}
function checkStats(v,blocks,kind){
 if(!v||!finite(v.synthetic)||kind==='step'&&v.synthetic<0||
  !Array.isArray(v.holdout_means)||v.holdout_means.length!==4||!Array.isArray(v.dropped)||v.dropped.length!==4)return null
 const support=blocks.map(b=>b.used>=floor?b.used:0)
 const eligible=support.filter(x=>x>0).length, values=v.holdout_means
 if(!values.every((x,i)=>support[i]?(finite(x)&&(kind!=='step'||x>=0)):x===null))return null
 const tolerance=Math.max(1,Math.abs(v.synthetic),...values.map(x=>Math.abs(x??0)))*1e-12
 const close=(a,b)=>a===null?a===b:finite(b)&&Math.abs(a-b)<=tolerance
 const gap=(skip=-1)=>{
  const n=add(support.filter((_,i)=>i!==skip))
  return n?v.synthetic-add(values.map((x,i)=>i!==skip?(x??0)*support[i]:0))/n:null
 }
 if(!close(gap(),v.gap))return null
 if(!v.dropped.every((x,i)=>close(eligible>=minPeriods&&support[i]?gap(i):null,x)))return null
 const intervals=v.dropped.filter(x=>x!==null)
 if(intervals.length ? !Array.isArray(v.range)||v.range.length!==2||v.range[0]!==Math.min(...intervals)||v.range[1]!==Math.max(...intervals) : v.range!==null)return null
 return {synthetic:v.synthetic,holdout_means:[...values],gap:v.gap,dropped:[...v.dropped],range:v.range?[...v.range]:null}
}
export function exactBlockStress(e,{columns,channel,window,stride,split,holdout,synthetic}={}){
 const a=split?.train_rows,b=split?.holdout_rows
 if(!e||e.method!==method||!digest(e.source_sha256)||!count(a)||a<1||!count(b)||b<8||a+b>20000||
   !count(window)||window<8||window>256||e.window!==window||!count(stride)||stride<1||stride>256||e.stride!==stride||
   !count(holdout)||holdout<1||holdout!==Math.min(180,Math.max(0,Math.floor((b-window)/stride)+1))||holdout!==e.selected_holdout||
   !count(synthetic)||synthetic<8||synthetic>512||e.synthetic_windows!==synthetic||e.min_windows!==floor||e.min_periods!==minPeriods||
   !Array.isArray(columns)||![1,2].includes(columns.length)||!count(channel)||channel>=columns.length||
   !Array.isArray(e.variables)||e.variables.length!==columns.length||
   !e.variables.every((v,i)=>typeof columns[i]==='string'&&v?.variable===columns[i]))return null
 const {blocks,excluded}=blockGeometry(a,b,window,stride,holdout)
 if(!Array.isArray(e.blocks)||e.blocks.length!==4||!blocks.every((block,i)=>Object.keys(block).every(k=>e.blocks[i]?.[k]===block[k]))||
   e.excluded?.overlap!==excluded.overlap||e.excluded?.boundary!==excluded.boundary)return null
 const v=e.variables[channel], level=checkStats(v.level,blocks,'level'),step=checkStats(v.step,blocks,'step')
 return level&&step?{method,source_sha256:e.source_sha256,variable:v.variable,window,stride,blocks,excluded,selected_holdout:holdout,
     synthetic_windows:synthetic,min_windows:floor,min_periods:minPeriods,measures:{level,step}}:null
}
export function stressFile(e,k,i,id){
 if(!e||!Object.hasOwn(stressMeasures,k)||!count(i)||i>=4||typeof id!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(id))return null
 const {measures,...scope}=e,m=measures[k]
 return {kind:'shuprophet-block-sensitivity-evidence',version:1,experiment:id,...scope,
   selected:{measure:k,block:i+1,summary:m},
   notes:'Fixed chronological quarters in the holdout, non-overlap within windows. Leave-one-period range is a deterministic sensitivity check, not a confidence interval.'}
}

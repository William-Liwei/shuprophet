export const PAGE_SIZES=[10,20,40]
export const INDEX_QUERY_KEYS=['indexView','indexKind','indexStatus','indexSort','indexSize']
const kinds=['discover','generate']
const states=['queued','running','completed','failed']
const sorts=['newest','oldest','active']
const allowed=(list,value,fallback)=>list.includes(value)?value:fallback
export function experimentIndexLink({kind,status,sort,pageSize}){
 return {
  indexView:'1',
  indexKind:allowed(kinds,kind,undefined),
  indexStatus:allowed(states,status,undefined),
  indexSort:allowed(sorts,sort,'newest'),
  indexSize:allowed(PAGE_SIZES,pageSize,20).toString(),
 }
}
export function readExperimentIndexLink(query){
 if(query.indexView!=='1')return null
 return {
  kind:allowed(kinds,query.indexKind,''),status:allowed(states,query.indexStatus,''),
  sort:allowed(sorts,query.indexSort,'newest'),
  pageSize:allowed(PAGE_SIZES.map(String),query.indexSize,'20')*1,
 }
}
export function indexPage(records,page,size){
 const width=allowed(PAGE_SIZES,size,20)
 const pages=Math.max(1,Math.ceil(records.length/width))
 const selected=Math.min(Math.max(1,Number.isSafeInteger(page)?page:1),pages)
 const offset=(selected-1)*width
 const items=records.slice(offset,offset+width)
 return {page:selected,pages,items,first:items.length?offset+1:0,last:offset+items.length}
}
export function anonymousIndexCounts(rows){
 const groups=[...kinds,'other'].map(kind=>({kind,count:0,by_status:Object.fromEntries([...states,'other'].map(state=>[state,0]))}))
 for(const row of rows){
  const r=groups.find(item=>item.kind===row.kind)??groups.at(-1)
  const state=allowed(states,row.status,'other')
  r.count++;r.by_status[state]++
 }
 return {schema:'shuprophet-index-counts-v1',scope:'current_filtered_visible_index_all_pages_not_archive',records:rows.length,groups}
}

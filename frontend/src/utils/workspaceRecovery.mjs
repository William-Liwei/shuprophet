import { workspaceDestinations } from './workspaceNavigation.mjs'

function editDistance(a,b) {
  let previous = Array.from({length:b.length+1},(_,index)=>index)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++) next[j]=Math.min(previous[j]+1,next[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1))
    previous=next
  }
  return previous[b.length]
}

export function likelyWorkspaceDestinations(path) {
  // Only compare short single-segment page slugs. Never accept a URL or route query/fragment.
  if (typeof path!=='string' || !/^\/[a-z-]{3,32}\/?$/i.test(path)) return []
  const slug=path.slice(1).replace(/\/$/,'').toLowerCase()
  return workspaceDestinations.filter(item=>item.path!=='/').map(item=>({
    item, score:editDistance(slug,item.path.slice(1)),
  })).filter(row=>row.score>0 && row.score<=(slug.length>=6?2:1))
    .sort((a,b)=>a.score-b.score).slice(0,3).map(row=>row.item)
}

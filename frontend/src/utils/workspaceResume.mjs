import { isJobId, jobDatasetId } from './studioLineage.mjs'
const chronological = job => Date.parse(job?.created) || 0
export const recentRuns = (jobs, limit = 4) => [...jobs].filter(job => isJobId(job?.id))
  .sort((a,b) => chronological(b) - chronological(a)).slice(0, limit)

export function recentDestination(job, hasDataset) {
  if (!isJobId(job?.id)) return null
  if (job.kind === 'generate' && job.status === 'completed') return { path: '/evaluate', query: { job: job.id } }
  if (job.kind === 'discover' && hasDataset) return { path: '/discover', select: true }
  return { path: '/experiments', query: { job: job.id } }
}

export function nextWorkspaceAction(dataset, allJobs) {
  if (!dataset?.id) return { title: '为实验选择数据', detail: '可导入 CSV 或载入内置样例。', label: '前往数据集', path: '/datasets' }
  const related = recentRuns(allJobs.filter(job => jobDatasetId(job, allJobs) === dataset.id), allJobs.length)
  const active = related.find(job => ['running', 'queued'].includes(job.status))
  if (active) return { job: active, title: '查看执行中的实验', detail: '返回原任务查看进度，不需要重复提交。', label: '查看实验进度' }
  if (related[0]?.status === 'failed') {
    return { job: related[0], title: '排查最近失败的实验', detail: '打开原任务和参数，先定位问题再尝试重跑。', label: '查看失败原因' }
  }
  const generated = related.find(job => job.kind === 'generate' && job.status === 'completed')
  if (generated) return { job: generated, title: '查看已完成的报告', detail: '打开原生成任务，可以继续核对质量与导出证据。', label: '打开质量报告' }
  const structure = related.find(job => job.kind === 'discover' && job.status === 'completed')
  if (structure) return { job: structure, path: '/generate', title: '准备生成候选数据', detail: '用此结构实验作为来源，选择整体分布或特定模式。', label: '继续数据生成' }
  return { title: '开始发现结构', detail: '先检查此数据的窗口和变量，再决定如何生成候选。', label: '前往结构发现', path: '/discover' }
}

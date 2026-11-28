export const WORKFLOW_GUIDES = Object.freeze([
  { id:'overview', path:'/', label:'工作台', title:'开始第一个实验',
    steps:['首次使用可选能源负荷或设备传感器，再点「开启交互演示」。','已有数据时，从「继续你的实验」进入当前适合的操作。','报告或旧任务从「最近实验」打开，每条记录都有自己的实验编号。'],
    next:'/datasets', nextLabel:'去选数据',
    reminder:'内置样例为模拟数据，不需要上传文件。' },
  { id:'datasets', path:'/datasets', label:'数据集', title:'先确认数据来源与列',
    steps:['载入内置样例，或在允许上传的工作区导入 CSV。','核对文件表头、变量顺序和数据预览；时序数据尽量保留原始顺序。','选择一条数据记录，然后点「探索」。'],
    next:'/discover', nextLabel:'去看结构发现',
    reminder:'公开站点不能处理真实 CSV；不要把敏感源数据发到公开 Issue。' },
  { id:'discover', path:'/discover', label:'结构发现', title:'决定用多长的一段数据发现模式',
    steps:['先选择数据集；看窗口长度、步长和分析变量是否合理。','确认训练与留出提示后提交，等待实验完成。','对照各模式的代表窗口。要继续补样，可从此实验进入数据生成。'],
    next:'/generate', nextLabel:'去准备生成候选',
    reminder:'模式按本次分析规则分组。不同实验的模式编号不能直接等同。' },
  { id:'generate', path:'/generate', label:'数据生成', title:'从指定结构实验生成候选',
    steps:['核对「源结构实验」对应的是你想复用的那次发现。','按问题选择整体分布或特定模式，并检查窗口数量、随机种子、变化幅度。','提交任务后查看进度，成功后打开该任务的质量报告。'],
    next:'/evaluate', nextLabel:'去查看质量报告',
    reminder:'生成候选为相互独立的窗口，不应当作一条连续时间序列。' },
  { id:'evaluate', path:'/evaluate', label:'质量评估', title:'验证差异，再决定是否复用',
    steps:['先确认报告编号、来源实验和使用的变量，而不是只看图表相似度。','核对留出结果、数据范围和覆盖率。缺少指标时应视为未测，不是零。','保存结果时导出 ZIP，并检查是否包含报告、数据和清单。'],
    next:'/experiments', nextLabel:'去查原实验记录',
    reminder:'时序或分布相似并不证明下游有效，也不构成匿名或隐私保证。' },
  { id:'experiments', path:'/experiments', label:'实验记录', title:'找回原来的实验，不替换为最新一条',
    steps:['用实验名称、原编号或来源找记录；没有在列表里可尝试按完整编号打开。','确认源数据和上游发现记录。如果看不到，先检查工作区是否正确。','在实际实验比较完成前不要把未计算的指标当成结果。'],
    next:'/evaluate', nextLabel:'去看质量评估',
    reminder:'本机基础版重启不会保留实验记录。结束前请导出仍要复核的结果。' },
  { id:'assistant', path:'/assistant', label:'交互助手', title:'让助手解释已有证据',
    steps:['确认当前选中的数据集与实验。','可请助手解释模式或报告。若没有配置助手，仍可在结构发现与质量评估手动查看。','重要结论回到图表、指标和报告核对；不用为了让助手工作而粘贴密钥。'],
    next:'/evaluate', nextLabel:'去核对现有报告',
    reminder:'助手不能代替实际验证，也不会直接创建实验任务。' },
])
const byPath = new Map(WORKFLOW_GUIDES.map(item => [item.path,item]))
const byHash = new Map(WORKFLOW_GUIDES.map(item => ['#workflow-'+item.id,item]))

export function contextualHelpTarget(path) {
  const source = typeof path === 'string' ? byPath.get(path) : null
  return source ? {path:'/help',hash:'#workflow-'+source.id} : null
}
export const guideFromHash = hash => byHash.get(hash) || null
export const guideHash = id => WORKFLOW_GUIDES.some(item=>item.id===id) ? '#workflow-'+id : ''

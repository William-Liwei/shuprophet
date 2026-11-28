// Static routes and useful search vocabulary. No jobs, uploaded names or tokens enter this index.
export const workspaceDestinations = Object.freeze([
  { path:'/', name:'工作台', en:'Overview', keywords:'首页 首页导航 继续 实验 开始 dashboard home' },
  { path:'/datasets', name:'数据集', en:'Datasets', keywords:'CSV 上传 导入 样例 数据资产 samples input import upload' },
  { path:'/discover', name:'结构发现', en:'Discover', keywords:'分组 模式 聚类 窗口 原型 structure clusters windows' },
  { path:'/generate', name:'数据生成', en:'Generate', keywords:'合成 加噪 补样 候选 覆盖 synthesis synthetic' },
  { path:'/evaluate', name:'质量评估', en:'Evaluate', keywords:'质量报告 留出 导出 下载 证据 zip report evidence holdout export' },
  { path:'/experiments', name:'实验记录', en:'Experiments', keywords:'历史 任务 按编号 搜索 档案 job history index records' },
  { path:'/assistant', name:'交互助手', en:'Assistant', keywords:'对话 问答 模型 chat llm' },
  { path:'/research', name:'科研与产品愿景', en:'Research', keywords:'论文 研究 路线 APCL SDFlow KDD NeurIPS papers' },
  { path:'/algorithms', name:'研究文库', en:'Library', keywords:'算法 文献 参考 algorithm bibliography' },
  { path:'/tools', name:'下游预测工具', en:'Tools', keywords:'预测 基线 模型 外部数据 forecast downstream baseline' },
  { path:'/help', name:'连接与自助排查', en:'Help', keywords:'引擎 令牌 错误 端口 本地运行 启动连接 troubleshooting token setup engine' },
])
const clean = query => typeof query === 'string' ? query.normalize('NFKC').trim().toLocaleLowerCase().slice(0, 120) : ''

export function findWorkspaceDestination(input) {
  const words = clean(input).split(/\s+/).filter(Boolean)
  if (!words.length) return workspaceDestinations
  return workspaceDestinations.map(item => {
    const name = clean(item.name), en = clean(item.en), keys = clean(item.keywords)
    let score = 0
    for (const w of words) {
      if (name === w || en === w) score += 10
      else if (name.startsWith(w) || en.startsWith(w)) score += 6
      else if (name.includes(w) || en.includes(w)) score += 4
      else if (keys.includes(w)) score += 2
      else return null
    }
    return { score, item }
  }).filter(Boolean).sort((a,b)=>b.score-a.score).map(x=>x.item)
}

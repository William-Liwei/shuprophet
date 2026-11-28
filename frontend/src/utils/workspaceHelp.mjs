export const START_COMMANDS = Object.freeze({
  posix: 'python3 scripts/start_local.py',
  windows: 'py -3 scripts/start_local.py',
  alternate: 'python3 scripts/start_local.py --port 8081',
})

export function workspaceConnectionState({ loading, authRequired, connected, capabilities }) {
  if (loading) return { code: 'checking', title: '正在检测引擎', detail: '正在加载当前工作区的数据和实验记录。' }
  if (authRequired) return { code: 'token', title: '此工作区需要访问令牌', detail: '从此工作区的管理者处获取令牌。不要把令牌粘贴到公开问题、日志或截图。' }
  if (!connected) return { code: 'offline', title: '尚未连接引擎', detail: '如果你在本地运行，先保持启动命令的窗口打开，再重试连接。静态宣传页不提供实验引擎。' }
  if (capabilities?.engine === 'basic') return { code: 'basic', title: '鼠先知引擎-基础版已连接', detail: '可在本机跑数据实验。若未接入私有引擎或助手，请以页面实际显示的功能为准。' }
  if (capabilities?.engine === 'private') return { code: 'private', title: '鼠先知引擎-私有版已连接', detail: '以当前工作区实际显示的权限和功能为准。' }
  return { code: 'connected', title: '引擎已连接', detail: '当前服务未声明具体类型。可打开数据集页查看可用的实验入口。' }
}

export function reportReadFailure(error){
 const status=error?.response?.status
 return status===401?'auth':status===403?'forbidden':status===404?'missing':status===429?'busy':'retry'
}
const unavailable={
 invalid:['实验记录链接无效','此链接缺少一个可确认的完整实验编号，或包含重复编号。未读取其他实验。'],
 auth:['实验报告需要访问权限','请核对本工作区的连接和访问权限。未读取或改动其他实验。'],
 forbidden:['当前工作区不能读取此实验','服务器拒绝读取此准确编号。请检查权限；页面不会用其他报告代替。'],
 missing:['找不到此生成实验','当前工作区没有返回此准确编号。记录可能已移除、重启后丢失，或不属于此工作区；不会猜测其他记录。'],
 busy:['服务暂时限制读取此报告','稍等后重试同一实验。不会重新生成、也不会改动记录。'],
 retry:['暂时无法读取这份报告','可重试原编号。不会启动新的实验或切换数据集。'],
 offline:['尚未连接到实验服务','先检查当前工作区连接，再重试此准确实验。'],
 loading:['正在加载实验记录','正在核对此链接指定的实验；不读取其他报告。'],
 wrong:['此链接不是生成实验','这里仅显示生成实验的质量报告。可打开同一编号的实验记录。'],
 pending:['这份生成报告尚未就绪','可读取此原任务的最新状态，不会重复提交。'],
 failed:['这次生成没有完成','可打开此原实验查看失败信息；不会以另一份报告补位。'],
 noReport:['此实验未提供可显示的评估报告','可重新读取此原记录，或尝试下载该编号的归档；不会拿其他报告代替。'],
 idle:['等待一份可检验的生成实验','完成数据生成后，评估结果会在这里显示。'],
}
export const blockedReportStates=new Set(['auth','forbidden','missing','busy','retry','offline','wrong','invalid'])
export function reportEmptyState({pinned,valid,loading,connected,authRequired,phase,job}){
 let state='idle'
 if(pinned&&!valid)state='invalid'
 else if(pinned&&authRequired)state='auth'
 else if(loading||pinned&&phase==='loading')state='loading'
 else if(pinned&&blockedReportStates.has(phase))state=phase
 else if(pinned&&!connected)state='offline'
 else if(job?.status==='completed')state='noReport'
 else if(job?.status==='failed')state='failed'
 else if(['queued','running'].includes(job?.status))state='pending'
 else if(pinned)state='missing'
 const [title,detail]=unavailable[state]
 return {state,title,detail,retry:pinned&&connected&&['retry','busy','pending','noReport'].includes(state),
  help:pinned&&['auth','forbidden','offline'].includes(state),record:pinned&&['wrong','failed'].includes(state)}
}

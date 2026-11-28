# 鼠先知引擎 · Data Studio API

前缀：`/api/studio`。响应为 JSON。受保护的工作区使用 `X-Studio-Token` 请求头；令牌不放在 URL 中。

| 方法与路径 | 用途 |
| --- | --- |
| `GET /capabilities` | 引擎版本、可用任务、数据限制 |
| `GET /datasets` | 数据资产与内置示例目录 |
| `POST /datasets/demo` | `{ "demo": "energy" }` 或 `equipment`，载入示例 |
| `POST /datasets/upload` | multipart 表单 `file`，上传 UTF-8 CSV |
| `POST /discover` | 提交结构发现任务，返回 HTTP 202 与实验记录 |
| `POST /generate` | 提交生成和评估任务，返回 HTTP 202 |
| `GET /jobs` | 最近实验记录 |
| `GET /jobs/{id}` | 任务状态与结果 |
| `GET /jobs/{id}/export` | 下载已完成生成实验的 ZIP 数据包 |
| `POST /assistant` | `{ "message": "问题", "dataset_id": "<id>", "discovery_id": "<id>", "generation_id": "<id>" }`，后三项可省略，返回基于工作区的解释与导航建议 |

结构发现请求：

```json
{ "dataset_id": "<id>", "window": 48, "stride": 48, "seed": 42, "columns": ["load_kw", "temperature_c"] }
```

生成请求：

```json
{ "discovery_id": "<id>", "count": 96, "seed": 42, "target": null, "strength": 0.08 }
```

`target` 为 `null` 时探索整体分布；指定已发现的模式 ID 时执行定向扩充。窗口长度 8–256，生成数量 8–512。每个合成窗口独立，CSV 导出中的 `sample_id` 与 `step` 明确标识边界。

任务状态：`queued` → `running` → `completed` / `failed`。完成后 `result` 包含鼠先知引擎的结构或生成/评估结果。错误响应使用 `{ "error": "可显示的信息" }`，常见 HTTP 状态为 400、401、404、413。

ZIP 包含 `synthetic.csv`、`report.html`、`report.json` 与 `manifest.json`。清单记录来源指纹、实验配置、引擎版本和各交付文件 SHA-256。HTML 可直接用浏览器阅读或打印为 PDF。

本地启动未安装私有引擎时会自动使用鼠先知引擎-基础版，capabilities 返回 `engine: "basic"`。基础版按原始行序取后 20% 作独立留出，用首值分组及训练窗口重采样加种子噪声，显示实际分布、模式覆盖、窗口内自相关和功率谱对照。完全重复率按 CSV 四位小数精度计算，不是隐私认证；常量序列的相关与频谱指标未定义，不填零。带单个可识别、可解析的时间列（ISO 日期时间或数值）时，必须严格升序，基础版不会自动重排。可验证时间列还会检查间隔；不规则序列仍按原观测步数建窗，提示但不自动补点或重采样。无时间列或无法解析时仍可实验，但标注为行序切分，不视为已验证的时间留出。导出中的 `source_sha256` 仍是数值矩阵指纹；`source_csv_sha256`（仅上传文件）是原始 CSV 字节指纹。工作区只在进程内保留，请按需导出。私有部署明确返回 `engine: "private"` 时，界面显示「鼠先知引擎-私有版」；未声明类型的服务只显示已连接。

正式模型的服务内部实现与模型适配接口属于鼠先知引擎-私有版，不通过公开 API 暴露。APCL / SDFlow 的产品化接入使用同一产品接口，前端无需依赖具体模型实现。

## 复现实验与核验导出

1. **固定来源。** 在数据集页选择同一原始 CSV，或使用同一内置示例（`energy` / `equipment`）。记录来源指纹、数据集 ID 和 `GET /capabilities` 显示的引擎版本。文件显示名相同并不能证明内容相同；在其他工作区重新导入时，用该工作区返回的 ID。
2. **固定发现配置。** 保存实际提交的 `columns`（包括顺序）、`window`、`stride` 和 `seed`。`POST /discover` 返回 202 只说明已接受，使用 `GET /jobs/{id}` 查看状态。成功后保存结构实验 ID，并记录训练和独立留出窗口数；如果任务失败，先查错误，不把失败记录当作实验结果。
3. **固定生成配置。** 选中指定的已完成结构实验，记录 `discovery_id`、`count`、`seed`、`strength` 和 `target`。整体分布用 `target: null`；定向扩充用本次结构实验中的模式 ID，不从其他实验照搬模式编号。只改变一个实验变量时，把原配置与两次任务 ID 一起保留。
4. **核验交付。** 从已完成生成任务导出 ZIP，保留原件。基础版的清单内嵌来源结构实验的有序变量、窗口长度／步长、实际窗口数、切分依据及生成方法标识；解压后的 `report.html` 无需联网即可阅读。基础版导出不会复制界面中的原始留出曲线；合成数据、汇总统计及指纹仍可反映源数据，分享前请审查。核对 `manifest.json` 的引擎版本、来源指纹和配置，再把清单中记录的各交付文件 SHA-256 与解压后文件逐项对比。读取 `synthetic.csv` 时，以 `sample_id` 分组并按 `step` 排序，不把独立窗口拼成长序列。分享前确认有权公开数据与报告，不分享访问令牌。
5. **解释差异。** 优先在同一留出设置比较真实、合成和混合训练表现，同时查看分布、时序和近邻复制指标。定向扩充有意改变覆盖比例，不应只凭总体分布差异判断失败。近邻检查不是隐私认证；同一种子也不保证跨引擎版本字节相同。

基础版可在离线环境用 `python scripts/verify_basic_export.py 实验.zip` 检查清单、报告和样本边界是否一致。如果有原始上传文件，用 `--source-csv 原始.csv` 核对字节指纹；有通过可信渠道收到的 ZIP 指纹时可传入 `--zip-sha256 指纹`。清单自带的哈希不是签名，核验通过不证明报告发布者身份，也不证明预测效用。

**不启动工作台复跑**：`python scripts/replay_basic_export.py 实验.zip` 复跑内置样例；上传文件实验必须另传 `--source-csv 原始.csv`。它先校验归档，并要求来源指纹、变量与切分一致，再使用原种子执行；输出 CSV SHA-256 是否逐字节匹配及不同指标，不解压或执行归档内容，不写入实验或数据。不匹配使用退出码 2，无法打开或无完整配方为 1。ZIP 时间戳与实验编号并不参与生成 CSV 的比较；同样的数据和方法也不应把跨版本复现当作保证。

基础版本机最多保留 24 个上传 CSV，内置样例不占名额。上传相同字节会复用同一数据集 ID。支持 `POST /datasets/remove`（`{"dataset_id":"..."}`）移除未被任何任务引用的上传项；只释放当前工作台内存，不改磁盘文件，已被实验引用时返回 409。

旧基础版归档没有上游配方时，可显式传入 `--legacy-inspect`。仍会核验所有成员的摘要、变量列和样本步长；窗口长度由 CSV 推断，不视为可复跑。该模式会指出是否检测到原始留出预览，不显示那些观测值。新版主流程不会回退到旧版模式。

**批量查验已下载文件**：`python scripts/audit_basic_exports.py 一.zip 二.zip` 支持最多 24 个本机文件，每个不超过 32 MB。不通过的文件不会阻止其余文件核验；可分别识别字节完全一样的 ZIP 和仅生成 CSV 一样的不同 ZIP。用 `--include-legacy` 显式只读检查早期格式，`--json` 可保存结构化结果（包含文件名，分享前检查）。它不运行 ZIP 内文件、不展示观测值，也不把相同输出当作相同来源或效果。

## LLM 对话

`POST /assistant` 额外接受 `history`：最多 12 条 `{ "role": "user" | "assistant", "content": "文本" }`。每条最多 6000 字符，服务端会收紧上下文预算；不接受客户端传入 `system` 角色。前端仅携带当前数据集的近期对话。当前问题 `message` 为 1–2000 字符。

成功响应包含 `message`、`answer_source: "llm"`、`evidence`（实验来源）、`actions`（页面导航）及 `truncated`（回复是否触及长度限制）。助手不会直接创建实验任务。工作区证据由后端读取并校验归属；不接受客户端伪造指标。

`GET /capabilities` 的 `assistant` 字段为 `{ "mode": "llm", "configured": true | false }`；`configured` 只代表已配置，不保证网络、额度或上游可用性。接口不会返回密钥、服务地址或内部模型名称。

未配置返回 HTTP 503 / `llm_not_configured`；模型认证或限流返回 503；连接失败返回 502；超时返回 504 / `llm_timeout`。这些响应包含 `error` 与 `code`，没有伪造的模型 `message`。客户端建议设置至少 60 秒请求超时。密钥仅在服务端管理，见[部署文档](DEPLOYMENT.md)。

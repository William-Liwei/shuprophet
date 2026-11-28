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

本地启动未安装私有引擎时会自动使用鼠先知引擎-基础版，capabilities 返回 `engine: "basic"`。基础版取时间序列后段作独立留出，用首值分组及训练窗口重采样加种子噪声，显示实际分布和覆盖；未计算的指标不填零。工作区只在进程内保留，请按需导出。私有部署明确返回 `engine: "private"` 时，界面显示「鼠先知引擎-私有版」；未声明类型的服务只显示已连接。

正式模型的服务内部实现与模型适配接口属于鼠先知引擎-私有版，不通过公开 API 暴露。APCL / SDFlow 的产品化接入使用同一产品接口，前端无需依赖具体模型实现。

## 复现实验与核验导出

1. **固定来源。** 在数据集页选择同一原始 CSV，或使用同一内置示例（`energy` / `equipment`）。记录来源指纹、数据集 ID 和 `GET /capabilities` 显示的引擎版本。文件显示名相同并不能证明内容相同；在其他工作区重新导入时，用该工作区返回的 ID。
2. **固定发现配置。** 保存实际提交的 `columns`（包括顺序）、`window`、`stride` 和 `seed`。`POST /discover` 返回 202 只说明已接受，使用 `GET /jobs/{id}` 查看状态。成功后保存结构实验 ID，并记录训练和独立留出窗口数；如果任务失败，先查错误，不把失败记录当作实验结果。
3. **固定生成配置。** 选中指定的已完成结构实验，记录 `discovery_id`、`count`、`seed`、`strength` 和 `target`。整体分布用 `target: null`；定向扩充用本次结构实验中的模式 ID，不从其他实验照搬模式编号。只改变一个实验变量时，把原配置与两次任务 ID 一起保留。
4. **核验交付。** 从已完成生成任务导出 ZIP，保留原件。核对 `manifest.json` 的引擎版本、来源指纹和配置，再把清单中记录的各交付文件 SHA-256 与解压后文件逐项对比。读取 `synthetic.csv` 时，以 `sample_id` 分组并按 `step` 排序，不把独立窗口拼成长序列。分享前确认有权公开数据与报告，不分享访问令牌。
5. **解释差异。** 优先在同一留出设置比较真实、合成和混合训练表现，同时查看分布、时序和近邻复制指标。定向扩充有意改变覆盖比例，不应只凭总体分布差异判断失败。近邻检查不是隐私认证；同一种子也不保证跨引擎版本字节相同。

## LLM 对话

`POST /assistant` 额外接受 `history`：最多 12 条 `{ "role": "user" | "assistant", "content": "文本" }`。每条最多 6000 字符，服务端会收紧上下文预算；不接受客户端传入 `system` 角色。前端仅携带当前数据集的近期对话。当前问题 `message` 为 1–2000 字符。

成功响应包含 `message`、`answer_source: "llm"`、`evidence`（实验来源）、`actions`（页面导航）及 `truncated`（回复是否触及长度限制）。助手不会直接创建实验任务。工作区证据由后端读取并校验归属；不接受客户端伪造指标。

`GET /capabilities` 的 `assistant` 字段为 `{ "mode": "llm", "configured": true | false }`；`configured` 只代表已配置，不保证网络、额度或上游可用性。接口不会返回密钥、服务地址或内部模型名称。

未配置返回 HTTP 503 / `llm_not_configured`；模型认证或限流返回 503；连接失败返回 502；超时返回 504 / `llm_timeout`。这些响应包含 `error` 与 `code`，没有伪造的模型 `message`。客户端建议设置至少 60 秒请求超时。密钥仅在服务端管理，见[部署文档](DEPLOYMENT.md)。

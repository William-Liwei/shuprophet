"""Offline evidence report chrome: structure and presentation only; facts are passed in."""
from html import escape
import re

# These stable marker labels are the existing first rows of each evidence family.
# Unknown rows are retained in the current section, never filtered.
SECTIONS = {
    '窗口选择规则': ('window-selection', '样本覆盖与切分'),
    '同一步双变量相关': ('pairwise', '双变量相关'),
    '按窗口阶段检验变化': ('window-phases', '窗口阶段变化'),
    '窗口尾部持续性': ('tail-runs', '尾部持续性'),
    '与训练数据的近似复制': ('near-copy', '与训练的相似程度'),
    '跨步波动检查': ('increments', '跨步波动'),
    '一步预测试验': ('forecast', '一步预测'),
}

CSS = """
:root{background:#f3f8f4;color:#172f28;font:16px/1.62 system-ui,sans-serif}
*{box-sizing:border-box}
body{margin:0}
main,.report-head{width:min(100%,980px);margin:auto;padding-inline:clamp(12px,3vw,26px)}
.report-head{padding-block:clamp(20px,5vw,54px) 16px}
h1,h2,h3{line-height:1.22;text-wrap:balance}
h1{font-size:clamp(1.75rem,5vw,2.9rem);margin:.3rem 0 .52rem}
h2{font-size:clamp(1.22rem,3vw,1.6rem);margin:.15rem 0 .6rem}
.report-kind{color:#225447;font-size:.85rem;font-weight:750}
.scope{background:#e6f2e9;border-left:4px solid #387e5b;padding:.55rem .74rem;margin:.65rem 0}
.scope p{margin:.29rem 0;color:#264637}
a{color:#135a57;text-underline-offset:.2em;overflow-wrap:anywhere}
a:focus-visible,[tabindex]:focus-visible{outline:2px solid #175b78;outline-offset:3px}
.skip{position:absolute;left:10px;top:10px;transform:translateY(-180%);z-index:2;background:#fff;padding:.45rem .7rem}
.skip:focus{transform:translateY(0)}
.index{padding:.7rem .85rem;border:1px solid #c8ddd2;border-radius:.7rem;background:#fff}
.index ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));gap:3px 10px;list-style:none;margin:0;padding:0}
.index a{display:inline-flex;align-items:center;min-height:44px}
.report-section{background:#fff;margin:.65rem 0;padding:.73rem;border:1px solid #d3e2d9;border-radius:.7rem;scroll-margin-top:.55rem;min-width:0}
.report-section:target{outline:2px solid #60947b;outline-offset:2px}
table{border-collapse:collapse;width:100%;table-layout:fixed}
caption{text-align:left;padding:.38rem 0;color:#485d53;font-size:.83rem}
th,td{padding:.4rem .48rem;border-bottom:1px solid #dce7df;text-align:left;vertical-align:top;overflow-wrap:anywhere}
th:first-child{width:40%} th[scope=col]{background:#eff5f0;font-size:.87rem}
th[scope=row]{color:#254236;font-weight:650}
.back{display:inline-flex;align-items:center;min-height:44px;margin-top:.43rem;font-size:.86rem}
.file-list{padding-inline-start:1.25rem}
.file-list li{padding-block:.18rem}
code{overflow-wrap:anywhere;word-break:break-word;font-size:.88em}
.report-section p{margin:.4rem 0}
@page{size:A4;margin:13mm}
@media print{
 :root{color:#111;background:#fff;font-size:10pt}
 main,.report-head{padding:0;width:auto;max-width:none}
 h1{font-size:20pt}h2{font-size:14pt}
 .skip,.index,.back{display:none}
 .report-section{margin:.55rem 0;padding:.25rem 0;border:0;outline:0!important}
 .report-section:target{outline:0}
 h2,caption{break-after:avoid}
 table{border-collapse:collapse}
 thead{display:table-header-group;break-inside:avoid;break-after:avoid}
 tbody tr:first-child{break-before:avoid}
 tr{break-inside:avoid}
 th,td{padding:2.5pt 5pt;border-bottom:.5pt solid #b4b4b4}
 .scope{background:none;border-color:#666}
 a{color:inherit;text-decoration:none}
}
"""

def evidence_sections(rows):
    blocks = [('recipe', '实验配方与总览', [])]
    for key, value in rows:
        if label := SECTIONS.get(key):
            blocks.append((*label, []))
        blocks[-1][2].append((key, value))
    return blocks

def offline_report(*, rows, notes, engine_label, source_sha256=None):
    blocks = evidence_sections(rows)
    nav = ''.join(f'<li><a href="#{key}">{escape(label)}</a></li>' for key, label, _ in blocks)
    nav += ('<li><a href="#interpretation">如何解读与限制</a></li>'
            '<li><a href="#package-files">归档文件与来源</a></li>')
    sections = []
    for key, label, evidence in blocks:
        table = ''.join(f'<tr><th scope="row">{escape(str(k))}</th><td>{escape(str(v))}</td></tr>' for k,v in evidence)
        sections.append(
            f'<section id="{key}" class="report-section" aria-labelledby="{key}-title" tabindex="-1">'
            f'<h2 id="{key}-title">{escape(label)}</h2><table><caption>{escape(label)}：实际返回值</caption>'
            '<thead><tr><th scope="col">证据项</th><th scope="col">结果与口径</th></tr></thead>'
            f'<tbody>{table}</tbody></table><a class="back" href="#evidence-index">返回证据目录 ↑</a></section>'
        )
    warnings = ''.join(f'<li>{escape(str(note))}</li>' for note in notes)
    digest = ('<p>来源数值矩阵 SHA-256：<code id="source-matrix-hash">'+source_sha256+'</code>。'
              '此值用于对照同一来源，不是 HTML 或整个 ZIP 的校验值。</p>'
              if isinstance(source_sha256,str) and re.fullmatch(r'[a-f0-9]{64}',source_sha256) else
              '<p>此报告未单独写入来源矩阵指纹，可查看同目录的清单。</p>')
    return (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
        '<title>鼠先知 · 实验质量报告</title><style>'+CSS+'</style></head><body>'
        '<a class="skip" href="#evidence-index">跳到证据目录</a>'
        '<header class="report-head"><div class="report-kind">'+escape(engine_label)+'</div>'
        '<h1>鼠先知 · 实验质量报告</h1>'
        '<aside class="scope" aria-label="使用边界"><p><strong>这是一份离线实验记录，不是生产、隐私或下游效果认证。</strong></p>'
        '<p>本数据包不包含原始留出曲线。合成窗口仍可能与训练数据相同，分享前请审阅。</p></aside></header>'
        '<main><nav class="index" id="evidence-index" aria-label="证据目录" tabindex="-1">'
        '<h2>证据目录</h2><ul>'+nav+'</ul></nav>'+''.join(sections)+
        '<section id="interpretation" class="report-section" aria-labelledby="interpretation-title" tabindex="-1">'
        '<h2 id="interpretation-title">如何解读与限制</h2><ul>'+warnings+'</ul>'
        '<a class="back" href="#evidence-index">返回证据目录 ↑</a></section>'
        '<section id="package-files" class="report-section" aria-labelledby="package-files-title" tabindex="-1">'
        '<h2 id="package-files-title">归档文件与来源</h2>'+digest+
        '<p>将整个 ZIP 解压到同一文件夹再打开。仅转发 HTML 时，下方同目录链接不会携带其他文件。</p>'
        '<ul class="file-list"><li><a href="./report.json">report.json</a>：可机器读取的同一实验和质量结果。</li>'
        '<li><a href="./manifest.json">manifest.json</a>：完整配置、来源和归档内容校验值。此页不会自动验证归档。</li>'
        '<li><a href="./synthetic.csv">synthetic.csv</a>：生成窗口的数值，不是原始留出数据；按授权分享。</li></ul>'
        '<a class="back" href="#evidence-index">返回证据目录 ↑</a></section></main></body></html>'
    ).encode('utf-8')

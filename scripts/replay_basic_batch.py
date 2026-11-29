"""Run a bounded batch of verified Basic recipes offline and summarize reproduction."""
import argparse
from collections import Counter
import csv
from html import escape
from io import BytesIO
import json
from pathlib import Path
import re
import zipfile
import zlib

from basic_engine import UPLOAD_RULES
from replay_basic_export import replay_verified
from verify_basic_export import digest, inspect_export

MAX_PACKAGES=16
MAX_SOURCES=24
MAX_PACKAGE_BYTES=32*1024*1024
_LABELS={'matched':'已复跑并匹配','changed':'已复跑但有差异','missing-source':'缺少精确原始 CSV',
         'invalid':'归档核验未通过','cannot-replay':'归档已核验、未能复跑'}
_KNOWN_METRICS={'coverage','histograms','acf','spectrum','spectral_js_distance','acf_mae','wasserstein_mean','privacy',
                'forecast_probe','paired_correlation','window_phases','tail_runs','near_copy','window_increments',
                'joint_states','joint_dynamics','training_regime','template_draws','block_stress','empirical_w1'}
_FAILURES=(ValueError,OSError,RuntimeError,csv.Error,zipfile.BadZipFile,NotImplementedError,OverflowError,TypeError,KeyError,EOFError,zlib.error)
_SCOPE=('本报告比较当前基础版实际复跑与归档，未执行 ZIP 内任何文件。仅摘要与字节指纹，'
        '不是数据真实性、隐私或业务效用认证。')


def bounded_file(path,max_bytes):
    p=Path(path)
    if not p.is_file():
        raise ValueError('普通本机文件可读性检查未通过')
    with p.open('rb') as f:
        data=f.read(max_bytes+1)
    if not data or len(data)>max_bytes:
        raise ValueError('文件为空，或超过此批处理的读取限制')
    return data


def source_index(paths):
    if len(paths)>MAX_SOURCES:
        raise ValueError(f'最多指定 {MAX_SOURCES} 份原始 CSV。')
    indexed={}; duplicates=rejected=0
    for path in paths:
        try:
            raw=bounded_file(path,UPLOAD_RULES['max_file_bytes'])
        except (ValueError,OSError):
            rejected+=1
            continue
        signature=digest(raw)
        if signature in indexed:
            duplicates+=1
        else:
            indexed[signature]=Path(path)
    return indexed,dict(supplied=len(paths),unique=len(indexed),duplicates=duplicates,rejected=rejected)


def aggregate(packages,source_paths=()):
    if not 1<=len(packages)<=MAX_PACKAGES:
        raise ValueError(f'请选择 1–{MAX_PACKAGES} 份本机 Basic ZIP。')
    indexed,source_inventory=source_index(source_paths)
    entries=[]; cache={}; attempts=0
    for ordinal,path in enumerate(packages,1):
        entry={'input':ordinal,'status':'invalid'}
        try:
            snapshot=bounded_file(path,MAX_PACKAGE_BYTES)
            fingerprint=digest(snapshot)
            if fingerprint in cache:
                previous=cache[fingerprint]
                entries.append({**previous,'input':ordinal,'same_as':previous['input']})
                continue
            entry['archive_sha256']=fingerprint
            _,manifest,report=inspect_export(BytesIO(snapshot))
        except _FAILURES:
            entries.append(entry)
            if 'archive_sha256' in entry:cache[entry['archive_sha256']]=entry
            continue
        entry['archive_verified']=True
        label=manifest['experiment']
        if isinstance(label,str) and re.fullmatch(r'demo-[0-9a-f]{12}',label):
            entry['experiment']=label
        required=manifest.get('source_csv_sha256')
        source=indexed.get(required) if required is not None else None
        entry['source_kind']='csv' if required is not None else 'builtin'
        if required is not None:
            entry['source_csv_sha256']=required
        if required is not None and source is None:
            entry['status']='missing-source'
        else:
            try:
                attempts+=1
                verdict=replay_verified(manifest,report,source)
                differences=verdict['不一致的质量指标']
                matches=verdict['生成 CSV 字节匹配']
                entry.update(status='matched' if matches and not differences else 'changed',
                    output_matches=matches, archived_output_sha256=verdict['归档 CSV SHA-256'],
                    replayed_output_sha256=verdict['复跑 CSV SHA-256'],
                    metric_changes=sorted(k for k in differences if k in _KNOWN_METRICS),
                    other_metric_changes=sum(k not in _KNOWN_METRICS for k in differences))
            except _FAILURES:
                # Error strings can include source paths or arbitrary archive text.
                entry['status']='cannot-replay'
        cache[fingerprint]=entry
        entries.append(entry)
    tally=Counter(e['status'] for e in entries)
    return {'kind':'shuprophet-batch-replay', 'version':1,'sources':source_inventory,
            'cases':entries,'replay_attempts':attempts,'totals':{key:tally[key] for key in _LABELS},'scope':_SCOPE}


def details(row):
    out=[]
    if row.get('experiment'):out.append(('实验编号',row['experiment']))
    for key,label in [('archive_sha256','归档 ZIP 指纹'),('source_csv_sha256','需要的原始 CSV 指纹'),
                      ('archived_output_sha256','归档合成 CSV 指纹'),('replayed_output_sha256','复跑合成 CSV 指纹')]:
        if key in row:out.append((label,row[key]))
    if row['status'] in {'changed','matched'}:
        prior=row.get('metric_changes',[])
        detail='、'.join(prior) if prior else '无已知指标变化'
        if row['other_metric_changes']:detail+=f"；另有 {row['other_metric_changes']} 个未命名项"
        out.append(('质量指标',detail))
    if row.get('same_as'):out.append(('重复归档',f"与第 {row['same_as']} 份 ZIP 字节一致；未重复执行。"))
    if row['status']=='missing-source':out.append(('下一步','指定具有相同完整字节指纹的原始 CSV；名称相同或数值相近不能代替。'))
    if row['status']=='cannot-replay':out.append(('下一步','检查这一构建是否支持该归档的来源与配方；未替换成其他数据。'))
    return out


def text_report(report):
    lines=['实际本机复跑尝试 '+str(report['replay_attempts']),
           ' · '.join(f"{_LABELS[k]} {n}" for k,n in report['totals'].items())]
    for row in report['cases']:
        lines.append(f"{row['input']}. {_LABELS[row['status']]}")
        lines.extend(f"   {k}：{v}" for k,v in details(row))
    return '\n'.join([*lines,report['scope']])


def html_report(report):
    esc=lambda x:escape(str(x),quote=True)
    option=''.join(f'<option value="{k}">{label}</option>' for k,label in _LABELS.items())
    tiles=''.join(f'<li><b>{n}</b> {label}</li>' for (k,label),n in zip(_LABELS.items(),report['totals'].values()))
    rows=[]
    for row in report['cases']:
        key=row['status']
        pairs=''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>' for k,v in details(row))
        rows.append(f'<article data-status="{key}"><h2>归档 {row["input"]}</h2><p><strong>{_LABELS[key]}</strong></p><details><summary>查看核对依据</summary><dl>{pairs or "<div><dt>依据</dt><dd>未通过安全核验，没有复跑。</dd></div>"}</dl></details></article>')
    inventory=report['sources']
    return ('''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>鼠先知 · 批量离线复跑核对</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.58 system-ui;color:#183b30;background:#f1f6f2}
main{max-width:1000px;margin:auto;padding:clamp(12px,4vw,32px)}ul{list-style:none;padding:0;display:grid;gap:.5rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))}
li,article{background:white;border-radius:.7rem;border:1px solid #bfd6ca;padding:.8rem}
h2{font-size:1.08rem;margin-top:0}article{margin:.7rem 0}select,summary{font:inherit;min-height:44px}
select{max-width:100%;padding:.3rem;margin-left:.4rem}summary{cursor:pointer;display:list-item;padding:.45em 0}
dd{margin:0;overflow-wrap:anywhere}dt{font-weight:650}dl div{padding:.35rem 0}
@media print{select,label{display:none}body,article{background:white}article{break-inside:avoid}}
</style><main><h1>批量离线复跑核对</h1>'''
    +f'<p>实际启动 <strong>{report["replay_attempts"]}</strong> 次；字节相同的整包不重复运算。</p>'
    +f'<p>指定源 CSV {inventory["supplied"]} 份，其中不同指纹 {inventory["unique"]} 份、重复 {inventory["duplicates"]} 份、未读入 {inventory["rejected"]} 份。</p>'
    +f'<ul aria-label="结果计数">{tiles}</ul><label>筛选结果<select id="status"><option value="">全部结果</option>{option}</select></label>'
    +'<p id="shown" role="status"></p>'+''.join(rows)+f'<footer>{esc(report["scope"])}</footer></main>'
    +'''<script>const f=document.getElementById('status'),e=[...document.querySelectorAll('article[data-status]')],p=document.getElementById('shown');
function update(){let n=0;for(const row of e){row.hidden=Boolean(f.value)&&row.dataset.status!==f.value;if(!row.hidden)n++}p.textContent='显示 '+n+' / '+e.length+' 份归档。'}
f.addEventListener('change',update);update()</script></html>''')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archives',type=Path,nargs='+')
    p.add_argument('--source-csv',type=Path,action='append',default=[],help='显式指定原始 CSV，可重复；只按字节指纹匹配')
    p.add_argument('--format',choices=('text','json','html'),default='text')
    p.add_argument('--output',type=Path,help='写入一个新文件（不覆盖）')
    a=p.parse_args()
    try:
        if a.output and a.output.exists():
            raise FileExistsError('Output must be new')
        report=aggregate(a.archives,a.source_csv)
        content=(json.dumps(report,ensure_ascii=False,indent=2) if a.format=='json' else
                 html_report(report) if a.format=='html' else text_report(report))
        if a.output:
            with a.output.open('x',encoding='utf8',newline='\n') as f:
                f.write(content+'\n')
        else:
            print(content)
    except (ValueError,OSError):
        p.exit(1,'批复跑无法启动或无法写入新文件；请检查批量限制、路径和输出文件是否已存在。\n')
    if any(row['status']!='matched' for row in report['cases']):
        p.exit(2,'批次包含差异、缺失或未通过；原归档和原始 CSV 未修改。\n')

if __name__=='__main__':
    main()

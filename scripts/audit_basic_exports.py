"""Compare integrity and duplicate generated data across local Basic export ZIPs."""
import argparse
import csv
import io
import json
from pathlib import Path
import zipfile
from verify_basic_export import digest, inspect_export, inspect_legacy

MAX_INPUTS = 24
MAX_PACKAGE = 32*1024*1024

def safe_reason(error):
    if isinstance(error,OSError):return '无法从本机读取文件。'
    if isinstance(error,UnicodeError):return '成员文件不是可读取的 UTF-8。'
    if isinstance(error,zipfile.BadZipFile):return '不是可读取的 ZIP，或成员完整性错误。'
    if isinstance(error,csv.Error):return '合成 CSV 结构无效。'
    if str(error).startswith('could not convert string'):return '合成 CSV 包含不可读取的数值。'
    return str(error)[:160]


def audit(paths, include_legacy=False):
    if not 1 <= len(paths) <= MAX_INPUTS:
        raise ValueError('请选择 1–24 份本机 ZIP 文件。')
    records=[]
    by_output={}
    for i,file in enumerate(paths,1):
        p=Path(file)
        row={'input':i,'file':p.name}
        data=None
        try:
            with p.open('rb') as source:
                data=source.read(MAX_PACKAGE+1)
            if len(data)>MAX_PACKAGE:
                data=None
                raise ValueError('ZIP 文件超过 32 MB。')
            summary,manifest,_=inspect_export(io.BytesIO(data))
            row.update(status='portable',experiment=summary['experiment'],samples=summary['samples'],
                       window=summary['window'],source=manifest['source_sha256'],
                       output=manifest['sha256']['synthetic.csv'],
                       original_holdout_included=False,
                       split=summary['split_order'])
            by_output.setdefault(row['output'],[]).append(row)
        except (ValueError, OSError, RuntimeError, csv.Error, zipfile.BadZipFile) as original:
            if include_legacy and data is not None:
                try:
                    legacy=inspect_legacy(io.BytesIO(data))
                    row.update(status='legacy_only',experiment=legacy['实验编号'],
                               samples=legacy['样本数'],window=legacy['从 CSV 推断的窗口长度'],
                               original_holdout_included=legacy['报告检测到原始留出预览'])
                except (ValueError, OSError, RuntimeError, csv.Error, zipfile.BadZipFile):
                    row.update(status='invalid',reason=safe_reason(original))
            else:
                row.update(status='invalid',reason=safe_reason(original))
        if row['status']!='invalid':
            row['package_sha256']=digest(data)
        records.append(row)
    duplicates=[
        {'output_sha256':key,'inputs':[r['input'] for r in rows],
         'sources_match':len({r['source'] for r in rows})==1,
         'same_zip_bytes':len({r['package_sha256'] for r in rows})==1}
        for key,rows in by_output.items() if len(rows)>1
    ]
    counts={k:sum(r['status']==k for r in records) for k in ('portable','legacy_only','invalid')}
    return {'counts':counts,'files':records,'identical_portable_output_groups':duplicates,
            'scope_note':'同一合成 CSV 不代表来源、真实效用、许可或隐私相同。旧归档只有结构/文件核验，不加入复跑或输出重复判断。'}

def summary(report):
    counts=report['counts']
    lines=[f"可复跑格式 {counts['portable']} · 仅旧格式核验 {counts['legacy_only']} · 未通过 {counts['invalid']}"]
    for row in report['files']:
        if row['status']=='invalid':
            detail='未通过 · '+row['reason']
        elif row['status']=='legacy_only':
            detail=f"旧格式 · {row['samples']} × {row['window']}，不可从归档完整复跑"
            if row['original_holdout_included']:detail+='；检测到原始留出预览'
        else:
            detail=f"可复跑格式 · {row['samples']} × {row['window']}，归档 ID {row['experiment']}"
        # Never let names or errors add new terminal lines.
        clean=lambda text: ''.join(c if c.isprintable() else '?' for c in text)
        lines.append(f"{row['input']}. {clean(row['file'])} | {clean(detail)}")
    for group in report['identical_portable_output_groups']:
        label='同一 ZIP 字节' if group['same_zip_bytes'] else '不同 ZIP、合成 CSV 字节相同'
        same='来源指纹一致' if group['sources_match'] else '来源指纹不同'
        lines.append(label+'：'+', '.join(map(str,group['inputs']))+'；'+same)
    return '\n'.join([*lines,report['scope_note']])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('paths',type=Path,nargs='+')
    p.add_argument('--include-legacy',action='store_true',help='显式启用只读旧格式核验')
    p.add_argument('--json',action='store_true',help='结构化结果；文件名会保留，分享前检查')
    a=p.parse_args()
    try:
        report=audit(a.paths,a.include_legacy)
    except ValueError as exc:
        p.exit(1,f'{exc}\n')
    print(json.dumps(report,ensure_ascii=False,indent=2) if a.json else summary(report))
    if report['counts']['invalid']:
        p.exit(2,'部分归档未通过；未修改原文件。\n')

if __name__=='__main__':
    main()

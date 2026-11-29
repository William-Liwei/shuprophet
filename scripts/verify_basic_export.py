"""Read-only verification for a portable ShuProphet Basic ZIP."""
import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import zipfile
from basic_csv_schema import valid_csv_schema
from basic_selection import coverage as window_selection

FILES = {'synthetic.csv', 'report.html', 'report.json', 'manifest.json'}
LIMIT = 16 * 1024 * 1024
SHA256 = re.compile(r'[0-9a-f]{64}')

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

def file_digest(path):
    with Path(path).open('rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest()

def unique_keys(items):
    out = {}
    for key, value in items:
        if key in out:
            raise ValueError('JSON contains duplicate field names')
        out[key] = value
    return out

def obj(raw):
    result = json.loads(raw, object_pairs_hook=unique_keys)
    if not isinstance(result, dict):
        raise ValueError('JSON root must be an object')
    return result

def as_dict(value, field):
    if not isinstance(value, dict):
        raise ValueError(f'{field} must be an object')
    return value

def expect(value, predicate, message):
    if not predicate(value):
        raise ValueError(message)
    return value

def formulasafe(name):
    return "'" + name if name.lstrip().startswith(('=', '+', '-', '@')) else name

def read_package(path, expected_zip=None):
    if expected_zip is not None and (not SHA256.fullmatch(expected_zip) or file_digest(path) != expected_zip):
        raise ValueError('ZIP SHA-256 does not match the supplied digest')
    with zipfile.ZipFile(path) as archive:
        members = archive.infolist()
        if len(members) != len(FILES) or {info.filename for info in members} != FILES:
            raise ValueError('Expected exactly four Basic export files without duplicates or subdirectories')
        if any(info.file_size > LIMIT for info in members) or sum(info.file_size for info in members) > 2 * LIMIT:
            raise ValueError('Export exceeds the supported size')
        manifest = obj(archive.read('manifest.json'))
        hashes = as_dict(manifest.get('sha256'), 'sha256')
        if set(hashes) != FILES - {'manifest.json'}:
            raise ValueError('Manifest does not account for each exported file')
        contents = {name: archive.read(name) for name in hashes}
        for name, data in contents.items():
            if hashes[name] != digest(data):
                raise ValueError(f'File SHA-256 mismatch: {name}')
    return manifest,obj(contents['report.json']),contents['synthetic.csv']

def inspect_export(path, source_csv=None, expected_zip=None):
    manifest,report,sample_bytes=read_package(path,expected_zip)
    result = as_dict(report.get('result'), 'result')
    preview = as_dict(result.get('preview'), 'report.result.preview')
    if manifest.get('raw_holdout_preview_included') is not False or 'real' in preview:
        raise ValueError('Portable package may contain original held-out preview rows')
    config = as_dict(manifest.get('config'), 'config')
    upstream = as_dict(manifest.get('discovery'), 'discovery')
    recipe = as_dict(upstream.get('config'), 'discovery.config')
    split = as_dict(manifest.get('split'), 'split')
    if (manifest.get('engine') != '鼠先知引擎-基础版' or report.get('engine') != manifest['engine']
        or manifest.get('method') != 'basic-resample-noise-v1' or result.get('method') != manifest['method']):
        raise ValueError('This checker supports the portable Basic resampling recipe only')
    if (manifest.get('experiment') != report.get('id') or not isinstance(report.get('id'), str)
        or report.get('config') != config or result.get('split') != split or result.get('discovery') != upstream
        or config.get('discovery_id') != upstream.get('id') or config.get('dataset_id') != recipe.get('dataset_id')):
        raise ValueError('Manifest, report and upstream recipe disagree')
    schema=manifest.get('source_schema')
    if 'source_schema' in manifest or 'source_schema' in upstream:
        if ('source_csv_sha256' not in manifest or not valid_csv_schema(schema)
            or schema != upstream.get('source_schema') or not valid_csv_schema(upstream.get('source_schema'))
            or split.get('order')!='ascending'):
            raise ValueError('Explicit original time column evidence is inconsistent')
    for key in ('source_sha256', 'source_csv_sha256'):
        if key == 'source_sha256' or key in manifest:
            expect(manifest.get(key), lambda v: isinstance(v, str) and SHA256.fullmatch(v), f'Invalid {key}')
    if source_csv is not None and manifest.get('source_csv_sha256') != file_digest(source_csv):
        raise ValueError('Original CSV bytes do not match the manifest (or the export was not from CSV)')
    columns = expect(recipe.get('columns'), lambda v: isinstance(v,list) and 1 <= len(v) <= 2
                     and all(isinstance(c,str) and c.strip() for c in v) and len(set(v)) == len(v), 'Invalid recipe columns')
    if result.get('columns') != columns:
        raise ValueError('Report columns disagree with source recipe')
    length = expect(recipe.get('window'), lambda v: type(v) is int and 8 <= v <= 256, 'Invalid window length')
    stride = expect(recipe.get('stride'), lambda v: type(v) is int and 1 <= v <= 256, 'Invalid window stride')
    if 'selection' in upstream:
        expected = window_selection(split.get('train_rows'),split.get('holdout_rows'),length,stride)
        declared = upstream['selection']
        if (json.dumps(declared,sort_keys=True) != json.dumps(expected,sort_keys=True)
            or any(type(upstream.get(key+'_windows')) is not int or upstream[key+'_windows'] != expected[key]['analyzed_windows'] for key in ('train','holdout'))):
            raise ValueError('Declared window selection disagrees with Basic v1 geometry')
    count = expect(config.get('count'), lambda v: type(v) is int and 8 <= v <= 512, 'Invalid sample count')
    if length * count * len(columns) > 150000:
        raise ValueError('Declared sample size exceeds the Basic limit')
    check_samples(sample_bytes,columns,length,count)
    summary = dict(experiment=manifest['experiment'], samples=count, window=length, columns=columns,
                   split_order=split.get('order'), source_csv_verified=source_csv is not None)
    return summary, manifest, report

def check_samples(sample_bytes,columns,length,count):
    rows = csv.reader(io.StringIO(sample_bytes.decode('utf-8'), newline=''), strict=True)
    if next(rows, None) != ['sample_id','step',*map(formulasafe,columns)]:
        raise ValueError('CSV header does not match the ordered recipe')
    total = 0
    for idx, row in enumerate(rows):
        if (idx >= count * length or len(row) != len(columns)+2
            or row[:2] != [str(idx // length),str(idx % length)]
            or not all(math.isfinite(float(cell)) for cell in row[2:])):
            raise ValueError(f'Invalid sample boundary or value at CSV row {idx+2}')
        total += 1
    if total != count * length:
        raise ValueError('CSV does not contain all declared samples and steps')

def inspect_legacy(path,expected_zip=None):
    manifest,report,sample_bytes=read_package(path,expected_zip)
    if manifest.get('method') is not None or manifest.get('discovery') is not None or 'raw_holdout_preview_included' in manifest:
        raise ValueError('此归档带完整配方，请使用通常的核验模式，不要降级。')
    if (manifest.get('engine')!='鼠先知引擎-基础版' or report.get('engine')!=manifest['engine']
        or manifest.get('experiment')!=report.get('id') or not isinstance(report.get('id'),str)):
        raise ValueError('不是可检验的旧基础版归档。')
    config=as_dict(manifest.get('config'),'config')
    if config!=report.get('config') or not isinstance(config.get('discovery_id'),str):
        raise ValueError('旧归档配置不一致。')
    value=manifest.get('source_sha256')
    expect(value,lambda v:isinstance(v,str) and SHA256.fullmatch(v),'Invalid legacy source digest')
    result=as_dict(report.get('result'),'result')
    columns=expect(result.get('columns'),lambda v:isinstance(v,list) and 1<=len(v)<=2
                   and all(isinstance(c,str) and c.strip() for c in v) and len(set(v))==len(v),'Invalid legacy columns')
    count=expect(config.get('count'),lambda v:type(v) is int and 8<=v<=512,'Invalid legacy sample count')
    rows=csv.reader(io.StringIO(sample_bytes.decode('utf-8'),newline=''),strict=True)
    next(rows,None)
    length=0
    for row in rows:
        if not row or row[0]!='0':break
        length+=1
        if length>256:raise ValueError('旧归档第一个窗口超出允许范围。')
    if length<8 or length*count*len(columns)>150000:
        raise ValueError('不能从旧归档确认有效窗口长度。')
    check_samples(sample_bytes,columns,length,count)
    preview=result.get('preview')
    raw_risk=isinstance(preview,dict) and bool(preview.get('real'))
    return {'实验编号':report['id'],'核验范围':'旧基础版：文件指纹与样本边界',
            '样本数':count,'从 CSV 推断的窗口长度':length,'变量':columns,
            '不能复跑的原因':'归档没有完整上游配方和切分证据',
            '报告检测到原始留出预览':raw_risk,
            '分享提示':'旧版报告可能含原始观测值。仅在确认数据可公开后分享；优先使用新版重新导出。'}

def verify(path, source_csv=None, expected_zip=None):
    return inspect_export(path,source_csv,expected_zip)[0]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    parser.add_argument('--source-csv', type=Path)
    parser.add_argument('--zip-sha256')
    parser.add_argument('--legacy-inspect',action='store_true',help='仅核验旧基础版归档的文件与样本边界')
    args = parser.parse_args()
    try:
        if args.legacy_inspect and args.source_csv is not None:
            raise ValueError('旧归档没有原文件字节指纹，无法执行 --source-csv。')
        result=inspect_legacy(args.zip,args.zip_sha256) if args.legacy_inspect else verify(args.zip,args.source_csv,args.zip_sha256)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (ValueError, OSError, RuntimeError, csv.Error, zipfile.BadZipFile) as exc:
        parser.exit(1, f'核验失败：{exc}\n')

if __name__ == '__main__':
    main()

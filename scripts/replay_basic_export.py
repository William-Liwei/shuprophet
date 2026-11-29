"""Reproduce a verified Basic export locally without unpacking or running ZIP contents."""
import argparse
import csv
import json
from pathlib import Path
import uuid
import zipfile

import basic_engine as engine
from verify_basic_export import digest, inspect_export

def replay(path, source_csv=None, expected_zip=None):
    _, manifest, report = inspect_export(path, expected_zip=expected_zip)
    return replay_verified(manifest, report, source_csv)


def replay_verified(manifest, report, source_csv=None):
    """Given a successful inspect_export result, run only the local compiled recipe."""
    arch_id = manifest['config']['dataset_id']
    is_csv = 'source_csv_sha256' in manifest
    if is_csv:
        if source_csv is None:
            raise ValueError('此实验来自上传文件，请用 --source-csv 提供原始 CSV。')
        with Path(source_csv).open('rb') as file:
            raw = file.read(engine.UPLOAD_RULES['max_file_bytes']+1)
        if len(raw)>engine.UPLOAD_RULES['max_file_bytes'] or digest(raw)!=manifest['source_csv_sha256']:
            raise ValueError('CSV 字节指纹不匹配；不使用内容相近的文件代替。')
        schema=manifest.get('source_schema')
        meta,rows=engine.parse_csv_bytes(raw,Path(source_csv).name,time_column=schema['time_column'] if schema else None)
        if meta.get('source_schema')!=schema:
            raise ValueError('CSV 原始时间列与归档证据不匹配。')
    else:
        if source_csv is not None:
            raise ValueError('内置样例实验不需要原始 CSV。')
        if not isinstance(arch_id,str) or arch_id not in engine.demos:
            raise ValueError('数据来源不是此版本可复跑的内置样例。')
        meta,rows=engine.demos[arch_id]
    if meta['source_sha256'] != manifest['source_sha256']:
        raise ValueError('数值矩阵指纹不匹配；此构建不能复跑该数据来源。')
    source=manifest['discovery']
    recipe=source['config']
    config={key:manifest['config'][key] for key in ('count','seed','target','strength') if key in manifest['config']}
    if len(config)!=4:
        raise ValueError('导出没有完整的生成参数；不猜测缺失值。')
    local_id='replay-'+uuid.uuid4().hex
    discovery_id=local_id+'-structure'
    with engine.mutate:
        engine.active[local_id]=meta
        engine.inputs[local_id]=(meta,rows)
        try:
            dcfg,dresult,inputs=engine.discovery({**recipe,'dataset_id':local_id})
            if (dresult['split']!=manifest['split'] or
                any(dresult[k]!=source.get(k) for k in ('train_windows','holdout_windows'))):
                raise ValueError('训练/留出拆分与归档不一致；停止，不输出可替代的数据。')
            engine.jobs[discovery_id]=({'kind':'discover','config':dcfg},inputs)
            _,result,samples=engine.generation({**config,'discovery_id':discovery_id})
        finally:
            engine.jobs.pop(discovery_id,None)
            engine.inputs.pop(local_id,None)
            engine.active.pop(local_id,None)
    expected=manifest['sha256']['synthetic.csv']
    current=digest(engine.sample_csv(result['columns'],samples))
    saved=report['result'].get('evaluation')
    if not isinstance(saved,dict):
        raise ValueError('归档缺少质量指标对象。')
    measured=result['evaluation']
    changed=sorted(key for key in (set(measured)|set(saved))-{'warnings'} if key not in saved or key not in measured or measured[key]!=saved[key])
    if 'forecast_probe' in report['result'] and report['result']['forecast_probe'] != result.get('forecast_probe'):
        changed.append('forecast_probe')
    if 'paired_correlation' in report['result'] and report['result']['paired_correlation'] != result.get('paired_correlation'):
        changed.append('paired_correlation')
    if 'window_phases' in report['result'] and report['result']['window_phases'] != result.get('window_phases'):
        changed.append('window_phases')
    if 'tail_runs' in report['result'] and report['result']['tail_runs'] != result.get('tail_runs'):
        changed.append('tail_runs')
    if 'near_copy' in report['result'] and report['result']['near_copy'] != result.get('near_copy'):
        changed.append('near_copy')
    if 'window_increments' in report['result'] and report['result']['window_increments'] != result.get('window_increments'):
        changed.append('window_increments')
    if 'joint_states' in report['result'] and report['result']['joint_states'] != result.get('joint_states'):
        changed.append('joint_states')
    if 'joint_dynamics' in report['result'] and report['result']['joint_dynamics'] != result.get('joint_dynamics'):
        changed.append('joint_dynamics')
    if 'training_regime' in report['result'] and report['result']['training_regime'] != result.get('training_regime'):
        changed.append('training_regime')
    if 'template_draws' in report['result'] and report['result']['template_draws'] != result.get('template_draws'):
        changed.append('template_draws')
    if 'block_stress' in report['result'] and report['result']['block_stress'] != result.get('block_stress'):
        changed.append('block_stress')
    if 'empirical_w1' in report['result'] and report['result']['empirical_w1'] != result.get('empirical_w1'):
        changed.append('empirical_w1')
    return {
        '实验编号':manifest['experiment'],'引擎方法':manifest['method'],
        '来源': '原始 CSV（字节与数值指纹均匹配）' if is_csv else '内置样例（数值指纹匹配）',
        '训练 / 留出窗口':[source['train_windows'],source['holdout_windows']],
        '生成 CSV 字节匹配':current==expected, '归档 CSV SHA-256':expected,'复跑 CSV SHA-256':current,
        '不一致的质量指标':changed,
    }

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip',type=Path)
    parser.add_argument('--source-csv',type=Path)
    parser.add_argument('--zip-sha256')
    args=parser.parse_args()
    try:
        result=replay(args.zip,args.source_csv,args.zip_sha256)
        print(json.dumps(result,ensure_ascii=False,indent=2))
    except (ValueError,OSError,RuntimeError,csv.Error,zipfile.BadZipFile) as exc:
        parser.exit(1,f'无法复跑：{exc}\n')
    if not result['生成 CSV 字节匹配'] or result['不一致的质量指标']:
        parser.exit(2,'复跑完成，但结果与归档不一致。\n')

if __name__=='__main__':
    main()

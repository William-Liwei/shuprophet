import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import basic_engine as engine
from replay_basic_export import replay
from verify_basic_export import inspect_legacy,verify

def evidence(meta,rows):
    key=meta['id']
    old_input=engine.inputs.get(key)
    old_active=engine.active.get(key)
    engine.active[key]=meta
    engine.inputs[key]=(meta,rows)
    try:
        cfg,_,extra=engine.discovery(dict(dataset_id=key,window=8,stride=8,columns=[meta['columns'][-1]]))
        engine.jobs['replay-test-source']=({'kind':'discover','config':cfg},extra)
        cfg,res,samples=engine.generation(dict(discovery_id='replay-test-source',count=8,seed=0,target=0))
        return engine.export(dict(id='result-1',kind='generate',status='completed',config=cfg,result=res),samples)
    finally:
        engine.jobs.pop('replay-test-source',None)
        if old_active is None:engine.active.pop(key,None)
        else:engine.active[key]=old_active
        if old_input is None:engine.inputs.pop(key,None)
        else:engine.inputs[key]=old_input

class ReplayTests(unittest.TestCase):
    def test_exact_demo_replay_with_seed_zero_and_keeps_workspace_unchanged(self):
        zip_bytes=evidence(*engine.demos['equipment'])
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'result.zip';p.write_bytes(zip_bytes)
            before=(set(engine.active),set(engine.inputs),set(engine.jobs))
            r=replay(p,expected_zip=engine.stamp(zip_bytes))
            self.assertTrue(r['生成 CSV 字节匹配'])
            self.assertEqual(r['不一致的质量指标'],[])
            self.assertEqual(before,(set(engine.active),set(engine.inputs),set(engine.jobs)))
    def test_original_csv_byte_must_match_even_if_numeric_matrix_equal(self):
        raw=('date,value\n'+''.join(f'{i},{i*i}\n' for i in range(40))).encode()
        payload=evidence(*engine.parse_csv_bytes(raw,'original.csv'))
        with tempfile.TemporaryDirectory() as tmp:
            z=Path(tmp)/'result.zip';p=Path(tmp)/'original.csv'
            z.write_bytes(payload)
            with self.assertRaisesRegex(ValueError,'原始 CSV'):
                replay(z)
            p.write_bytes(raw.replace(b'\n',b'\r\n'))
            with self.assertRaisesRegex(ValueError,'CSV 字节指纹'):
                replay(z,p)
            p.write_bytes(raw)
            self.assertEqual(replay(z,p)['不一致的质量指标'],[])
    def test_selection_is_optional_on_v1_and_inconsistent_bounds_are_rejected(self):
        payload=evidence(*engine.demos['energy'])
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            files={k:archive.read(k) for k in archive.namelist()}
        with tempfile.TemporaryDirectory() as tmp:
            z=Path(tmp)/'selection.zip'
            def rewrite(legacy):
                report=json.loads(files['report.json'])
                manifest=json.loads(files['manifest.json'])
                upstream=manifest['discovery']
                if legacy:
                    upstream.pop('selection')
                else:
                    upstream['selection']['holdout']['last_row']+=1
                report['result']['discovery']=upstream
                html=engine.html_report(report)
                encoded=engine.enc(report)
                manifest['sha256'].update({'report.json':engine.stamp(encoded),'report.html':engine.stamp(html)})
                with zipfile.ZipFile(z,'w') as out:
                    for name,data in dict(files,**{'report.json':encoded,'report.html':html,'manifest.json':engine.enc(manifest)}).items():
                        out.writestr(name,data)
            rewrite(False)
            with self.assertRaisesRegex(ValueError,'selection disagrees'):
                verify(z)
            rewrite(True)
            self.assertTrue(replay(z)['生成 CSV 字节匹配'])

    def test_honestly_reports_rehashed_csv_and_metric_drift(self):
        payload=evidence(*engine.demos['energy'])
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            files={k:archive.read(k) for k in archive.namelist()}
        csv=files['synthetic.csv'].splitlines(keepends=True)
        point=csv[1].strip().split(b',')[:2]
        csv[1]=b','.join([*point,b'0'])+b'\r\n'
        files['synthetic.csv']=b''.join(csv)
        report=json.loads(files['report.json'])
        report['result']['evaluation']['acf_mae']=9
        files['report.json']=engine.enc(report)
        manifest=json.loads(files['manifest.json'])
        for name in ('synthetic.csv','report.json'):
            manifest['sha256'][name]=engine.stamp(files[name])
        files['manifest.json']=engine.enc(manifest)
        with tempfile.TemporaryDirectory() as tmp:
            z=Path(tmp)/'result.zip'
            with zipfile.ZipFile(z,'w') as out:
                for name,data in files.items():out.writestr(name,data)
            r=replay(z)
            self.assertFalse(r['生成 CSV 字节匹配'])
            self.assertEqual(r['不一致的质量指标'],['acf_mae'])

    def test_explicit_legacy_inspection_is_read_only_and_does_not_reduce_modern_checks(self):
        payload=evidence(*engine.demos['energy'])
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'result.zip';p.write_bytes(payload)
            with self.assertRaisesRegex(ValueError,'通常的核验模式'):
                inspect_legacy(p)
            with zipfile.ZipFile(io.BytesIO(payload)) as orig:
                files={k:orig.read(k) for k in orig.namelist()}
            report=json.loads(files['report.json'])
            report['result']['preview']['real']=[[[1234.56789]]]
            files['report.json']=engine.enc(report)
            manifest=json.loads(files['manifest.json'])
            for k in ('method','discovery','split','raw_holdout_preview_included'):manifest.pop(k)
            manifest['sha256']['report.json']=engine.stamp(files['report.json'])
            files['manifest.json']=engine.enc(manifest)
            with zipfile.ZipFile(p,'w') as z:
                for k,v in files.items():z.writestr(k,v)
            with self.assertRaises(ValueError):verify(p)
            summary=inspect_legacy(p)
            self.assertTrue(summary['报告检测到原始留出预览'])
            self.assertEqual(summary['从 CSV 推断的窗口长度'],8)
            self.assertNotIn('1234.56789',str(summary))

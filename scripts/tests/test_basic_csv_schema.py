import tempfile
from pathlib import Path
import unittest
import zipfile
import json
import basic_engine as e
from basic_csv_schema import CsvSchemaConflict
from replay_basic_export import replay
from verify_basic_export import verify

def fixture():
    return ('source_tick,elapsed,x\n'+''.join(f'{i*10},{i},{(i*i)%19}\n' for i in range(180))).encode()

class CsvSchemaTest(unittest.TestCase):
    def test_alternate_metadata_preserves_bytes_and_duplicate_distinction(self):
        raw=fixture()
        before=set(e.active)
        try:
            a,ax=e.parse_csv_bytes(raw,'sample.csv',time_column=1)
            b,bx=e.parse_csv_bytes(raw,'sample.csv',time_column=2)
            auto,_=e.parse_csv_bytes(raw,'sample.csv')
            self.assertEqual(a['source_schema'],{'version':1,'time_column':1,'header':'source_tick'})
            self.assertEqual(a['time_order'],'ascending')
            self.assertEqual(a['cadence']['typical'],'10')
            self.assertEqual(b['cadence']['typical'],'1')
            self.assertEqual(a['source_csv_sha256'],b['source_csv_sha256'])
            self.assertNotEqual(a['source_binding_sha256'],b['source_binding_sha256'])
            self.assertNotIn('source_schema',auto)
            self.assertFalse(e.retain_upload(a,ax)['duplicate'])
            self.assertTrue(e.retain_upload(a,ax)['duplicate'])
            self.assertTrue(e.intake_preview(b)['matches'][0]['schema_conflict'])
            with self.assertRaises(CsvSchemaConflict):e.retain_upload(b,bx)
        finally:
            for k in set(e.active)-before:e.active.pop(k,None);e.inputs.pop(k,None)
    def test_refuses_bad_or_unordered_selected_column(self):
        raw=fixture()
        with self.assertRaisesRegex(ValueError,'不在'):e.parse_csv_bytes(raw,'sample.csv',time_column=7)
        with self.assertRaisesRegex(ValueError,'严格递增'):e.parse_csv_bytes(raw,'sample.csv',time_column=3)
        raw=raw.replace(b'10,1,1',b'sample-text,1,1',1)
        with self.assertRaisesRegex(ValueError,'明确时间'):e.parse_csv_bytes(raw,'sample.csv',time_column=1)
    def test_offline_export_replays_explicit_nonstandard_time_with_original_bytes(self):
        raw=fixture()
        meta,rows=e.parse_csv_bytes(raw,'sample.csv',time_column=1)
        source='test-schema-discover'
        e.active[meta['id']]=meta;e.inputs[meta['id']]=(meta,rows)
        try:
            cfg,res,extra=e.discovery({'dataset_id':meta['id'],'window':12,'stride':4,'columns':['x']})
            e.jobs[source]=({'kind':'discover','config':cfg},extra)
            gen,result,sample=e.generation({'discovery_id':source,'count':8,'seed':0})
            archive=e.export({'id':'schema-generation','kind':'generate','status':'completed','config':gen,'result':result},sample)
            with tempfile.TemporaryDirectory() as directory:
                file=Path(directory)/'source.csv';file.write_bytes(raw)
                package=Path(directory)/'package.zip';package.write_bytes(archive)
                with zipfile.ZipFile(package) as z:
                    manifest=json.loads(z.read('manifest.json'))
                    self.assertEqual(manifest['source_schema'],meta['source_schema'])
                    self.assertIn('手动指定原始时间列',z.read('report.html').decode())
                self.assertEqual(verify(package,file)['split_order'],'ascending')
                run=replay(package,file)
                self.assertTrue(run['生成 CSV 字节匹配'])
                self.assertEqual(run['不一致的质量指标'],[])
        finally:
            e.jobs.pop(source,None);e.active.pop(meta['id'],None);e.inputs.pop(meta['id'],None)

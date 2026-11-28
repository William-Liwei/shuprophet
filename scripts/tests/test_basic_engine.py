import io
import json
from pathlib import Path
import sys
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import basic_engine as engine


class BasicEngineTests(unittest.TestCase):
    def setUp(self):
        engine.active.clear()
        engine.inputs.clear()
        engine.jobs.clear()

    def test_sample_reproducible_report_and_zip(self):
        meta, rows = engine.demos['energy']
        engine.active['energy'] = meta
        engine.inputs['energy'] = (meta, rows)
        recipe, result, extra = engine.discovery({'dataset_id':'energy','window':48,'stride':48})
        self.assertEqual((result['train_windows'], result['holdout_windows']), (28,7))
        self.assertEqual(len(result['points']),28)
        engine.jobs['find'] = ({'kind':'discover','config':recipe}, extra)
        cmd = {'discovery_id':'find','count':24,'seed':14,'target':None,'strength':.08}
        config, report, sample = engine.generation(cmd)
        self.assertEqual(sample,engine.generation(cmd)[2])
        self.assertEqual(len(sample),24)
        self.assertGreaterEqual(report['evaluation']['wasserstein_mean'],0)
        self.assertNotIn('utility', report['evaluation'])
        with zipfile.ZipFile(io.BytesIO(engine.export({'id':'gen','config':config,'result':report},sample))) as z:
            manifest=json.loads(z.read('manifest.json'))
            self.assertEqual(manifest['engine'], '鼠先知引擎-基础版')
            self.assertTrue(all(engine.stamp(z.read(k))==v for k,v in manifest['sha256'].items()))
            self.assertEqual(len(z.read('synthetic.csv').splitlines()),24*48+1)

    def test_discovery_split_and_columns_match_frontend_preflight(self):
        for n in (24,36,120):
            rows=[[i,i+1,i+2] for i in range(n)]
            meta=engine.profile('csv','Sample',['x','y','z'],rows,'upload')
            engine.active['csv']=meta
            engine.inputs['csv']=(meta,rows)
            cfg={'dataset_id':'csv','window':max(8,n//10),'stride':max(8,n//10),'columns':['x','y']}
            if n==24:
                with self.assertRaisesRegex(ValueError,'可用窗口不足'):
                    engine.discovery(cfg)
                continue
            result=engine.discovery(cfg)[1]
            self.assertEqual((result['train_windows'],result['holdout_windows']), (3,1) if n==36 else (8,2))
            with self.assertRaisesRegex(ValueError,'变量不在基础版范围'):
                engine.discovery(dict(cfg,columns=['x','y','z']))

    def test_csv_parses_local_contiguous_matrix(self):
        rows='timestamp,load,temp\r\n'+''.join(f'{i},{i + 1},{i + 2}\r\n' for i in range(42))
        header='Content-Disposition: form-data; name="file"; filename="measurements.csv"'
        def form(data):
            return ('--bounded\r\n'+header+'\r\n\r\n'+data+'\r\n--bounded--\r\n').encode()
        profile,data=engine.parse_upload('multipart/form-data; boundary=bounded',form(rows))
        self.assertEqual(profile['columns'], ['load','temp'])
        self.assertEqual(data[-1],[42,43])
        with self.assertRaisesRegex(ValueError,'数值列完整'):
            engine.parse_upload('multipart/form-data; boundary=bounded',form(rows.replace('3,4,5','3,,5',1)))

if __name__ == '__main__':
    unittest.main()

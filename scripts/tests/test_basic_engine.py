from datetime import date, timedelta
import io
import json
from pathlib import Path
import sys
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import basic_engine as engine
import verify_basic_export as checker
import tempfile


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
            self.assertEqual(manifest['method'], 'basic-resample-noise-v1')
            self.assertIs(manifest['raw_holdout_preview_included'], False)
            self.assertTrue(report['preview']['real'])
            saved=json.loads(z.read('report.json'))['result']['preview']
            self.assertNotIn('real',saved)
            self.assertEqual(saved['synthetic'],report['preview']['synthetic'])
            self.assertEqual(manifest['discovery']['config'], {'dataset_id':'energy', 'columns':recipe['columns'], 'window':48, 'stride':48})
            self.assertEqual((manifest['discovery']['train_windows'], manifest['discovery']['holdout_windows']), (28, 7))
            evidence=manifest['discovery']['selection']
            self.assertEqual(evidence['policy'],'chronological-prefix-v1')
            self.assertEqual(evidence['holdout'],dict(available_windows=7,analyzed_windows=7,distinct_rows=336,first_row=1383,last_row=1718))
            self.assertEqual(json.loads(z.read('report.json'))['result']['discovery']['selection'],evidence)
            self.assertIn('第 1383–1718 行',z.read('report.html').decode())
            html=z.read('report.html').decode()
            self.assertIn('窗口长度 / 步长', html)
            self.assertIn('训练模式覆盖', html)
            self.assertTrue(all(engine.stamp(z.read(k))==v for k,v in manifest['sha256'].items()))
            self.assertEqual(len(z.read('synthetic.csv').splitlines()),24*48+1)

    def test_verifier_rejects_corruption_and_semantically_invalid_steps(self):
        meta, rows = engine.demos['energy']
        engine.active['energy'] = meta
        engine.inputs['energy'] = (meta, rows)
        cfg,result,extra=engine.discovery(dict(dataset_id='energy',window=48,stride=48))
        engine.jobs['origin']=({'kind':'discover','config':cfg},extra)
        cfg,result,samples=engine.generation(dict(discovery_id='origin',count=8,seed=0))
        payload=engine.export(dict(id='gen',config=cfg,result=result),samples)
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'experiment.zip'
            path.write_bytes(payload)
            self.assertEqual(checker.verify(path, expected_zip=engine.stamp(payload))['samples'],8)
            with self.assertRaisesRegex(ValueError,'supplied digest'):
                checker.verify(path, expected_zip='0'*64)
            with zipfile.ZipFile(path) as archive:
                files={name:archive.read(name) for name in archive.namelist()}
            files['synthetic.csv']=files['synthetic.csv'].replace(b'0,1,',b'0,0,',1)
            def write():
                with zipfile.ZipFile(path,'w') as archive:
                    for key,val in files.items():
                        archive.writestr(key,val)
            write()
            with self.assertRaisesRegex(ValueError,'SHA-256 mismatch'):
                checker.verify(path)
            manifest=json.loads(files['manifest.json'])
            manifest['sha256']['synthetic.csv']=engine.stamp(files['synthetic.csv'])
            files['manifest.json']=engine.enc(manifest)
            write()
            with self.assertRaisesRegex(ValueError,'sample boundary'):
                checker.verify(path)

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

    def test_late_holdout_regime_enters_a_wider_span_without_changing_sampler(self):
        rows=[[50+(i%24)/10+(75 if i>=18000 else 0)] for i in range(20000)]
        meta=engine.profile('csv','Synthetic late regime',['x'],rows,'upload')
        engine.active['csv']=meta
        engine.inputs['csv']=(meta,rows)
        config=dict(dataset_id='csv',window=48,columns=['x'])
        _,prefix,(_,hold,_)=engine.discovery(dict(config,stride=1))
        self.assertEqual(max(v[0] for window in hold for v in window),52.3)
        self.assertEqual(prefix['selection']['holdout']['last_row'],16227)
        _,wide,(_,hold,_)=engine.discovery(dict(config,stride=89))
        self.assertEqual(max(v[0] for window in hold for v in window),127.3)
        self.assertEqual(wide['selection']['holdout']['last_row'],19964)
        self.assertEqual(wide['holdout_windows'],45)

    def test_intake_preview_reports_identity_and_quota_without_retention_or_observations(self):
        def parsed(name, columns, records):
            return engine.parse_csv_bytes((columns+'\n'+'\n'.join(records)+'\n').encode(),name)
        version=[str(1000+i) for i in range(40)]
        original, rows=parsed('existing.csv','x',version)
        timed, timed_rows=parsed('counter.csv','time,x',[f'{i*2},{value}' for i,value in enumerate(version)])
        name_only, unrelated_rows=parsed('upload.csv','x',[str(3000+i) for i in range(40)])
        for meta,values in ((original,rows),(timed,timed_rows),(name_only,unrelated_rows)):
            engine.retain_upload(meta,values)
        engine.jobs['existing-experiment']=({'config':{'dataset_id':original['id']}},None)
        incoming,_=parsed('upload.csv','x',version)
        preview=engine.intake_preview(incoming)
        self.assertEqual([x['match'] for x in preview['matches']],['bytes','matrix','name'])
        self.assertTrue(preview['matches'][0]['has_experiments'])
        self.assertEqual(preview['matches'][1]['time_order'],'ascending')
        self.assertEqual(preview['quota'],{'used':3,'limit':24})
        self.assertNotIn(incoming['id'],engine.active)
        self.assertNotIn(incoming['id'],engine.inputs)
        self.assertEqual(list(engine.jobs),['existing-experiment'])
        self.assertEqual(set(preview['candidate']),{'name','rows','columns','time_order','source_sha256','source_csv_sha256'})
        for item in [preview['candidate'],*preview['matches']]:
            self.assertNotIn('preview',item)
            self.assertNotIn('statistics',item)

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

    def test_csv_chronology_and_portable_split(self):
        def upload(text):
            csv_bytes = text.encode()
            head = b'--test\r\nContent-Disposition: form-data; name="file"; filename="series.csv"\r\n\r\n'
            return engine.parse_upload('multipart/form-data; boundary=test', head+csv_bytes+b'\r\n--test--\r\n')
        dates = [(date(2025, 1, 1) + timedelta(days=i)).isoformat() for i in range(40)]
        def csv_for(times):
            return 'timestamp,x\n'+''.join(f'{t},{i}\n' for i,t in enumerate(times))
        valid, rows = upload(csv_for(dates))
        self.assertEqual(valid['time_order'], 'ascending')
        self.assertEqual(valid['source_csv_sha256'], engine.stamp(csv_for(dates).encode()))
        numeric, _ = upload('x\n'+''.join(f'{i}\n' for i in range(40)))
        self.assertEqual(numeric['time_order'], 'absent')
        self.assertEqual(valid['source_sha256'], numeric['source_sha256'])
        self.assertNotEqual(valid['source_csv_sha256'], numeric['source_csv_sha256'])
        for times in (dates[::-1], dates[:10]+dates[10:15][::-1]+dates[15:], dates[:1]+dates[:-1]):
            with self.assertRaisesRegex(ValueError, '严格递增'):
                upload(csv_for(times))
        unverified, _ = upload(csv_for(['not a date', *dates[1:]]))
        self.assertEqual(unverified['time_order'], 'unverified')
        self.assertIn(engine.ROW_ORDER_WARNING, unverified['warnings'])
        for meta in (valid, numeric):
            key = meta['id']
            engine.active[key] = meta
            engine.inputs[key] = (meta, rows)
            recipe, result, extra = engine.discovery(dict(dataset_id=key, window=8, stride=8))
            split = dict(order=meta['time_order'], train_rows=32, holdout_rows=8)
            self.assertEqual(result['split'], split)
            self.assertEqual(extra[1][0][0], [32.0])
            engine.jobs['find'] = ({'kind':'discover','config':recipe}, extra)
            cfg, report, generated = engine.generation(dict(discovery_id='find', count=8, seed=11))
            self.assertEqual(report['split'], split)
            self.assertEqual(engine.ROW_ORDER_WARNING in report['evaluation']['warnings'], meta is numeric)
            with zipfile.ZipFile(io.BytesIO(engine.export(dict(id='gen',config=cfg,result=report),generated))) as z:
                manifest=json.loads(z.read('manifest.json'))
                self.assertEqual(manifest['split'], split)
                self.assertEqual(manifest['source_csv_sha256'], meta['source_csv_sha256'])

    def test_report_escapes_column_names_and_canonicalizes_defaults(self):
        rows=[[i] for i in range(40)]
        label='<script>alert("test")</script>'
        meta=engine.profile('csv','Example',[label],rows,'upload')
        engine.active['csv']=meta
        engine.inputs['csv']=(meta,rows)
        recipe,result,extra=engine.discovery(dict(dataset_id='csv',window=8,stride=8))
        engine.jobs['find']=({'kind':'discover','config':recipe},extra)
        config,report,samples=engine.generation(dict(discovery_id='find',count=8,seed=0))
        self.assertEqual(config['strength'], .08)
        self.assertIsNone(config['target'])
        with zipfile.ZipFile(io.BytesIO(engine.export(dict(id='gen',config=config,result=report),samples))) as archive:
            html=archive.read('report.html').decode()
            self.assertNotIn('<script>',html)
            self.assertIn('&lt;script&gt;',html)

    def test_cadence_does_not_mask_gaps_or_guess_numeric_units(self):
        _,regular=engine.inspect_time_order(['2025-02-01T10:00:00Z','2025-02-01T10:00:01Z','2025-02-01T10:00:02Z'])
        self.assertEqual(regular,dict(status='regular',unit='seconds',intervals=2,typical='1',outside_typical=0))
        _,gaps=engine.inspect_time_order(['0','10','20','40','50'])
        self.assertEqual(gaps,dict(status='irregular',unit='time_column_units',intervals=4,typical='10',outside_typical=1))
        _,changing=engine.inspect_time_order(['0','10','80','1200'])
        self.assertIsNone(changing['typical'])
        self.assertIsNone(changing['outside_typical'])
        _,exact=engine.inspect_time_order(['100000000000000000000000.000000000001','100000000000000000000000.000000000002'])
        self.assertEqual(exact['typical'],'0.000000000001')

    def test_cadence_inspection_preserves_physical_source_lines_but_not_values(self):
        stamp=720900014
        rows=['time,private-measurement']
        for i in range(56):
            if i:stamp+=10 if i<38 else 20
            rows.append(f'{stamp},{960051717+i}')
            if i==37:rows.append('')
        meta,_=engine.parse_csv_bytes(('\n'.join(rows)+'\n').encode(),'sensitive.csv')
        detail=meta['cadence']['inspection']
        self.assertEqual(detail['longer_count'],18)
        self.assertEqual(detail['shorter_count'],0)
        self.assertEqual(len(detail['locations']),16)
        self.assertEqual(detail['locations'][0],dict(direction='longer',from_csv_line=39,to_csv_line=41,interval='20',deviation='10'))
        self.assertEqual(detail['frequency'],[dict(interval='10',count=37),dict(interval='20',count=18)])
        for secret in ['720900014','960051717','private-measurement','sensitive.csv']:
            self.assertNotIn(secret,json.dumps(detail))

    def test_exact_csv_is_reused_at_limit_and_only_unused_uploads_can_be_removed(self):
        initial,payload=engine.demos['energy']
        engine.active['energy']=initial
        engine.inputs['energy']=(initial,payload)
        for i in range(engine.UPLOAD_RULES['max_datasets']):
            raw=('value\n'+''.join(f'{j+i}\n' for j in range(40))).encode()
            meta,rows=engine.parse_csv_bytes(raw,f'file-{i}.csv')
            kept=engine.retain_upload(meta,rows)
            self.assertIs(kept['duplicate'],False)
            if i==0:key=kept['id'];original=raw
        repeat=engine.retain_upload(*engine.parse_csv_bytes(original,'renamed.csv'))
        self.assertEqual(repeat['id'],key)
        self.assertIs(repeat['duplicate'],True)
        self.assertEqual(repeat['name'],'file-0.csv')
        self.assertIsNone(engine.retain_upload(*engine.parse_csv_bytes(original.replace(b'\n',b'\r\n'),'lineend.csv')))
        self.assertEqual(engine.discard_unused_upload('energy'),'missing')
        engine.jobs['source']=({'config':{'dataset_id':key}},None)
        self.assertEqual(engine.discard_unused_upload(key),'in_use')
        engine.jobs.clear()
        self.assertEqual(engine.discard_unused_upload(key),'removed')
        self.assertNotIn(key,engine.inputs)
        self.assertIsNotNone(engine.retain_upload(*engine.parse_csv_bytes(original,'new.csv')))

    def test_csv_diagnostics_report_coordinates_without_echoing_cells(self):
        base=('time,value\n'+''.join(f'{i},{i+1}\n' for i in range(40)))
        cases=(
            (base.replace('3,4\n','3,private sentinel\n'),r'第 5 行、第 2 列'),
            (base.replace('3,4\n','3,4,9\n'),r'第 5 行有 3 列；表头有 2 列'),
            (base.replace('3,4\n','3,Infinity\n'),r'第 5 行、第 2 列须为'),
            (base.replace('3,4\n','3,"private sentinel\n'),r'第 5 行的引号'),
            ('value, VALUE \n'+base.split('\n',1)[1],r'第 1 和第 2 列重复'),
        )
        for source,pattern in cases:
            with self.assertRaisesRegex(ValueError,pattern) as observed:
                engine.parse_csv_bytes(source.encode(),'upload.csv')
            self.assertNotIn('private sentinel',str(observed.exception))

    def test_time_parser_handles_offsets_without_guessing_naive_timezone(self):
        self.assertEqual(engine.check_time_order(['2025-02-01T10:00:00+02:00', '2025-02-01T09:00:00Z']), 'ascending')
        with self.assertRaisesRegex(ValueError, '严格递增'):
            engine.check_time_order(['2025-02-01T10:00:00+02:00', '2025-02-01T08:00:00Z'])
        self.assertEqual(engine.check_time_order(['2025-02-01T10:00:00', '2025-02-01T11:00:00Z']), 'unverified')
        self.assertEqual(engine.check_time_order(['1000000000000000001', '1000000000000000002']), 'ascending')


if __name__ == '__main__':
    unittest.main()

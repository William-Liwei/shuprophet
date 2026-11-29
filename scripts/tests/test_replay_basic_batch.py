import io
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from replay_basic_batch import aggregate,html_report
from test_replay_basic_export import evidence,engine


def fixture(root):
    base=Path(root)
    def write(name,data):
        p=base/name;p.write_bytes(data);return p
    a=write('secret-first-name.zip',evidence(*engine.demos['equipment']))
    duplicate=write('secret-duplicate.zip',a.read_bytes())
    raw=('time,value\n'+''.join(f'{i},{1000+i*i}\n' for i in range(80))).encode()
    src=write('original-sensitive.csv',raw)
    other=write('same-numbers-wrong-bytes.csv',raw.replace(b'\n',b'\r\n'))
    b=write('source-experiment.zip',evidence(*engine.parse_csv_bytes(raw,src.name)))
    invalid=write('broken.zip',b'Not a portable package')
    with zipfile.ZipFile(a) as z:
        files={k:z.read(k) for k in z.namelist()}
    manifest=json.loads(files['manifest.json'])
    lines=files['synthetic.csv'].splitlines(keepends=True)
    lines[1]=b','.join([*lines[1].split(b',')[:2],b'123456789'])+b'\r\n'
    files['synthetic.csv']=b''.join(lines)
    manifest['sha256']['synthetic.csv']=engine.stamp(files['synthetic.csv'])
    files['manifest.json']=engine.enc(manifest)
    def repack(name,d):
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as z:
            for k,v in d.items():z.writestr(k,v)
        return write(name,out.getvalue())
    changed=repack('verified-contents-wrong-sample.zip',files)
    manifest['source_sha256']='0'*64
    unavailable=repack('wrong-source-matrix.zip',dict(files,**{'manifest.json':engine.enc(manifest)}))
    return [a,duplicate,b,invalid,changed,unavailable],src,other


class ReplayBatchTest(unittest.TestCase):
    def test_actual_replay_not_inferred_from_integrity_and_strict_source_bytes(self):
        with TemporaryDirectory() as tmp:
            paths,src,wrong=fixture(tmp)
            initial=[p.read_bytes() for p in paths]
            result=aggregate(paths,[wrong])
            self.assertEqual([r['status'] for r in result['cases']],
                             ['matched','matched','missing-source','invalid','changed','cannot-replay'])
            self.assertEqual(result['replay_attempts'],3)
            self.assertEqual(result['cases'][1]['same_as'],1)
            self.assertFalse(result['cases'][4]['output_matches'])
            self.assertEqual(result['cases'][4]['metric_changes'],[])
            self.assertEqual(result['sources']['unique'],1)
            exact=aggregate(paths,[src,src,wrong,Path(tmp)/'missing.csv'])
            self.assertEqual(exact['cases'][2]['status'],'matched')
            self.assertEqual(exact['replay_attempts'],4)
            self.assertEqual(exact['sources'],{'supplied':4,'unique':2,'duplicates':1,'rejected':1})
            output=json.dumps(exact)+'\n'+html_report(exact)
            for item in [str(tmp),*map(lambda p:p.name, [*paths,src,wrong]),'123456789']:
                self.assertNotIn(item,output)
            self.assertEqual([p.read_bytes() for p in paths],initial)

    def test_cli_new_output_only_and_status_for_mixed_results(self):
        with TemporaryDirectory() as tmp:
            paths,src,_=fixture(tmp)
            output=Path(tmp)/'new.json'
            command=[sys.executable,str(Path(__file__).resolve().parents[1]/'replay_basic_batch.py'),
                     *map(str,paths),'--format','json','--output',str(output),'--source-csv',str(src)]
            first=subprocess.run(command,capture_output=True,timeout=15)
            self.assertEqual(first.returncode,2)
            data=output.read_bytes()
            self.assertEqual(json.loads(data)['totals']['matched'],3)
            second=subprocess.run(command,capture_output=True,timeout=15)
            self.assertEqual(second.returncode,1)
            self.assertEqual(output.read_bytes(),data)
            with self.assertRaises(ValueError):aggregate(paths*5)

if __name__=='__main__':
    unittest.main()

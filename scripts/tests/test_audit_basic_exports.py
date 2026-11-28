import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import basic_engine as engine
from test_replay_basic_export import evidence
from audit_basic_exports import audit, summary

def rename_run(payload):
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        contents={n:z.read(n) for n in z.namelist()}
    m=json.loads(contents['manifest.json']);r=json.loads(contents['report.json'])
    m['experiment']='another';r['id']='another'
    contents['report.json']=engine.enc(r)
    m['sha256']['report.json']=engine.stamp(contents['report.json'])
    contents['manifest.json']=engine.enc(m)
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        for n,v in contents.items():z.writestr(n,v)
    return out.getvalue()

class AuditTests(unittest.TestCase):
    def test_distinguishes_exact_duplicate_files_from_equal_generated_output(self):
        payload=evidence(*engine.demos['energy'])
        with tempfile.TemporaryDirectory() as tmp:
            paths=[Path(tmp)/f'{n}.zip' for n in range(4)]
            for i,raw in enumerate((payload,payload,rename_run(payload),b'nope')):paths[i].write_bytes(raw)
            r=audit(paths)
            self.assertEqual(r['counts'],{'portable':3,'legacy_only':0,'invalid':1})
            self.assertEqual(audit(paths[:2])['identical_portable_output_groups'][0]['same_zip_bytes'],True)
            group=r['identical_portable_output_groups'][0]
            self.assertEqual(group['inputs'],[1,2,3]);self.assertFalse(group['same_zip_bytes']);self.assertTrue(group['sources_match'])
            self.assertIn('不同 ZIP、合成 CSV 字节相同',summary(r))
            self.assertEqual(paths[0].read_bytes(),payload)

    def test_input_bounds_and_legacy_switch_do_not_hide_invalid_archive(self):
        with self.assertRaises(ValueError):audit([])
        with self.assertRaises(ValueError):audit(['missing']*25)
        issue=audit(['/missing-private-root/missing.zip'],True)['files'][0]
        self.assertEqual(issue['status'],'invalid')
        self.assertNotIn('missing-private-root',str(issue))

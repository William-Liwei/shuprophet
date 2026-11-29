import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import basic_engine as engine
from basic_lag_alignment import lag_alignment


def fixture(mode='typical', n=60):
    rng = random.Random(314)
    x = [rng.randrange(-100000, 100000) for _ in range(n)]
    y = [91, -23, 18] + [-2*v for v in x[:-3]]
    time = 5000000001
    lines = ['x,y,z' if mode=='no-clock' else 'time,x,y,z']
    for i in range(n):
        if i == 9:
            lines.append('')
        if mode=='typical':
            time += 15 if i == 9 else 3 if i == 25 else 10
        elif mode=='ties':
            time += 10 + i % 3
        elif mode=='unverified':
            time += 10
        cells = [x[i], y[i], 6]
        if mode!='no-clock':
            cells.insert(0, ('text-' if mode=='unverified' else '')+str(time))
        lines.append(','.join(map(str,cells)))
    return engine.parse_csv_bytes(('\n'.join(lines)+'\n').encode(),'training-private.csv')


def report(meta, rows, **extra):
    return lag_alignment(meta, rows, {
        'source_sha256':meta['source_sha256'], 'source_csv_sha256':meta.get('source_csv_sha256'),
        'columns':['x','y'], 'radius':6, 'policy':'per-shift', **extra})


class SourceLagAlignmentTests(unittest.TestCase):
    def test_signed_shift_gaps_and_line_evidence(self):
        meta, rows = fixture()
        r = report(meta, rows)
        p = r['results'][9]
        self.assertEqual((p['shift'],p['r'],p['elapsed'],p['possible'],p['used'],p['excluded']), (3,-1,'30',57,51,6))
        self.assertEqual(p['excluded_examples'][0],dict(anchor_row=7,shifted_row=10,anchor_csv_line=8,shifted_csv_line=12))
        self.assertEqual(r['results'][6]['used'],60)
        self.assertEqual(r['results'][6]['excluded'],0)
        rev = report(meta, rows, columns=['y','x'])['results'][3]
        self.assertEqual((rev['shift'],rev['r'],rev['elapsed'],rev['used']),(-3,-1,'-30',51))
        encoded = json.dumps(r)
        for sensitive in ('training-private.csv','5000000011','lag_gap_prefix','lag_source_lines'):
            self.assertNotIn(sensitive,encoded)
        for hidden in ('5000000011','lag_gap_prefix','lag_source_lines'):
            self.assertNotIn(hidden,json.dumps(meta))

    def test_same_anchors_use_equal_baseline_and_omit_bad_span_at_zero(self):
        meta, rows = fixture()
        r = report(meta,rows,radius=3,policy='same-anchors')['results']
        self.assertTrue(all((x['possible'],x['used'],x['excluded'])==(54,42,12) for x in r))
        self.assertEqual(r[-1]['r'],-1)
        for field in ['included_examples','excluded_examples']:
            anchor_keys = [[p['anchor_csv_line'] for p in x[field]] for x in r]
            self.assertTrue(all(x==anchor_keys[0] for x in anchor_keys))

    def test_tied_cadence_no_clock_unverified_and_constant(self):
        for mode in ('ties','no-clock','unverified'):
            with self.subTest(mode=mode):
                meta,rows=fixture(mode)
                r=report(meta,rows)
                self.assertEqual(r['clock'],'row-order')
                self.assertIsNone(r['typical_interval'])
                self.assertIsNone(r['results'][9]['elapsed'])
                self.assertEqual((r['results'][9]['used'],r['results'][9]['excluded']),(57,0))
                self.assertEqual(r['results'][9]['r'],-1)
                self.assertIn('anchor_csv_line',r['results'][9]['included_examples'][0])
                flat=report(meta,rows,columns=['z','y'])['results'][6]
                self.assertEqual((flat['r'],flat['unavailable']),(None,'constant'))

    def test_bounded_insufficient_validates_strict_and_tiny_variation(self):
        meta,rows=fixture(n=24)
        r=report(meta,rows,radius=24,policy='same-anchors')
        self.assertEqual(len(r['results']),49)
        self.assertTrue(all((s['possible'],s['used'],s['r'],s['unavailable'])==(0,0,None,'insufficient') for s in r['results']))
        for extra in [{'source_sha256':'gone'}, {'source_csv_sha256':None},
                      {'radius':'3'}, {'radius':25}, {'radius':True}, {'columns':['x','x']}, {'policy':[]}]:
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                report(meta,rows,**extra)
        reduced=[[i*1e-300,i*1e-300] for i in range(24)]
        profile=engine.profile('first','first',['a','b'],reduced)
        self.assertEqual(report(profile,reduced,columns=['a','b'])['results'][6]['r'],1)

    def test_iso_cadence_elapsed_preserves_fractional_seconds_exactly(self):
        csv = 'time,x,y\n'+'\n'.join(f'2026-04-01T00:00:00.{i:04d}Z,{i},{i}' for i in range(24))+'\n'
        meta, rows = engine.parse_csv_bytes(csv.encode(), 'iso.csv')
        r=report(meta,rows)
        self.assertEqual(r['interval_unit'],'seconds')
        self.assertEqual(r['typical_interval'],'0.0001')
        self.assertEqual(r['results'][3]['elapsed'],'-0.0003')


if __name__=='__main__':
    unittest.main()

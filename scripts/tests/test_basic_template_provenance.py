from pathlib import Path
from random import Random
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_template_provenance import template_supply,template_draws,draw_templates


class TemplateProvenanceTest(unittest.TestCase):
    def test_sample_bytes_unchanged_under_interleaved_rng_calls(self):
        rows=[[[i+j,j-i] for j in range(8)] for i in range(14)]
        for seed in (0,11,253):
            old=Random(seed); strength=.08; sigma=[3,.5]
            expected=[[[round(v+old.gauss(0,strength*sigma[j]),4) for j,v in enumerate(p)]
                       for p in old.choice(rows)] for _ in range(15)]
            got,offsets=draw_templates(rows,Random(seed),15,strength,sigma)
            self.assertEqual(got,expected)
            self.assertEqual(len(offsets),15)

    def test_group_order_distinguishes_template_origins_even_if_rows_identical(self):
        labels=[2,0,1,0,2]
        supply=template_supply(labels,8,4,'a'*64)
        a=template_draws(labels,8,4,'a'*64,None,[0,0,1,4,4,4,2,3])
        self.assertEqual(supply['global_pool'],dict(windows=5,distinct_rows=24,point_visits=40))
        self.assertEqual(supply['modes'][0],dict(windows=2,distinct_rows=16,point_visits=16))
        self.assertEqual(a['mode_draws'],[3,1,4])
        self.assertEqual((a['reuse_draws'],a['max_template_draws'],a['drawn_distinct_rows']),(3,3,24))
        b=template_draws(labels,8,4,'a'*64,2,[0]*8)
        self.assertEqual(b['mode_draws'],[0,0,8])
        self.assertEqual(b['drawn_distinct_rows'],8)
        self.assertEqual(b['candidate']['distinct_rows'],16)

if __name__=='__main__':
    unittest.main()

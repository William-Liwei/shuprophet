import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_empirical_w1 import distance,summarize_variable,report
from statistics import pstdev


class NativeW1Test(unittest.TestCase):
    def test_rare_spike_is_not_sampled_away(self):
        x=[0]*3071+[1000]; y=[0]*3072
        rare=summarize_variable('arrival',x,y,pstdev(x))
        self.assertAlmostEqual(rare['native'],1000/3072)
        self.assertAlmostEqual(rare['normalized'],.01804513318462704)
        self.assertEqual(rare['holdout_above'],1)
        self.assertEqual(rare['synthetic_below'],0)

    def test_unequal_counts_ties_and_flat_native_shift(self):
        self.assertEqual(distance([0],[0,0,0]),0)
        self.assertEqual(distance([-2,-2,2,2],[-2,2]),0)
        self.assertEqual(distance([-2,-2,2,2],[0]),2)
        r=summarize_variable('constant shift',[0,0],[5,5,5],0)
        self.assertEqual(r['native'],5)
        self.assertEqual(r['normalization'],'constant-holdout')
        self.assertIsNone(r['normalized'])
        self.assertEqual((r['holdout_below'],r['synthetic_above']),(2,3))
        self.assertEqual(report([r],2,3,2,'a'*64)['normalized_contributors'],0)

    def test_below_machine_range_is_not_claimed_as_equality(self):
        r=summarize_variable('subnormal',[0.,0.,0.,math.ulp(0.)],[0.]*4,0.)
        self.assertEqual(r['native'],0)
        self.assertTrue(r['native_below_float'])
        self.assertEqual(r['normalization'],'native-below-float')

if __name__=='__main__':
    unittest.main()

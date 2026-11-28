import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_quality import exact_duplicate_rate, power_spectrum, temporal_evidence

class BasicQualityTest(unittest.TestCase):
    def window(self, wave, n=64):
        return [[wave(i)] for i in range(n)]
    def test_frequency_distinguishes_bands_and_a_grounded_zero(self):
        a=self.window(lambda i:math.sin(math.tau*i/8))
        b=self.window(lambda i:math.sin(math.tau*i/16))
        same=temporal_evidence([a],[a],1,64)
        self.assertEqual(same['acf_mae'],0)
        self.assertEqual(same['spectral_js_distance'],0)
        result=temporal_evidence([a],[b],1,64)
        self.assertGreater(result['acf_mae'],.05)
        self.assertGreater(result['spectral_js_distance'],.85)
        p=result['spectrum']['real']
        self.assertEqual(max(range(len(p)),key=lambda k:p[k][0])+1,8)
        self.assertAlmostEqual(sum(r[0] for r in p),1.,places=5)
    def test_constant_channels_are_gaps_not_perfect_matches_and_keep_column_order(self):
        a=[[3.,i%4] for i in range(29)]
        b=[[9.,i%4] for i in range(29)]
        r=temporal_evidence([a],[b],2,29)
        self.assertEqual(len(r['acf']['real']),12)
        self.assertEqual(len(r['spectrum']['real']),16)
        self.assertEqual(r['acf']['real'][0][0],None)
        self.assertEqual(r['acf_mae'],0)
        self.assertNotIn('spectral_js_distance',temporal_evidence([[[3]]*8],[[[4]]*8],1,8))
    def test_exact_match_is_four_decimal_export_value_not_nearest_neighbor(self):
        a=[[[1.234546],[2]]]
        b=[[[1.2345],[2]],[[1.2346],[2]]]
        self.assertEqual(exact_duplicate_rate(iter(a),b),.5)
    def test_radix2_against_direct_transform_non_power_of_two(self):
        n=16; x=[.4,-2.8,4.7,8.,-.9,5.1,4.3,-9.,7.1]
        p=power_spectrum(x)
        expected=[abs(sum(v*complex(math.cos(t*k*math.tau/n),-math.sin(t*k*math.tau/n))
                          for t,v in enumerate(x)))**2 for k in range(1,n//2+1)]
        for observed,want in zip(p,expected):self.assertAlmostEqual(observed,want/sum(expected))

if __name__=='__main__':unittest.main()

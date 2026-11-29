from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_increments import window_increments


class IncrementsTest(unittest.TestCase):
    def test_removes_own_linear_slope_without_crossing_boundaries(self):
        w=lambda offset,dy:[[offset+dy*i,5] for i in range(16)]
        a=[w(100000,3),w(-100000,3),w(100,-1)]
        b=[w(29,3),w(29,-2)]*4
        result=window_increments(a,b,['signal','flat'],16,3,'b'*64)
        self.assertEqual([row['steps'] for row in result['variables'][0]['horizons']],[1,2,4,8])
        q=result['variables'][0]['horizons'][2]
        self.assertEqual(q['holdout_distinct_pairs'],18)
        self.assertEqual(q['holdout']['raw'],{'pairs':36,'signed_p10':-4,'signed_p50':12,'signed_p90':12,'absolute_p50':12,'absolute_p90':12})
        self.assertEqual(q['synthetic']['detrended']['pairs'],96)
        self.assertEqual(q['synthetic']['detrended']['absolute_p90'],0)
        self.assertEqual(result['variables'][1]['horizons'][0]['holdout']['raw']['absolute_p90'],0)

    def test_retains_oscillation_after_removing_linear_trend(self):
        a=[[[20000+8*i+(2 if i%2 else -2)] for i in range(16)]]
        b=[[[3+8*i] for i in range(16)]]*8
        result=window_increments(a,b,['first'],16,16,'f'*64)['variables'][0]['horizons']
        self.assertLess(result[0]['holdout']['detrended']['signed_p10'],-3.5)
        self.assertGreater(result[0]['holdout']['detrended']['signed_p90'],3.5)
        self.assertEqual(result[0]['synthetic']['detrended']['absolute_p90'],0)
        self.assertEqual(result[2]['holdout_distinct_pairs'],12)

if __name__=='__main__':
    unittest.main()

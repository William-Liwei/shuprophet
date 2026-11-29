from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_tail_runs import exposure, tail_runs


class TailRunsTest(unittest.TestCase):
    def test_separate_edge_censors_and_complete_peaks(self):
        win=[[[p] for p in row] for row in [[2,2,0,2,2,0,2,2],[2]*8,[0]*8,[1]*8]]
        got=exposure(win,0,1,True,8)
        self.assertEqual((got['hit_windows'],got['tail_visits'],got['point_visits']),(2,14,32))
        self.assertEqual((got['segments'],got['starts_observed'],got['boundary_segments'],got['complete']),(4,2,3,1))
        self.assertEqual(got['bins'],[0,1,0,0])
        self.assertEqual(got['longest_complete'],2)
        self.assertIsNone(got['median_complete'])
        low=exposure(win,0,2,False,8)
        self.assertEqual(low['tail_visits'],18)
        self.assertEqual(low['bins'],[2,0,0,0])

    def test_shared_rule_uses_unique_training_rows_and_excludes_holdout(self):
        train=[[[j] for j in range(i,i+8)] for i in (0,2,4)]
        high=[[[900*i] for i in range(1,9)]]*2
        low=[[[-900*i] for i in range(1,9)]]*8
        r=tail_runs(train,high,low,['input'],8,2,'1'*64)
        self.assertEqual(r['calibration_rows'],12)
        self.assertEqual(r['holdout_distinct_rows'],10)
        a,b,c,d=r['variables'][0]['rules']
        self.assertAlmostEqual(b['threshold'],10.45)
        self.assertEqual((a['holdout']['tail_visits'],a['synthetic']['tail_visits']),(16,0))
        self.assertEqual((d['holdout']['tail_visits'],d['synthetic']['tail_visits']),(0,64))
        self.assertEqual((a['holdout']['starts_observed'],a['holdout']['complete']), (0,0))

    def test_complete_median_uses_correct_distribution(self):
        w=lambda n:[[0]]+[[3]]*n+[[0]]*(9-n)
        got=exposure([w(1),w(2),w(4),w(8)],0,2,True,10)
        self.assertEqual(got['median_complete'],3)
        self.assertEqual(got['bins'],[1,1,1,1])
        self.assertEqual(got['longest_complete'],8)

if __name__=='__main__':
    unittest.main()

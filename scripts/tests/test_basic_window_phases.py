import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_window_phases import window_phases, distinct_positions


class WindowPhasesTest(unittest.TestCase):
    def test_signed_changes_independent_of_start_and_point_weight(self):
        hold=[[[100_000*w+slope*i,500-i] for i in range(12)] for w,slope in enumerate([-4,-2,0,2])]
        generated=[[[-900+slope*i,i] for i in range(12)] for slope in [0,7,8,9,10,11,12,13]]
        result=window_phases(hold,generated,['pressure','flow'],12,2,'a'*64)
        early,mid,late=result['phases']
        self.assertEqual([(p['first_step'],p['last_step']) for p in (early,mid,late)],[(1,4),(5,8),(9,11)])
        self.assertEqual(early['holdout_distinct_rows'],10)
        self.assertEqual(late['holdout_distinct_rows'],9)
        side=late['variables'][0]['holdout']
        self.assertEqual((side['windows'],side['point_visits'],side['median'],side['q1'],side['q3']),(4,12,-10,-25,5))
        self.assertEqual([side[k] for k in ('negative','flat','positive')],[2,1,1])
        self.assertEqual(late['variables'][1]['synthetic']['median'],10)
        self.assertNotIn('100000',json.dumps(result))

    def test_overlap_smaller_than_width_and_sparse_windows(self):
        for stride in (1,3,6):
            expected=len({i*stride+j for i in range(9) for j in range(5,8)})
            self.assertEqual(distinct_positions(9,stride,5,7),expected)
        result=window_phases([[[2]]*8],[[[9]]*8]*8,['constant'],8,1,'b'*64)
        self.assertEqual(len(result['phases']),3)
        side=result['phases'][0]['variables'][0]['holdout']
        self.assertEqual((side['median'],side['flat'],side['q1'],side['q3']),(0,1,None,None))

if __name__=='__main__':
    unittest.main()

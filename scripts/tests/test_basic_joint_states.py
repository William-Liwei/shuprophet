from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_joint_states import joint_states,cutpoints,count_state


class JointStatesTest(unittest.TestCase):
    def test_identical_marginal_distributions_hide_wrong_combinations(self):
        a=[[i,i] for i in range(9)]; b=[[i,8-i] for i in range(9)]
        r=joint_states([a]*4,[b]*2,[a]*8,['first','second'],9,9,'a'*64)
        self.assertEqual(r['status'],'measured')
        self.assertAlmostEqual(r['tv']['joint'],2/3)
        self.assertEqual(r['tv']['marginal'],[0.0,0.0])
        self.assertEqual(r['matrices']['train'],[[12,0,0],[0,12,0],[0,0,12]])
        self.assertEqual(r['matrices']['holdout'],[[0,0,6],[0,6,0],[6,0,0]])

    def test_train_overlap_counts_once_and_equal_cuts_collapse(self):
        points=[[i%11==9,i] for i in range(13)]
        a=[points[i:i+9] for i in (0,2,4)]
        b=[[[100,90210]]*9]*2
        r=joint_states(a,b,[points[:9]]*8,['boolean','index'],9,2,'b'*64)
        self.assertEqual(r['calibration_rows'],13)
        self.assertEqual(r['holdout_distinct_rows'],11)
        self.assertEqual(len(r['cuts'][0]),1)
        self.assertEqual(r['totals'],{'train':13,'holdout':18,'synthetic':72})
        self.assertEqual(r['matrices']['holdout'][1][2],18)
        self.assertEqual(cutpoints([0]*8+[1]),[0])
        self.assertEqual(count_state([[0,0],[1,1]],[[0],[0]]),[[1,0],[0,1]])

    def test_single_and_flat_are_honest(self):
        one=[[[3]]*9]*3
        self.assertEqual(joint_states(one,one,one,['x'],9,9,'c'*64)['status'],'single-channel')
        two=[[[i,3] for i in range(9)]]*3
        result=joint_states(two,two,two,['x','y'],9,9,'d'*64)
        self.assertEqual(result['flat'],['y'])
        self.assertNotIn('matrices',result)

if __name__=='__main__':
    unittest.main()

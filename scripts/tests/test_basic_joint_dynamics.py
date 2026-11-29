from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_joint_states import joint_states
from basic_joint_dynamics import joint_dynamics, transitions, compare


class JointDynamicsTest(unittest.TestCase):
    def test_same_occupancy_different_next_state(self):
        a=[[i,i+10] for i in [0,1,4,5,8,9]*2]
        b=[[i,i+10] for i in [0,4,8,1,5,9]*2]
        previous=joint_states([a]*4,[b]*8,[a]*24,['x','y'],12,12,'a'*64)
        self.assertEqual(previous['tv']['joint'],0)
        r=joint_dynamics(previous,[a]*4,[b]*8,[a]*24)
        self.assertEqual(r['totals'],{'train':44,'holdout':88,'synthetic':264})
        self.assertEqual(r['comparison']['comparable_holdout_visits'],88)
        self.assertAlmostEqual(r['comparison']['weighted_tv'],6/11)
        self.assertEqual(r['matrices']['holdout'][0][4],32)
        self.assertEqual(r['matrices']['synthetic'][0][0],48)
        self.assertIsNone(r['comparison']['origins'][1]['tv'])

    def test_training_counts_each_overlapping_pair_once(self):
        row=[[i,i%2] for i in range(14)]
        blocks=[row[i:i+8] for i in (0,2,4,6)]
        cuts=[[4,10],[0]]
        count=transitions(blocks,cuts,5)
        self.assertEqual(count,transitions([row],cuts))
        self.assertEqual(sum(map(sum,count)),13)
        a,b=[[0,7],[0,0]],[[8,0],[0,8]]
        self.assertEqual(compare(a,b)['weighted_tv'],None)

if __name__=='__main__':
    unittest.main()

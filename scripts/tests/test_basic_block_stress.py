from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_block_stress import select_blocks,block_stress


class BlockStressTest(unittest.TestCase):
    def test_fixed_quarters_remove_both_overlaps_and_crossings(self):
        b,ids,excluded=select_blocks(384,96,8,4,23)
        self.assertEqual(excluded,{'boundary':3,'overlap':8})
        self.assertEqual(ids,[[0,2,4],[6,8,10],[12,14,16],[18,20,22]])
        self.assertEqual(b[3],dict(start=457,end=480,first=457,last=480,used=3))
    def test_near_zero_pooled_gap_can_mask_direction_change(self):
        raw=[[0] if r<72 else [38 if r%2==0 else 42] for r in range(96)]
        h=[raw[i:i+8] for i in range(0,89,4)]
        a=block_stress(h,[[[10]]*8]*8,['x'],8,4,{'train_rows':384,'holdout_rows':96},'a'*64)
        levels=a['variables'][0]['level']; steps=a['variables'][0]['step']
        self.assertEqual(levels['gap'],0)
        self.assertAlmostEqual(levels['range'][0],-10/3)
        self.assertEqual(levels['dropped'][3],10)
        self.assertEqual(steps['gap'],-1)
        self.assertEqual(steps['dropped'][3],0)
    def test_small_block_is_not_evidence_of_zero_gap(self):
        h=[[[30]]*24]*4
        a=block_stress(h,[[[0]]*24]*8,['x'],24,24,{'train_rows':384,'holdout_rows':96},'b'*64)
        level=a['variables'][0]['level']
        self.assertEqual(level['holdout_means'],[None]*4)
        self.assertIsNone(level['gap']);self.assertIsNone(level['range'])

if __name__=='__main__':
    unittest.main()

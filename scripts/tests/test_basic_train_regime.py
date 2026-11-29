from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_train_regime import train_regime


class TrainRegimeTest(unittest.TestCase):
    def test_unique_selected_rows_cross_original_midpoint(self):
        raw=[[i%4+(100 if i>=16 else 0),2] for i in range(32)]
        b=train_regime([raw[i:i+8] for i in range(0,len(raw)-7,2)],len(raw),['x','flat'],8,2,'ascending','a'*64)
        self.assertEqual(b['status'],'measured')
        self.assertEqual(b['early'],dict(start=1,end=16,first=1,last=16,distinct_rows=16))
        self.assertEqual(b['late'],dict(start=17,end=32,first=17,last=32,distinct_rows=16))
        self.assertEqual(b['variables'][0]['late_above'],16)
        self.assertEqual(b['variables'][0]['median_shift_iqr'],100/1.5)
        self.assertIsNone(b['variables'][1]['median_shift_iqr'])
    def test_prefix_never_manufactures_a_late_half(self):
        w=[[0]]*8
        b=train_regime([w]*180,960,['x'],8,1,'absent','b'*64)
        self.assertEqual(b['early']['last'],187)
        self.assertEqual(b['late']['distinct_rows'],0)
        self.assertEqual(b['status'],'insufficient')
        self.assertNotIn('variables',b)
    def test_disjoint_windows_have_exact_missing_middle_rows(self):
        w=[[0]]*8
        b=train_regime([w]*4,64,['x'],8,16,'absent','c'*64)
        self.assertEqual(b['early']['distinct_rows'],16)
        self.assertEqual(b['late']['last'],56)
        self.assertEqual(b['late']['distinct_rows'],16)

if __name__=='__main__':
    unittest.main()

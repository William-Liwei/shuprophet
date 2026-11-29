from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_near_copy import audit_near_copy,probe_indices


class NearCopyTest(unittest.TestCase):
    def test_exact_vs_near_and_unscaled_but_still_in_exact_comparison(self):
        w=lambda shift=0,hidden=4:[[i+shift,hidden] for i in range(8)]
        r=audit_near_copy([w(),w(),w()],[w(30),w()], [w(),w(.02),w(.08),w(2),w(hidden=5)],['x','fixed'],8,8,'a'*64)
        self.assertEqual(r['scaled_columns'],['x'])
        self.assertEqual(r['unscaled_columns'],['fixed'])
        self.assertEqual(r['holdout']['median_rms'],4)
        self.assertTrue(r['holdout']['median_censored'])
        self.assertEqual(r['synthetic']['within'],[3,4])
        self.assertEqual(r['synthetic']['within_not_exact'],[2,3])
        self.assertEqual(r['synthetic']['round_exact'],1)

    def test_probe_limit_first_last_no_repeat_and_scale_safe(self):
        self.assertEqual(list(probe_indices(3)),[0,1,2])
        picked=list(probe_indices(512))
        self.assertEqual((len(picked),len(set(picked)),picked[0],picked[-1]),(64,64,0,511))
        train=[[[i*1e-310] for i in range(8)]]*3
        full=audit_near_copy(train,[[[1e15]]*8]*120,train*100,['tiny'],8,2,'b'*64)
        self.assertEqual(full['calibration_rows'],12)
        self.assertEqual(full['holdout']['probed'],64)
        self.assertEqual(full['holdout']['median_rms'],8.)
        self.assertEqual(full['synthetic']['median_rms'],0.)

    def test_all_constant_is_unmeasured(self):
        t=[[[4]]*8]*3
        r=audit_near_copy(t,t,t,['constant'],8,8,'c'*64)
        self.assertEqual(r['status'],'no-training-scale')
        self.assertNotIn('holdout',r)

if __name__=='__main__':
    unittest.main()

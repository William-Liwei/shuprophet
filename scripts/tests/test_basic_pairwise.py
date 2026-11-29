from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_pairwise import paired_correlation
from basic_quality import temporal_evidence


class BasicPairwiseTests(unittest.TestCase):
    def test_sign_reversal_evades_marginal_and_temporal_metrics(self):
        x=[-2,-1,1,2]*12
        hold=[[a,-a] for a in x]
        made=[[a,a] for a in x]
        self.assertEqual(sorted(y for _,y in hold),sorted(y for _,y in made))
        temporal=temporal_evidence([hold],[made],2,48)
        self.assertEqual((temporal['acf_mae'],temporal['spectral_js_distance']),(0,0))
        result=paired_correlation([hold],[made],['left','right'])
        self.assertEqual(result['holdout']['median'],-1)
        self.assertEqual(result['synthetic']['median'],1)
        self.assertEqual(result['holdout']['bins'],[1,0,0,0,0])
        self.assertEqual(result['synthetic']['bins'],[0,0,0,0,1])

    def test_denominators_and_spread_are_not_invented(self):
        positive=[[x,x] for x in [-2,-1,1,2]*3]
        negative=[[x,-x] for x in [-2,-1,1,2]*3]
        flat=[[1.7,x] for x in range(12)]
        both=paired_correlation([positive]*4+[flat],[positive]*2+[negative]*2+[[[v,1.7] for v in range(12)]],['a','b'])
        self.assertEqual((both['holdout']['valid'],both['holdout']['total'],both['holdout']['q1'],both['holdout']['q3']),(4,5,1,1))
        self.assertEqual((both['synthetic']['median'],both['synthetic']['q1'],both['synthetic']['q3']),(0,-1,1))
        missing=paired_correlation([flat],[positive],['a','b'])
        self.assertEqual(missing['holdout'],dict(total=1,valid=0,constant=1,median=None,q1=None,q3=None,bins=[0]*5))
        self.assertIsNone(missing['synthetic']['q3'])
        self.assertEqual(paired_correlation([],[],['a'])['status'],'single-channel')

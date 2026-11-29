import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_forecast import forecast_probe, real_pairs, synthetic_pairs


class ForecastTests(unittest.TestCase):
    def test_overlap_deduplicates_in_source_and_never_joins_windows(self):
        self.assertEqual(real_pairs([[[0],[1],[2]],[[1],[2],[3]]],1,0),[(0,1),(1,2),(2,3)])
        sparse=[[[1],[4]],[[100],[120]]]
        self.assertEqual(real_pairs(sparse,10,0),[(1,4),(100,120)])
        self.assertEqual(synthetic_pairs(sparse,0),[(1,4),(100,120)])
        self.assertEqual(real_pairs([[[7],[7]],[[7],[7]]],5,0),[(7,7),(7,7)])

    def test_identical_data_requires_no_wins_and_scores_same_holdout(self):
        train=[[[i] for i in range(30)]]
        held=[[[i] for i in range(30,50)]]
        probe=forecast_probe(train,held,train,['x'],30)['variables'][0]
        self.assertEqual((probe['real_pairs'],probe['synthetic_pairs'],probe['holdout_pairs']),(29,29,19))
        self.assertEqual(probe['metrics']['persistence'],{'mae':1.0,'rmse':1.0})
        for key in ['real','synthetic','balanced']:
            self.assertAlmostEqual(probe['metrics'][key]['mae'],0,12)
        self.assertEqual(probe['balanced_vs_real'],{'lower':0,'tied':19,'higher':0})

    def test_mixture_exposes_paired_differences_and_unsupported_models(self):
        train=[[[i] for i in range(24)]]
        held=[[[i] for i in range(35,60)]]
        wrong=[[[2*i] for i in range(24)]]
        r=forecast_probe(train,held,wrong,['t'],30)['variables'][0]
        self.assertGreater(r['metrics']['balanced']['mae'],r['metrics']['real']['mae'])
        self.assertEqual(r['balanced_vs_real'],{'lower':0,'tied':0,'higher':24})
        constant=[[[1.7] for _ in range(22)]]
        r=forecast_probe(constant,held,wrong,['t'],30)['variables'][0]
        self.assertIsNone(r['metrics']['real'])
        self.assertIsNone(r['balanced_vs_real'])
        self.assertEqual(forecast_probe(train,held[:0],wrong,['t'],30)['variables'][0]['status'],'insufficient_holdout')

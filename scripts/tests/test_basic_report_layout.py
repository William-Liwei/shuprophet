import unittest
from basic_report_layout import evidence_sections, offline_report

class BasicReportLayoutTests(unittest.TestCase):
    def test_every_configuration_and_optional_evidence_row_is_preserved(self):
        rows=[('变量','x'),('窗口选择规则','keep this too'),('不认识的新指标','keep unknown rows'),
              ('窗口尾部持续性','a tail'),('一步预测试验','a test')]
        sections=evidence_sections(rows)
        self.assertEqual([s[0] for s in sections],['recipe','window-selection','tail-runs','forecast'])
        self.assertEqual([row for _,_,entries in sections for row in entries],rows)

    def test_static_navigation_and_output_escape_untrusted_text(self):
        page=offline_report(rows=[('<img src=x>','<script>unsafe</script>')],notes=['<a>'],
                            engine_label='Basic',source_sha256='" onerror=x').decode()
        self.assertNotIn('<script>',page)
        self.assertNotIn('<img src',page)
        self.assertNotIn('onerror=x',page)
        self.assertIn('&lt;script&gt;',page)
        self.assertIn('&lt;a&gt;',page)
        self.assertIn('href="#recipe"',page)
        self.assertIn('href="#evidence-index"',page)

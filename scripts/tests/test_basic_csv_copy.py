from pathlib import Path
import csv
import io
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from basic_engine import parse_csv_bytes
from basic_csv_copy import build_csv_copy, copy_headers, dataset_request


class CsvCopyTest(unittest.TestCase):
 def test_select_keeps_full_parsed_order_without_raw_time_or_identity(self):
  original = b'timestamp,power,site_11\n' + b''.join(
   f'2024-11-09T03:{i:02d}:00Z,{i%-6-eps:.15f},{1000+i}\n'.encode()
   for i in range(28) for eps in [0.00000000000003])
  meta, rows = parse_csv_bytes(original, 'secret.csv')
  result = build_csv_copy(meta,rows,[0],'aliases',True)
  self.assertEqual((result['rows'],result['columns']), (28,['time','signal_01']))
  self.assertEqual(result['preview'][0],['0',repr(rows[0][0])])
  body=result['csv']
  self.assertEqual(result['bytes'],len(body.encode()))
  self.assertNotIn('2024-11',body)
  self.assertNotIn('secret',body)
  self.assertNotIn('site_11',body)
  self.assertNotIn('1000',body)
  headers, values = parse_csv_bytes(body.encode(), 'new.csv')
  self.assertEqual(headers['columns'],['signal_01'])
  self.assertEqual(values,[[r[0]] for r in rows])
  self.assertEqual(meta['columns'],['power','site_11'])
  self.assertEqual(rows[27][1],1027)
 def test_labels_are_escaped_and_stay_unique(self):
  columns = ['\u200b\t＝1+2', "'＝1+2", ' line\r\nbreak ', 'watt,"peak"', ' co2\r','co2', 'x','“中文”','-'+'9'*79]
  headers=copy_headers(columns,'names',True)
  self.assertEqual(headers[:8],['time',"'＝1+2", "'＝1+2_2", 'line  break','watt,"peak"', 'co2','co2_2','x'])
  self.assertEqual(len(headers[-1]),80)
  self.assertTrue(headers[-1].startswith("'-"))
  result=build_csv_copy({'id':'csv-012345678901','source_csv_sha256':'b'*64,'columns':columns},
                        [[0.0]*len(columns)]*24,list(range(len(columns))),'names',True)
  self.assertEqual(next(csv.reader(io.StringIO(result['csv']))),headers)
 def test_request_does_not_accept_user_headers_ranges_types_or_duplicates(self):
  config=dict(dataset_id='csv-'+'1'*12,source_csv_sha256='a'*64,indices=[3,0],labels='aliases',row_index=False)
  self.assertEqual(dataset_request(config)[2],[0,3])
  for changed in (dict(indices=[]),dict(indices=[True]),dict(indices=[1,1]),dict(indices=[16]),
                  dict(indices=[-1]),dict(row_index=1),dict(labels={}),dict(source_csv_sha256='x'),
                  dict(dataset_id='equipment'),dict(include_source=True)):
   with self.subTest(changed=changed),self.assertRaises(ValueError):
    dataset_request(dict(config,**changed))

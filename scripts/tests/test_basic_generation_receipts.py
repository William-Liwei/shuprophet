import unittest
from basic_generation_receipts import GenerationReceipts, LIFETIME_MS


class TestReceipts(unittest.TestCase):
    def setUp(self):
        self.now=10_000_000
        self.j=GenerationReceipts(clock=lambda:self.now,capacity=2)
        self.source='demo-123456789abc'
        self.jobs={self.source:({'kind':'discover'},None)}
        self.attempts=[]
        self.quota_full=False
        self.envelope={'process':self.j.process,'id':'a'*32,'issued':self.now,
                       'recipe':{'discovery_id':self.source,'count':8,'seed':0,'target':0,'strength':.08}}
    def generate(self, cfg):
        self.attempts.append(cfg)
        if self.quota_full:return 429,{'error':'quota'}
        job={'id':f'demo-{len(self.attempts):012x}','config':cfg,'status':'completed','kind':'generate'}
        self.jobs[job['id']]=(job,None)
        return 202,job
    def attempt(self, body=None, run=False):
        return self.j.handle(self.envelope if body is None else body,run=run,jobs=self.jobs,generate=self.generate)[1]
    def test_exact_once_and_no_schema_guessing(self):
        self.assertEqual(self.attempt()['state'],'missing')
        self.assertEqual(self.attempts,[])
        first=self.attempt(run=True)
        self.quota_full=True
        self.assertEqual(self.attempt(),first)
        self.assertEqual(self.attempt(run=True),first)
        self.assertEqual(len(self.attempts),1)
        self.assertEqual(first['job']['config']['target'],0)
        changed={**self.envelope,'recipe':{**self.envelope['recipe'],'target':None}}
        self.assertEqual(self.attempt(changed,run=True)['state'],'mismatch')
        self.assertEqual(self.attempt({**self.envelope,'issued':self.now+7},run=True)['state'],'mismatch')
        del self.jobs[first['job']['id']]
        self.assertEqual(self.attempt(run=True)['state'],'removed')
        self.assertEqual(len(self.attempts),1)
    def test_expired_restarted_and_capacity_are_nonmutating(self):
        self.assertEqual(self.attempt({**self.envelope,'process':'z'*32},run=True)['state'],'restarted')
        self.assertEqual(self.attempt({**self.envelope,'id':'x'},run=True)['state'],'invalid')
        self.attempt(run=True)
        self.attempt({**self.envelope,'id':'b'*32},run=True)
        self.assertEqual(self.attempt({**self.envelope,'id':'c'*32},run=True)['state'],'journal-full')
        self.now+=LIFETIME_MS
        self.assertEqual(self.attempt(run=True)['state'],'expired')
        self.assertEqual(len(self.attempts),2)
        self.assertEqual(self.attempt({**self.envelope,'issued':self.now},run=True)['state'],'recorded')
        self.assertEqual(len(self.j.rows),1)
    def test_quota_retry_source_removal_and_explicit_new_operation(self):
        self.quota_full=True
        self.assertEqual(self.attempt(run=True)['state'],'limited')
        self.assertEqual(self.attempt()['state'],'missing')
        self.quota_full=False
        first=self.attempt(run=True)
        second=self.attempt({**self.envelope,'id':'b'*32},run=True)
        self.assertNotEqual(first['job']['id'],second['job']['id'])
        del self.jobs[self.source]
        self.assertEqual(self.attempt({**self.envelope,'id':'c'*32},run=True)['state'],'source-missing')

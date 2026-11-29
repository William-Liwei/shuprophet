"""Bounded process-local journal for at-most-once Basic generation."""
import math
import re
import secrets
import time

LIFETIME_MS = 24 * 60 * 60 * 1000
CAPACITY = 2048
_TOKEN = re.compile(r'[a-f0-9]{32}')
_SOURCE = re.compile(r'demo-[a-f0-9]{12}')

class GenerationReceipts:
    def __init__(self, clock=None, capacity=CAPACITY):
        self.process = secrets.token_hex(16)
        self.rows = {}
        self.clock = clock or (lambda: int(time.time() * 1000))
        self.capacity = capacity

    def handle(self, body, *, run, jobs, generate):
        """Caller serializes with the same lock as job creation and removal."""
        def response(state, status=200, **extra):
            return status, {'state': state, **extra}
        if not isinstance(body, dict) or set(body) != {'process','id','issued','recipe'}:
            return response('invalid', 400)
        if body['process'] != self.process:
            return response('restarted')
        now = self.clock()
        issued, key, recipe = body['issued'], body['id'], body['recipe']
        if type(issued) is not int or not isinstance(key,str) or not _TOKEN.fullmatch(key):
            return response('invalid', 400)
        if issued > now + 300000 or now - issued >= LIFETIME_MS:
            return response('expired')
        fields = ('discovery_id','count','seed','target','strength')
        if not isinstance(recipe,dict) or set(recipe) != set(fields):
            return response('invalid', 400)
        source, n, seed, target, strength = (recipe[k] for k in fields)
        if (not isinstance(source,str) or not _SOURCE.fullmatch(source)
            or type(n) is not int or not 8 <= n <= 512
            or type(seed) is not int or not 0 <= seed < 2**31
            or (target is not None and (type(target) is not int or not 0 <= target <= 2))
            or type(strength) not in (float,int) or not .01 <= strength <= .3 or not math.isfinite(strength)):
            return response('invalid',400)
        signature = (issued,source,n,seed,target,strength)
        before = self.rows.get(key)
        if before and now-before[0][0] >= LIFETIME_MS:
            del self.rows[key]
            before = None
        if before:
            if before[0] != signature:
                return response('mismatch',409)
            job = jobs.get(before[1])
            return response('recorded',job=job[0]) if job else response('removed')
        if not run:
            return response('missing')
        if source not in jobs:
            return response('source-missing')
        self.rows = {k:v for k,v in self.rows.items() if now-v[0][0] < LIFETIME_MS}
        if len(self.rows) >= self.capacity:
            return response('journal-full')
        # The generator publishes a job into the shared jobs dict before returning.
        status, record = generate(recipe)
        if status != 202:
            return response('limited' if status == 429 else 'invalid', error=record.get('error',''))
        self.rows[key] = (signature,record['id'])
        return response('recorded',job=record)

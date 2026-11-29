"""Bounded diagnostics of independent real and synthetic windows (no extra dependencies)."""
import cmath
from functools import lru_cache
import math

MAX_LAGS = 12

def mean(xs):
    return math.fsum(xs) / len(xs)

@lru_cache(maxsize=10)
def fft_plan(n):
    bits = n.bit_length()-1
    rev = [0]*n
    for i in range(1,n):
        rev[i]=(rev[i>>1]>>1)|((i&1)<<(bits-1))
    twiddle = [cmath.exp(-2j * math.pi * k / n) for k in range(n//2)]
    return rev,twiddle

def power_spectrum(centered):
    n=1<<(len(centered)-1).bit_length()
    rev,twiddle=fft_plan(n)
    v=[centered[i] if i<len(centered) else 0.0 for i in rev]
    step=2
    while step<=n:
        half=step//2
        jump=n//step
        for i in range(0,n,step):
            for j in range(half):
                k=i+j
                t=twiddle[j*jump]*v[k+half]
                v[k],v[k+half]=v[k]+t,v[k]-t
        step*=2
    p=[abs(v[k])**2 for k in range(1,n//2+1)]
    total=sum(p)
    return [x/total for x in p] if total>0 else None

def by_channel(windows, num_columns, size):
    lags=range(1,min(MAX_LAGS,size-1)+1)
    result=[]
    hann=[.5-.5*math.cos(math.tau*t/(size-1)) for t in range(size)]
    spectrum_size=(1<<(size-1).bit_length())//2
    for col in range(num_columns):
        e=[0.]*len(lags); p=[0.]*spectrum_size
        acf_n=spec_n=0
        for w in windows:
            row=[point[col] for point in w]
            center=mean(row)
            x=[v-center for v in row]
            denom=sum(v*v for v in x)
            if denom<=1e-24:
                continue
            for lag in lags:
                e[lag-1]+=sum(a*b for a,b in zip(x[:-lag],x[lag:]))/denom
            acf_n+=1
            spec=power_spectrum([a*b for a,b in zip(x,hann)])
            if spec:
                for k,v in enumerate(spec):p[k]+=v
                spec_n+=1
        result.append(([v/acf_n if acf_n else None for v in e], [v/spec_n if spec_n else None for v in p]))
    return result

def js_distance(p,q):
    def contribution(a,b):
        return a*math.log2((2*a)/(a+b)) if a else 0.
    total=0.5*sum(contribution(a,b)+contribution(b,a) for a,b in zip(p,q))
    return math.sqrt(max(total,0.))

def temporal_evidence(holdout, generated, num_columns, size):
    real=by_channel(holdout,num_columns,size); synth=by_channel(generated,num_columns,size)
    def rounded_transpose(side,index):
        return [[round(x,7) if x is not None else None for x in row] for row in zip(*(r[index] for r in side))]
    loss=[]; divergence=[]
    for r,s in zip(real,synth):
        if r[0][0] is not None and s[0][0] is not None:
            loss.append(mean([abs(a-b) for a,b in zip(r[0],s[0])]))
        if r[1][0] is not None and s[1][0] is not None:
            divergence.append(js_distance(r[1],s[1]))
    result={'acf':{'real':rounded_transpose(real,0),'synthetic':rounded_transpose(synth,0)},
            'spectrum':{'real':rounded_transpose(real,1),'synthetic':rounded_transpose(synth,1)}}
    if loss:result['acf_mae']=round(mean(loss),6)
    if divergence:result['spectral_js_distance']=round(mean(divergence),6)
    return result

def normalized_window(w):
    return tuple(tuple(round(v,4) for v in p) for p in w)


def exact_duplicate_rate(training,generated):
    signatures={normalized_window(w) for w in training}
    return sum(normalized_window(w) in signatures for w in generated)/len(generated)

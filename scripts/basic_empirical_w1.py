"""Exact W1 for the two retained empirical distributions in native units."""
from bisect import bisect_left,bisect_right
import math

METHOD='empirical-w1-cdf-linear-merge-v1'


def integrate(xs,ys):
    """Integrate the gap between normalized empirical CDFs; arrays sorted."""
    nx,ny=len(xs),len(ys)
    if not nx or not ny:
        raise ValueError('Empirical W1 requires at least one value on both sides')
    i=j=0
    point=min(xs[0],ys[0])
    denominator=nx*ny

    positive=False
    small=[]

    def intervals():
        nonlocal i,j,point,positive
        while True:
            while i<nx and xs[i]==point:i+=1
            while j<ny and ys[j]==point:j+=1
            if i==nx and j==ny:
                return
            following=min(xs[i] if i<nx else math.inf,ys[j] if j<ny else math.inf)
            gap=abs(i*ny-j*nx)
            span=following-point
            positive |= bool(gap) and span>0
            if gap and span<1e-280:
                small.append(math.ldexp(span,500)*(gap/denominator))
            else:
                yield span*(gap/denominator)
            point=following
    bulk=math.fsum(intervals())
    w=math.fsum((bulk,math.ldexp(math.fsum(small),-500)))
    return w,positive and w==0


def distance(xs,ys):
    return integrate(xs,ys)[0]


def summarize_variable(name,xs,ys,scale):
    w,below_float=integrate(xs,ys)
    normalized=w/scale if scale>0 else None
    state='computed'
    if below_float:
        state='native-below-float'
        normalized=None
    elif normalized is None:
        state='constant-holdout'
    elif not math.isfinite(normalized):
        state='unrepresentable-scale'
        normalized=None
    return dict(variable=name,native=w,native_below_float=below_float,holdout_sd=scale,
                normalized=normalized,normalization=state,
                holdout_below=bisect_left(xs,ys[0]),holdout_above=len(xs)-bisect_right(xs,ys[-1]),
                synthetic_below=bisect_left(ys,xs[0]),synthetic_above=len(ys)-bisect_right(ys,xs[-1]))


def report(variables,nx,ny,distinct,source_sha256):
    centers=[r['normalized'] for r in variables if r['normalized'] is not None]
    return dict(method=METHOD,source_sha256=source_sha256,holdout_visits=nx,synthetic_visits=ny,
                distinct_holdout_rows=distinct,variables=variables,normalized_contributors=len(centers),
                normalized_mean=math.fsum(x/len(centers) for x in centers) if centers else None)

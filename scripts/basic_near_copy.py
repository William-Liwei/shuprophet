"""Bounded same-step near-neighbor audit; no neighbor or source rows returned."""
from math import sqrt
from statistics import mean, median, pstdev

from basic_quality import normalized_window

METHOD='same-step-near-training-rms-v1'
MAX_PROBES=64
CLOSE_BANDS=(.01,.05)
CEILING=8.


def probe_indices(count, limit=MAX_PROBES):
    if count<=limit:
        return range(count)
    return [k*(count-1)//(limit-1) for k in range(limit)]


def audit_near_copy(train, holdout, synthetic, columns, width, stride, source_sha256):
    overlap=max(0,width-stride)
    distinct=[row for i,window in enumerate(train) for row in window[overlap if i else 0:]]
    calibration=[]
    unscaled=[]
    for j,name in enumerate(columns):
        seq=[row[j] for row in distinct]
        scale=pstdev(seq)
        if scale:
            calibration.append((j,mean(seq),scale))
        else:
            unscaled.append(name)
    selected=[columns[j] for j,_,_ in calibration]
    schema=dict(method=METHOD,source_sha256=source_sha256,window=width,stride=stride,
                train_windows=len(train),calibration_rows=len(distinct),
                columns=list(columns),scaled_columns=selected,unscaled_columns=unscaled,
                thresholds=list(CLOSE_BANDS),ceiling=CEILING,probe_limit=MAX_PROBES)
    if not calibration:
        return dict(schema,status='no-training-scale')
    def z(x,anchor,scale):
        d=x-anchor
        # Float saturation is tighter than any output classification can
        # distinguish. A training standardized point cannot exceed sqrt(n)
        # (n <= 180*256) in absolute value. For 512 coordinates, a gap
        # from 10000 to this bound already exceeds RMS 8 on its own.
        bound=10000*scale
        if d>=bound:return 10000.
        if d<=-bound:return -10000.
        return d/scale
    def vector(window):
        return tuple(z(p[j],anchor,scale) for p in window for j,anchor,scale in calibration)
    refs=list(dict.fromkeys(vector(w) for w in train))
    exact={normalized_window(w) for w in train}
    dims=width*len(calibration)
    ceiling2=CEILING*CEILING*dims
    def nearest(query):
        best=ceiling2
        for r in refs:
            d=0.
            for a,b in zip(query,r):
                v=a-b
                d+=v*v
                if d>=best:
                    break
            else:
                best=d
                if best==0:break
        return sqrt(best/dims)
    def side(windows):
        probes=probe_indices(len(windows))
        hits=[0]*len(CLOSE_BANDS)
        approximate=[0]*len(CLOSE_BANDS)
        repeats=0
        observed=[]
        for i in probes:
            w=windows[i]; is_exact=normalized_window(w) in exact
            d=nearest(vector(w))
            observed.append(d)
            repeats+=is_exact
            for j,t in enumerate(CLOSE_BANDS):
                if d<=t:
                    hits[j]+=1
                    approximate[j]+=not is_exact
        capped=sum(d>=CEILING for d in observed)
        return dict(available=len(windows),probed=len(probes),round_exact=repeats,
                    within=hits,within_not_exact=approximate,
                    median_rms=median(observed),capped=capped,median_censored=capped>(len(probes)-1)//2)
    return dict(schema,status='measured',holdout=side(holdout),synthetic=side(synthetic))

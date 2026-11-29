"""Count window-local tail excursions with training-only rule calibration."""
import math
from statistics import median

METHOD = 'training-tail-excursions-v1'
RULES = (('high90', .90, True),('high95', .95, True),('low10', .10, False),('low05', .05, False))


def quantile(sorted_values, p):
    k=(len(sorted_values)-1)*p
    lo,hi=math.floor(k),math.ceil(k)
    return sorted_values[lo]+(k-lo)*(sorted_values[hi]-sorted_values[lo])


def exposure(windows, variable, threshold, above, width):
    predicate=(lambda n:n>threshold) if above else (lambda n:n<threshold)
    total_points=windows_hit=segments=censored=starts=0
    lengths=[]
    for window in windows:
        active=0
        any_hit=False
        for end in range(width+1):
            if end<width and predicate(window[end][variable]):
                active+=1
            elif active:
                start=end-active
                total_points+=active
                segments+=1
                any_hit=True
                starts+=start>0
                if start==0 or end==width:
                    censored+=1
                else:
                    lengths.append(active)
                active=0
        windows_hit+=any_hit
    bins=[0,0,0,0]
    for run in lengths:
        bins[0 if run==1 else 1 if run<=3 else 2 if run<=7 else 3]+=1
    return dict(windows=len(windows),point_visits=len(windows)*width,tail_visits=total_points,
                hit_windows=windows_hit,segments=segments,starts_observed=starts,
                boundary_segments=censored,complete=len(lengths),bins=bins,
                median_complete=median(lengths) if len(lengths)>=4 else None,
                longest_complete=max(lengths,default=None))


def tail_runs(train, holdout, synthetic, columns, width, stride, source_sha256):
    # `train` preserves original source order and includes exactly the recipe's
    # selected prefix. Skip the overlapping prefix of every subsequent window.
    offset=max(0,width-stride)
    calibration=[row for i,window in enumerate(train) for row in window[offset if i else 0:]]
    variables=[]
    for c,name in enumerate(columns):
        values=sorted(row[c] for row in calibration)
        entries=[]
        for id,p,above in RULES:
            threshold=quantile(values,p)
            entries.append(dict(id=id,threshold=threshold,
                holdout=exposure(holdout,c,threshold,above,width),
                synthetic=exposure(synthetic,c,threshold,above,width)))
        variables.append(dict(variable=name,flat_training=values[0]==values[-1],rules=entries))
    return dict(method=METHOD,window=width,stride=stride,source_sha256=source_sha256,calibration_rows=len(calibration),
                holdout_distinct_rows=width+(len(holdout)-1)*min(stride,width),variables=variables)

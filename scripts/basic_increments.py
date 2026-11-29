"""Compare raw and trend-adjusted finite increments at matched row horizons."""
from math import ceil, floor, fsum

METHOD='same-window-horizon-increments-v1'
SPANS=(1,2,4,8,16,32)


def quantile(values, q):
    pos=(len(values)-1)*q
    lo,hi=floor(pos),ceil(pos)
    return values[lo]+(pos-lo)*(values[hi]-values[lo])


def summarize(values):
    n=len(values)
    values.sort()
    magnitude=sorted(map(abs,values))
    return dict(pairs=n,signed_p10=quantile(values,.1),signed_p50=quantile(values,.5),signed_p90=quantile(values,.9),
                absolute_p50=quantile(magnitude,.5),absolute_p90=quantile(magnitude,.9))


def observation(rows, variable, width):
    """Fit slope using centered integer positions, not source timestamps."""
    x=[i-(width-1)/2 for i in range(width)]
    denom=fsum(i*i for i in x)
    data=[]
    for window in rows:
        v=[point[variable] for point in window]
        a=v[0]
        slope=fsum(x[i]*(z-a) for i,z in enumerate(v))/denom
        data.append((v,slope))
    return data


def horizon(data,k):
    raw=[]; adjusted=[]
    for row,slope in data:
        local=slope*k
        delta=[b-a for a,b in zip(row,row[k:])]
        raw.extend(delta)
        adjusted.extend(d-local for d in delta)
    return {'raw':summarize(raw),'detrended':summarize(adjusted)}


def window_increments(holdout, synthetic, columns, width, stride, source_sha256):
    spans=[k for k in SPANS if k<=width//2]
    variables=[]
    for c,name in enumerate(columns):
        a=observation(holdout,c,width)
        b=observation(synthetic,c,width)
        entries=[]
        for k in spans:
            per_window=width-k
            pairs=per_window+(len(holdout)-1)*min(per_window,stride)
            entries.append(dict(steps=k,holdout_distinct_pairs=pairs,holdout=horizon(a,k),synthetic=horizon(b,k)))
        variables.append(dict(variable=name,horizons=entries))
    return dict(method=METHOD,window=width,stride=stride,source_sha256=source_sha256,variables=variables)

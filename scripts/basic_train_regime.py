"""Chronological early/late training audit, never reads the held-out segment."""
from math import floor,ceil,isfinite

METHOD='actual-training-midpoint-v1'
MIN_DISTINCT=8


def quantile(seq,p):
    j=(len(seq)-1)*p
    lo,hi=floor(j),ceil(j)
    return seq[lo]+(j-lo)*(seq[hi]-seq[lo])


def train_regime(windows,train_rows,columns,width,stride,order,source_sha256):
    midpoint=train_rows//2
    sides=[[],[]]; indices=[[],[]]
    overlap=max(0,width-stride)
    for i,window in enumerate(windows):
        for pos in range(overlap if i else 0,width):
            data_row=i*stride+pos+1
            target=int(data_row>midpoint)
            sides[target].append(window[pos])
            indices[target].append(data_row)
    def summary(j,begin,end):
        rows=indices[j]
        return dict(start=begin,end=end,distinct_rows=len(rows),
                    first=rows[0] if rows else None,last=rows[-1] if rows else None)
    evidence=dict(method=METHOD, source_sha256=source_sha256,columns=list(columns),window=width,stride=stride,
                  order=order,minimum=MIN_DISTINCT,train_rows=train_rows,train_windows=len(windows),
                  early=summary(0,1,midpoint),late=summary(1,midpoint+1,train_rows))
    if min(map(len,sides))<MIN_DISTINCT:
        return dict(evidence,status='insufficient')
    result=[]
    a,b=sides
    for c,name in enumerate(columns):
        early=sorted(row[c] for row in a)
        late=sorted(row[c] for row in b)
        p10=quantile(early,.1); p90=quantile(early,.9)
        center=quantile(early,.5); next_center=quantile(late,.5)
        iqr=quantile(early,.75)-quantile(early,.25)
        effect=(next_center-center)/iqr if iqr>0 else None
        if effect is not None and not isfinite(effect):
            effect=None
        result.append(dict(variable=name,early_p10=p10,early_p90=p90,early_median=center,early_iqr=iqr,
                           late_median=next_center,late_iqr=quantile(late,.75)-quantile(late,.25),
                           late_below=sum(x<p10 for x in late),late_above=sum(x>p90 for x in late),
                           median_shift_iqr=effect))
    return dict(evidence,status='measured',variables=result)

"""Leave-one-period sensitivity over fixed disjoint held-out row blocks."""
from bisect import bisect_right
from math import fsum

METHOD='fixed-holdout-quarter-leave-block-out-v1'
BLOCKS=4
MIN_WINDOWS=2
MIN_PERIODS=3
KINDS=('level','step')


def select_blocks(train_rows,holdout_rows,width,stride,count):
    edges=[holdout_rows*i//BLOCKS for i in range(BLOCKS+1)]
    geometry=[dict(start=train_rows+edges[i]+1,end=train_rows+edges[i+1],first=None,last=None,used=0)
              for i in range(BLOCKS)]
    ids=[[] for _ in range(BLOCKS)]
    overlap=boundaries=0
    for i in range(count):
        start=i*stride; stop=start+width
        j=bisect_right(edges,start)-1
        if stop>edges[j+1]:
            boundaries+=1
        elif geometry[j]['last'] is not None and train_rows+start+1<=geometry[j]['last']:
            overlap+=1
        else:
            b=geometry[j]
            if b['first'] is None:b['first']=train_rows+start+1
            b['last']=train_rows+stop
            b['used']+=1
            ids[j].append(i)
    return geometry,ids,dict(overlap=overlap,boundary=boundaries)


def statistic(window,c,kind):
    values=[row[c] for row in window]
    if kind=='step':
        return fsum(abs(b-a) for a,b in zip(values,values[1:]))/(len(values)-1)
    return fsum(values)/len(values)


def compare(group_values,generated):
    baseline=fsum(generated)/len(generated)
    group_means=[fsum(x)/len(x) if len(x)>=MIN_WINDOWS else None for x in group_values]
    accepted=[i for i,x in enumerate(group_means) if x is not None]
    combined=[v for i in accepted for v in group_values[i]]
    pooled=baseline-fsum(combined)/len(combined) if combined else None
    reduced=[None]*BLOCKS
    if len(accepted)>=MIN_PERIODS:
        for skip in accepted:
            retained=[v for i in accepted if i!=skip for v in group_values[i]]
            reduced[skip]=baseline-fsum(retained)/len(retained)
    valid=[x for x in reduced if x is not None]
    return dict(synthetic=baseline,holdout_means=group_means,gap=pooled,
                dropped=reduced,range=[min(valid),max(valid)] if valid else None)


def block_stress(holdout,synthetic,columns,width,stride,split,digest):
    geometry,ids,excluded=select_blocks(split['train_rows'],split['holdout_rows'],width,stride,len(holdout))
    comparisons=[]
    for channel,name in enumerate(columns):
        row={'variable':name}
        for kind in KINDS:
            a=[[statistic(holdout[i],channel,kind) for i in group] for group in ids]
            b=[statistic(window,channel,kind) for window in synthetic]
            row[kind]=compare(a,b)
        comparisons.append(row)
    return dict(method=METHOD,window=width,stride=stride,source_sha256=digest,selected_holdout=len(holdout),
                synthetic_windows=len(synthetic),min_windows=MIN_WINDOWS,min_periods=MIN_PERIODS,blocks=geometry,
                excluded=excluded,variables=comparisons)

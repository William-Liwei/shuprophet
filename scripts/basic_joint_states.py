"""Empirical co-occurrence under a single training-only two-variable partition."""
from bisect import bisect_left

METHOD='training-joint-tertile-occupancy-v1'


def cutpoints(values):
    ys=sorted(values)

    def q(p):
        i=(len(ys)-1)*p
        j=int(i)
        return ys[j]+(i-j)*(ys[min(j+1,len(ys)-1)]-ys[j])

    # A cut at the largest training value is retained if needed to separate
    # new out-of-support high values; exact threshold ties use the lower band.
    return sorted({q(1/3),q(2/3)})


def count_state(rows,cuts):
    n=len(cuts[0])+1
    m=len(cuts[1])+1
    counts=[[0]*m for _ in range(n)]
    for a,b in rows:
        counts[bisect_left(cuts[0],a)][bisect_left(cuts[1],b)]+=1
    return counts


def marginal(matrix):
    return [[sum(row) for row in matrix],[sum(column) for column in zip(*matrix)]]


def distances(holdout,synthetic):
    a=[x for row in holdout for x in row]
    b=[x for row in synthetic for x in row]
    denom_a,denom_b=sum(a),sum(b)
    def tv(x,y):
        return sum(abs(m/denom_a-n/denom_b) for m,n in zip(x,y))/2
    return {'joint':tv(a,b),'marginal':[tv(x,y) for x,y in zip(marginal(holdout),marginal(synthetic))]}


def joint_states(train,holdout,synthetic,columns,width,stride,source_sha256):
    protocol=dict(method=METHOD,window=width,stride=stride,columns=list(columns),source_sha256=source_sha256)
    if len(columns)!=2:
        return dict(protocol,status='single-channel')
    overlap=max(0,width-stride)
    observed=[row for i,window in enumerate(train) for row in window[overlap if i else 0:]]
    distinct=[list(row) for row in zip(*observed)]
    flat=[name for name,axis in zip(columns,distinct) if min(axis)==max(axis)]
    if flat:
        return dict(protocol,status='flat-training',flat=flat,calibration_rows=len(observed))
    cuts=list(map(cutpoints,distinct))
    reference=count_state((point for window in holdout for point in window),cuts)
    candidate=count_state((point for window in synthetic for point in window),cuts)
    return dict(protocol,status='measured',calibration_rows=len(observed),cuts=cuts,
                holdout_distinct_rows=width+(len(holdout)-1)*min(stride,width),
                totals={'train':len(observed),'holdout':len(holdout)*width,'synthetic':len(synthetic)*width},
                matrices={'train':count_state(observed,cuts),'holdout':reference,'synthetic':candidate},
                tv=distances(reference,candidate))

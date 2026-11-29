"""Conditional transitions over the exact same trained bins as joint occupancy."""
from bisect import bisect_left
from math import fsum

METHOD='training-joint-tertile-one-step-transition-v1'
MIN_ORIGIN=8


def transitions(windows,cuts,skip=0):
    sizes=[len(x)+1 for x in cuts]
    n=sizes[0]*sizes[1]
    matrix=[[0]*n for _ in range(n)]
    for i,rows in enumerate(windows):
        labels=[bisect_left(cuts[0],a)*sizes[1]+bisect_left(cuts[1],b) for a,b in rows]
        start=skip if i else 0
        for j in range(start,len(labels)-1):
            matrix[labels[j]][labels[j+1]]+=1
    return matrix


def compare(holdout,synthetic,floor=MIN_ORIGIN):
    origins=[]
    for a,b in zip(holdout,synthetic):
        na,nb=sum(a),sum(b)
        tv=fsum(abs(x/na-y/nb) for x,y in zip(a,b))/2 if min(na,nb)>=floor else None
        origins.append(dict(holdout=na,synthetic=nb,tv=tv))
    comparable=[x for x in origins if x['tv'] is not None]
    covered=sum(x['holdout'] for x in comparable)
    return dict(origins=origins,comparable_holdout_visits=covered,
                weighted_tv=fsum(x['holdout']*x['tv'] for x in comparable)/covered if covered else None)


def joint_dynamics(joint, train,holdout,synthetic):
    result=dict(method=METHOD,status=joint['status'],source_sha256=joint['source_sha256'])
    if joint['status']!='measured':
        return result
    cuts=joint['cuts']; width=joint['window']; stride=joint['stride']; length=width-1
    # Adjacent source pairs overlap by (length-stride), one fewer than rows.
    a=transitions(train,cuts,max(0,length-stride));b=transitions(holdout,cuts)
    c=transitions(synthetic,cuts)
    return dict(result,min_origin=MIN_ORIGIN,
                totals=dict(train=length+(len(train)-1)*min(length,stride),holdout=len(holdout)*length,
                            synthetic=len(synthetic)*length),
                distinct_holdout_pairs=length+(len(holdout)-1)*min(length,stride),
                matrices=dict(train=a,holdout=b,synthetic=c),comparison=compare(b,c))

"""Aggregate exact Basic template draws without returning source identities."""
from collections import Counter

METHOD='basic-with-replacement-template-provenance-v1'


def union_rows(indices,width,stride):
    covered=0; end=0
    for i in sorted(set(indices)):
        start=i*stride
        stop=start+width
        covered+=stop-max(start,end)
        end=stop
    return covered


def scope(indices,width,stride):
    distinct=union_rows(indices,width,stride)
    return {'windows':len(indices),'distinct_rows':distinct,'point_visits':len(indices)*width}


def template_supply(modes,width,stride,digest):
    all_rows=scope(range(len(modes)),width,stride)
    groups=[scope([i for i,k in enumerate(modes) if k==mode],width,stride) for mode in range(3)]
    return dict(method=METHOD,window=width,stride=stride,source_sha256=digest,global_pool=all_rows,modes=groups)


def draw_templates(source_rows,rng,count,strength,sigma):
    rows=[]; offsets=[]
    eligible=range(len(source_rows))
    for _ in range(count):
        offset=rng.choice(eligible)
        offsets.append(offset)
        rows.append([[round(v+rng.gauss(0,strength*sigma[j]),4) for j,v in enumerate(p)]
                     for p in source_rows[offset]])
    return rows,offsets


def template_draws(modes,width,stride,digest,target,drawn_offsets):
    # Match the pre-existing generation sequence: grouped by mode then by
    # original position, equivalent to flattening discovery's groups.
    eligible=[i for k in (range(3) if target is None else [target]) for i,label in enumerate(modes) if label==k]
    draw=Counter(eligible[i] for i in drawn_offsets)
    count=len(drawn_offsets)
    groups=[sum(n for i,n in draw.items() if modes[i]==k) for k in range(3)]
    return dict(method=METHOD,window=width,stride=stride,source_sha256=digest,target=target,
                candidate=scope(eligible,width,stride),selected_draws=count,distinct_templates=len(draw),
                reuse_draws=count-len(draw),max_template_draws=max(draw.values(),default=0),
                drawn_distinct_rows=union_rows(draw,width,stride),drawn_point_visits=count*width,mode_draws=groups)

"""Window-position audit in original units. Never returns observation values."""
from math import ceil, floor, fsum
from statistics import median

METHOD = 'within-window-baseline-phase-v1'


def distinct_positions(windows, stride, first, last):
    # All windows select a regularly spaced prefix. A phase intersects its own
    # next copy iff their widths exceed the stride, irrespective of other phases.
    return (last-first+1) + (windows-1)*min(stride, last-first+1) if windows else 0


def summarize(rows, c, first, last):
    values = sorted(fsum(window[i][c]-window[0][c] for i in range(first,last+1))/(last-first+1)
                    for window in rows)
    n = len(values)

    def quantile(q):
        x = (n-1)*q
        a,b = floor(x),ceil(x)
        return values[a] + (x-a)*(values[b]-values[a])

    return {'windows':n,'point_visits':n*(last-first+1),
            'negative':sum(v<0 for v in values),'flat':sum(v==0 for v in values),'positive':sum(v>0 for v in values),
            'median':median(values) if n else None,
            'q1':quantile(.25) if n>=4 else None,'q3':quantile(.75) if n>=4 else None}


def window_phases(holdout, generated, columns, window, stride, digest):
    if window < 4 or stride < 1:
        raise ValueError('Invalid phase window shape')
    # Exclude the anchor, whose forced zero would bias the first group;
    # distribute remaining positions deterministically, earliest gets remainder.
    base, extra = divmod(window-1,3)
    first = 1
    phases = []
    for idx,key in enumerate(('early','middle','late')):
        last = first + base + (idx<extra) - 1
        support = distinct_positions(len(holdout),stride,first,last)
        phases.append({'id':key,'first_step':first,'last_step':last,
            'holdout_distinct_rows':support,
            'variables':[{'holdout':summarize(holdout,c,first,last),
                          'synthetic':summarize(generated,c,first,last)}
                         for c in range(len(columns))]})
        first=last+1
    return {'method':METHOD,'window':window,'stride':stride,'source_sha256':digest,
            'columns':list(columns),'phases':phases}

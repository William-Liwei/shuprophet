"""Descriptive same-step correlation summaries; never exports observations."""

from bisect import bisect_right
import math
from statistics import median

METHOD = 'same-step-window-pearson-v1'
CUTS = (-.6,-.2,.2,.6)


def centered(values):
    if all(v == values[0] for v in values):
        return None
    scale = max(abs(v) for v in values)
    ratios = [v / scale for v in values]
    offset = math.fsum(ratios) / len(ratios)
    return [v - offset for v in ratios]


def coefficient(window):
    a = centered([point[0] for point in window])
    b = centered([point[1] for point in window])
    if a is None or b is None:
        return None
    denominator = math.sqrt(math.fsum(x*x for x in a)) * math.sqrt(math.fsum(x*x for x in b))
    if denominator == 0:
        return None
    r = math.fsum(x*y for x,y in zip(a,b)) / denominator
    return round(max(-1.,min(1.,r)),6)


def summarize(windows):
    values = sorted(r for window in windows if (r := coefficient(window)) is not None)
    bins = [0]*(len(CUTS)+1)
    for r in values:
        bins[bisect_right(CUTS,r)] += 1

    def quantile(p):
        index = (len(values)-1)*p
        lower = math.floor(index)
        upper = math.ceil(index)
        return round(values[lower]+(index-lower)*(values[upper]-values[lower]),6)

    return dict(total=len(windows),valid=len(values),constant=len(windows)-len(values),bins=bins,
                median=round(median(values),6) if values else None,
                q1=quantile(.25) if len(values)>=4 else None,
                q3=quantile(.75) if len(values)>=4 else None)


def paired_correlation(holdout, generated, columns):
    if len(columns)!=2:
        return dict(method=METHOD,status='single-channel')
    return dict(method=METHOD,status='measured',columns=list(columns),cuts=list(CUTS),
                holdout=summarize(holdout),synthetic=summarize(generated))

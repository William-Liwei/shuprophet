"""Deterministic exact-pair one-step diagnostic for Basic; not a benchmark."""
from math import fsum, isclose, isfinite, sqrt

PROBE_VERSION = 'basic-one-step-linear-v1'
MIN_PAIRS = 16
METHODS = ('persistence', 'real', 'synthetic', 'balanced')


def real_pairs(windows, stride, col):
    """A source-row pair counts once even if retained windows overlap."""
    seen, pairs = set(), []
    for index, window in enumerate(windows):
        for offset in range(len(window) - 1):
            pos = index * stride + offset
            if pos not in seen:
                seen.add(pos)
                pairs.append((window[offset][col], window[offset + 1][col]))
    return pairs


def synthetic_pairs(windows, col):
    return [(a[col], b[col]) for w in windows for a, b in zip(w, w[1:])]


def fitted(groups):
    # Equal total influence per group, not per concatenated window.
    if any(len(pairs) < MIN_PAIRS for pairs in groups):
        return None
    first_x = groups[0][0][0]
    if all(x == first_x for pairs in groups for x, _ in pairs):
        return None
    center_x = fsum(fsum(x for x, _ in pairs) / len(pairs) for pairs in groups) / len(groups)
    center_y = fsum(fsum(y for _, y in pairs) / len(pairs) for pairs in groups) / len(groups)
    scale = max(abs(x - center_x) for pairs in groups for x, _ in pairs)
    if scale == 0:
        return None
    variance = fsum(fsum(((x-center_x)/scale)**2 for x, _ in ps)/len(ps) for ps in groups)
    covariance = fsum(fsum(((x-center_x)/scale)*(y-center_y) for x, y in ps)/len(ps) for ps in groups)
    if not variance:
        return None
    coefficient = covariance / variance
    return lambda x: center_y + coefficient * ((x - center_x)/scale)


def score(model, holdout):
    if model is None:
        return None, None
    errors = [abs(model(x)-y) for x,y in holdout]
    if not all(isfinite(e) and e < 1e140 for e in errors):
        return None, None
    return {'mae': fsum(errors)/len(errors), 'rmse': sqrt(fsum(e*e for e in errors)/len(errors))}, errors


def forecast_probe(train, holdout, generated, columns, stride):
    records = []
    for idx, name in enumerate(columns):
        real = real_pairs(train,stride,idx)
        held = real_pairs(holdout,stride,idx)
        synthetic = synthetic_pairs(generated,idx)
        row = dict(variable=name, real_pairs=len(real), holdout_pairs=len(held),
                   synthetic_pairs=len(synthetic), status='insufficient_holdout',
                   metrics={}, balanced_vs_real=None)
        if len(held) >= MIN_PAIRS:
            models = dict(persistence=lambda x:x, real=fitted([real]),
                          synthetic=fitted([synthetic]), balanced=fitted([real,synthetic]))
            scores = {key:score(models[key],held) for key in METHODS}
            row['status']='measured'
            row['metrics']={key:scores[key][0] for key in METHODS}
            if scores['real'][1] is not None and scores['balanced'][1] is not None:
                out = dict(lower=0,tied=0,higher=0)
                for r,b in zip(scores['real'][1],scores['balanced'][1]):
                    out['tied' if isclose(r,b,rel_tol=1e-9,abs_tol=0) else 'lower' if b<r else 'higher']+=1
                row['balanced_vs_real']=out
        records.append(row)
    return {'protocol': PROBE_VERSION, 'horizon': 1, 'min_pairs': MIN_PAIRS, 'variables': records}

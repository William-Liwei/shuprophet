"""Bounded, descriptive alignment of two complete columns in one Basic dataset."""
from decimal import Decimal, localcontext
from math import fsum, sqrt

METHOD = 'source-shift-pearson-v1'
MIN_PAIRS = 8
MAX_RADIUS = 24
MAX_EXAMPLES = 4


def determine_cadence(meta):
    cadence = meta.get('cadence') or {}
    prefix = getattr(meta, 'lag_gap_prefix', None)
    if len(prefix or ()) != meta['rows'] or cadence.get('typical') is None:
        return None, None, None
    return prefix, cadence['typical'], cadence['unit']


def valid_request(cfg, meta):
    columns, radius, policy = cfg.get('columns'), cfg.get('radius'), cfg.get('policy')
    if (not isinstance(columns, list) or len(columns) != 2 or columns[0] == columns[1]
            or any(c not in meta['columns'] for c in columns)
            or type(radius) is not int or not 1 <= radius <= MAX_RADIUS
            or policy not in ('per-shift', 'same-anchors')):
        raise ValueError(f'请选择两个不同的原数据变量、1–{MAX_RADIUS} 的偏移范围和有效的比较口径。')
    if cfg.get('source_sha256') != meta['source_sha256'] or cfg.get('source_csv_sha256') != meta.get('source_csv_sha256'):
        raise ValueError('无法核对数据来源，刷新数据资产后再试。')
    return columns, radius, policy


def _normalized(values):
    # A bounded input may still have tiny variation around large offsets.
    # Center and scale each shift's selected rows independently before moments.
    origin = values[0]
    scale = max(values) - min(values)
    if scale == 0:
        return None
    centered = [(value - origin) / scale for value in values]
    mean = fsum(centered) / len(centered)
    return [value - mean for value in centered]


def lag_alignment(meta, rows, cfg):
    columns, radius, policy = valid_request(cfg, meta)
    a, b = (meta['columns'].index(c) for c in columns)
    x, y = [r[a] for r in rows], [r[b] for r in rows]
    total = len(rows)
    prefix, period, unit = determine_cadence(meta)
    csv_lines = getattr(meta, 'lag_source_lines', None)

    def pair(i, j):
        item = {'anchor_row': i + 1, 'shifted_row': j + 1}
        if csv_lines:
            item.update(anchor_csv_line=csv_lines[i], shifted_csv_line=csv_lines[j])
        return item

    def crosses(i, j):
        return prefix is not None and prefix[i] != prefix[j]

    same = policy == 'same-anchors'
    shared_anchors, shared_excluded = [], []
    if same:
        for i in range(radius, total - radius):
            if crosses(i - radius, i + radius):
                if len(shared_excluded) < MAX_EXAMPLES:
                    shared_excluded.append(i)
            else:
                shared_anchors.append(i)
    results = []
    for offset in range(-radius, radius + 1):
        lo, hi = (radius, max(radius, total - radius)) if same else (max(0, -offset), min(total, total - offset))
        chosen = shared_anchors if same else []
        rejected = []
        if same:
            # Same excluded anchors at every shift, with current shift rows.
            rejected = [pair(i, i + offset) for i in shared_excluded]
        else:
            for i in range(lo, hi):
                if crosses(i, i + offset):
                    if len(rejected) < MAX_EXAMPLES:
                        rejected.append(pair(i, i + offset))
                else:
                    chosen.append(i)
        n = len(chosen)
        reason, corr = 'insufficient', None
        if n >= MIN_PAIRS:
            ax = _normalized([x[i] for i in chosen])
            by = _normalized([y[i + offset] for i in chosen])
            if ax is not None and by is not None:
                denom = sqrt(fsum(v*v for v in ax)) * sqrt(fsum(v*v for v in by))
                corr = round(max(-1., min(1., fsum(a*b for a,b in zip(ax,by)) / denom)), 12)
                reason = None
            else:
                reason = 'constant'
        with localcontext() as ctx:
            ctx.prec = 48
            elapsed = format((Decimal(period) * offset).normalize(), 'f') if period is not None else None
        possible = max(0, hi - lo)
        results.append(dict(shift=offset,elapsed=elapsed,possible=possible,used=n,excluded=possible-n,
                            r=corr,unavailable=reason,
                            included_examples=[pair(i, i+offset) for i in chosen[:MAX_EXAMPLES]],
                            excluded_examples=rejected))
    return dict(method=METHOD,dataset_id=meta['id'],source_sha256=meta['source_sha256'],
                source_csv_sha256=meta.get('source_csv_sha256'),columns=columns,rows=total,
                radius=radius,policy=policy,clock='verified-cadence' if period is not None else 'row-order',
                typical_interval=period,interval_unit=unit,min_pairs=MIN_PAIRS,max_examples=MAX_EXAMPLES,
                results=results)

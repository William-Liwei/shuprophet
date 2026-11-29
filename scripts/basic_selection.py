"""Coverage metadata for the unchanged Basic v1 chronological-prefix sampler."""

CAP = 180
MAX_STRIDE = 256


def coverage(train_rows, holdout_rows, window, stride):
    """Compute audited 1-based inclusive row bounds; no source values are exposed."""
    if (type(train_rows) is not int or type(holdout_rows) is not int
        or train_rows < 1 or holdout_rows < 1 or train_rows + holdout_rows > 20000
        or train_rows != int((train_rows + holdout_rows) * .8)
        or type(window) is not int or not 8 <= window <= 256
        or type(stride) is not int or not 1 <= stride <= MAX_STRIDE):
        raise ValueError('Invalid Basic v1 selected row geometry')

    def segment(size, offset):
        available = max(0, (size - window) // stride + 1)
        analyzed = min(CAP, available)
        extent = (analyzed - 1) * stride + window if analyzed else 0
        distinct = (analyzed - 1) * min(stride, window) + window if analyzed else 0
        return dict(available_windows=available, analyzed_windows=analyzed, distinct_rows=distinct,
                    first_row=offset + 1 if analyzed else None, last_row=offset + extent if analyzed else None)

    return dict(policy='chronological-prefix-v1', max_windows_per_split=CAP,
                train=segment(train_rows, 0), holdout=segment(holdout_rows, train_rows))

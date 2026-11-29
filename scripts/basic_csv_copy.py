"""Local Basic workspace copy of selected numeric columns, never source CSV bytes."""
import csv
import io
import re
import unicodedata

_VERSION = 1
_DIGEST = re.compile(r'[0-9a-f]{64}')
_DATASET_ID = re.compile(r'csv-[0-9a-f]{12}')


def dataset_request(value):
    """Validate the control payload before indexing retained dataset state."""
    if not isinstance(value, dict) or set(value) != {
        'dataset_id', 'source_csv_sha256', 'indices', 'labels', 'row_index'
    }:
        raise ValueError('请选择要导出的本机数据集与变量。')
    key, digest = value['dataset_id'], value['source_csv_sha256']
    if not isinstance(key, str) or not _DATASET_ID.fullmatch(key) or not isinstance(digest, str) or not _DIGEST.fullmatch(digest):
        raise ValueError('无法核对原始数据，请重新选择数据集。')
    picks = value['indices']
    if not isinstance(picks, list) or not 1 <= len(picks) <= 16 or any(type(i) is not int or not 0 <= i < 16 for i in picks) or len(set(picks)) != len(picks):
        raise ValueError('请至少保留一个有效的数值变量。')
    if value['labels'] not in ('aliases', 'names') or type(value['row_index']) is not bool:
        raise ValueError('无法识别此 CSV 副本的输出选项。')
    return key, digest, sorted(picks), value['labels'], value['row_index']


def spreadsheet_name(source):
    # Obfuscated leading formula signs also count. Keep delimiter handling in csv.writer.
    clean = ''.join(' ' if unicodedata.category(ch) in ('Cc', 'Zl', 'Zp') else ch for ch in source if unicodedata.category(ch) not in ('Cf', 'Cs')).strip()
    if not clean:
        clean = 'signal'
    if unicodedata.normalize('NFKC', clean).lstrip().startswith(('=', '+', '-', '@')):
        clean = "'" + clean
    return clean[:80]


def copy_headers(columns, labels, row_index):
    headers = ['time'] if row_index else []
    used = {'time', 'timestamp', 'datetime', 'date', '时间', '日期'}
    for index, original in enumerate(columns, 1):
        base = f'signal_{index:02d}' if labels == 'aliases' else spreadsheet_name(original)
        name, occurrence = base, 1
        while name.strip().casefold() in used:
            occurrence += 1
            suffix = f'_{occurrence}'
            name = base[:80-len(suffix)] + suffix
        headers.append(name)
        used.add(name.strip().casefold())
    return headers


def build_csv_copy(meta, rows, indices, labels, row_index):
    if not indices or len(meta['columns']) <= indices[-1]:
        raise ValueError('原始变量已变更，请重新选择。')
    columns = copy_headers([meta['columns'][i] for i in indices], labels, row_index)
    stream = io.StringIO(newline='')
    writer = csv.writer(stream, lineterminator='\r\n')
    writer.writerow(columns)
    preview = []
    for n, row in enumerate(rows):
        # Basic already validates finite numbers; repr preserves the parsed float exactly.
        output = ([str(n)] if row_index else []) + [repr(row[i]) for i in indices]
        writer.writerow(output)
        if n < 3:
            preview.append(output)
    body = stream.getvalue()
    size = len(body.encode('utf-8'))
    if size > 8 * 1024 * 1024:
        raise ValueError('副本超过 8 MB，请减少变量数。')
    return {'version': _VERSION, 'dataset_id': meta['id'], 'source_csv_sha256': meta['source_csv_sha256'],
            'indices': indices, 'labels': labels, 'row_index': row_index,
            'columns': columns, 'rows': len(rows), 'bytes': size, 'preview': preview, 'csv': body}

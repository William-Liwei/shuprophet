"""Portable metadata for one explicitly selected native CSV time column."""

def valid_csv_schema(value):
    return (isinstance(value,dict) and set(value)=={'version','time_column','header'}
            and type(value['version']) is int and value['version']==1
            and type(value['time_column']) is int and 1 <= value['time_column'] <= 17
            and isinstance(value['header'],str) and 0<len(value['header'])<=80 and bool(value['header'].strip()))

class CsvSchemaConflict(ValueError):
    pass

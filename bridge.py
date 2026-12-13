"""Glue between the web page and the excel2db library (runs in the browser with Pyodide)."""
import json
import os
import pandas as pd
from excel2db import load_file, build_plan, check_plan, to_sql, to_sqlite, profile

STATE = {"tables": None}


def _cell(value):
    if value is None or (not isinstance(value, str) and pd.isna(value)):
        return ""
    if isinstance(value, pd.Timestamp):
        return str(value.date()) if value == value.normalize() else str(value)
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def analyze(path):
    tables = load_file(path)
    STATE["tables"] = tables
    preview = {}
    for name, df in tables.items():
        head = df.head(8)
        preview[name] = {
            "columns": [str(c) for c in df.columns],
            "rows": [[_cell(v) for v in row] for row in head.itertuples(index=False)],
            "count": int(len(df)),
        }
    return json.dumps({"plan": build_plan(tables), "preview": preview, "profile": profile(tables)},
                      ensure_ascii=False, default=str)


def check(plan_json):
    return json.dumps(check_plan(json.loads(plan_json), STATE["tables"]), ensure_ascii=False)


def sql(plan_json, dialect):
    return to_sql(STATE["tables"], dialect, json.loads(plan_json))


def sqlite(plan_json, path="/tmp/excel2db.db"):
    if os.path.exists(path):
        os.remove(path)
    to_sqlite(STATE["tables"], path, json.loads(plan_json))
    return path

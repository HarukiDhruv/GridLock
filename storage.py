import json
import os
import sqlite3
import time
from contextlib import contextmanager

DSN = os.getenv("DATABASE_URL")


@contextmanager
def connection():
    if DSN:
        import psycopg
        db = psycopg.connect(DSN)
    else:
        db = sqlite3.connect(os.getenv("GRIDLOCK_DB", "gridlock.sqlite"))
    try:
        with db:
            yield db
    finally:
        db.close()


def init():
    with connection() as db:
        for sql in (
            "CREATE TABLE IF NOT EXISTS simulation_runs (id TEXT PRIMARY KEY, snapshot TEXT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS run_catalog (id TEXT PRIMARY KEY REFERENCES simulation_runs(id), updated REAL, summary TEXT)",
            "CREATE TABLE IF NOT EXISTS events (run_id TEXT REFERENCES simulation_runs(id), event_id TEXT, body TEXT NOT NULL, PRIMARY KEY(run_id,event_id))",
            "CREATE TABLE IF NOT EXISTS orders (run_id TEXT REFERENCES simulation_runs(id), id INTEGER, body TEXT NOT NULL, PRIMARY KEY(run_id,id))",
            "CREATE TABLE IF NOT EXISTS metrics_minute (run_id TEXT REFERENCES simulation_runs(id), minute INTEGER, body TEXT NOT NULL, PRIMARY KEY(run_id,minute))"):
            db.execute(sql)


def sql(template):
    return template.replace("?", "%s") if DSN else template


def save(run_id, snapshot, events, metrics):
    changed = {e["payload"]["order_id"] for e in events if "order_id" in e["payload"]}
    with connection() as db:
        cur = db.cursor()
        cur.execute(sql("INSERT INTO simulation_runs VALUES (?,?) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot"), (run_id,json.dumps(snapshot)))
        if snapshot.get("geography"):
            m = snapshot["metrics"]
            names = list(dict.fromkeys(i["name"] for i in snapshot["inputs"]))
            summary = dict(id=run_id, scenario=" / ".join(names) or "Baseline", orders=len(snapshot["orders"]),
                           average=m["average"], ontime=m["ontime"], minute=snapshot["minute"])
            cur.execute(sql("INSERT INTO run_catalog VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,summary=excluded.summary"),
                        (run_id,time.time(),json.dumps(summary)))
        cur.executemany(sql("INSERT INTO events VALUES (?,?,?) ON CONFLICT DO NOTHING"),
                        [(run_id,e["event_id"],json.dumps(dict(e,run_id=run_id))) for e in events])
        cur.executemany(sql("INSERT INTO orders VALUES (?,?,?) ON CONFLICT(run_id,id) DO UPDATE SET body=excluded.body"),
                        [(run_id,o["id"],json.dumps(o)) for o in snapshot["orders"] if o["id"] in changed])
        cur.executemany(sql("INSERT INTO metrics_minute VALUES (?,?,?) ON CONFLICT DO NOTHING"),
                        [(run_id,m["minute"],json.dumps(m)) for m in metrics])


def read(run_id, history=False):
    with connection() as db:
        if history:
            return [json.loads(row[0]) for row in db.execute(sql("SELECT body FROM metrics_minute WHERE run_id=? ORDER BY minute"),(run_id,))]
        row = db.execute(sql("SELECT snapshot FROM simulation_runs WHERE id=?"),(run_id,)).fetchone()
        return json.loads(row[0]) if row else None


def summaries():
    with connection() as db:
        return [json.loads(row[0]) for row in db.execute("SELECT summary FROM run_catalog ORDER BY updated DESC LIMIT 40")]

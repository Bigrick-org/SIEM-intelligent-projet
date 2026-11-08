"""
The verdicts of the analysts, kept in a file of the repository so that they outlive the database.

The database lives in a volume of the machine: on another machine, or after a reset, the alerts come back from the
replay with the same numbers, but the verdicts given on them do not. models/verdicts.json keeps them: one record
per alert that got a verdict, with the key of the alert in the replay (its time, signature and connection), the
verdict, who gave it, the reason and when. The file is written again after each verdict (backend/actions.py) and
read back into a database that lacks them before a retraining (ml/triage/retrain.py), or by hand:
    docker compose exec api python -m backend.verdicts_file import
A replayed alert comes back on every pass: the verdict goes to the first of its copies without one, once.
"""

import argparse
import json
from contextlib import contextmanager
from pathlib import Path

from backend.db import connect

PATH = Path(__file__).resolve().parent.parent / "models" / "verdicts.json"
# What tells an alert of the replay apart, on every pass and every machine
KEY = ("event_time", "signature_id", "src_ip", "src_port", "dest_ip", "destination_port")

# While the file is read back, the verdicts it gives do not write it again
_reading = False


def export(connection):
    """Write every verdict of the database to the file. Return how many."""
    if _reading:
        return 0
    rows = connection.execute(
        f"SELECT {', '.join('a.' + name for name in KEY)}, a.verdict, e.analyst, e.comment, e.at FROM alerts a"
        " JOIN alert_events e ON e.id = (SELECT MAX(id) FROM alert_events WHERE alert_id = a.id AND verdict IS NOT NULL)"
        " WHERE a.verdict IS NOT NULL ORDER BY a.id").fetchall()
    records = [dict(row) for row in rows]
    PATH.parent.mkdir(parents=True, exist_ok=True)
    temporary = PATH.with_suffix(".json.tmp")
    temporary.write_text(json.dumps({"verdicts": records}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    temporary.replace(PATH)
    return len(records)


@contextmanager
def reading():
    global _reading
    _reading = True
    try:
        yield
    finally:
        _reading = False


def read_back(connection):
    """Give the verdicts of the file to the alerts of the database that have none yet, as the analysts gave them:
    an open alert is closed with the verdict, a closed one is confirmed, or reopened then closed when it was an
    attack. Return how many alerts got a verdict."""
    from backend import actions

    if not PATH.exists():
        return 0
    records = json.loads(PATH.read_text(encoding="utf-8")).get("verdicts", [])
    condition = " AND ".join(f"{name} = ?" for name in KEY)
    given = 0
    with reading():
        for record in records:
            if record.get("verdict") not in actions.VERDICTS:
                continue
            copies = connection.execute(
                f"SELECT id, status, triage_action, verdict FROM alerts WHERE {condition} ORDER BY id",
                [record.get(name) for name in KEY]).fetchall()
            if any(copy["verdict"] for copy in copies):
                continue
            for copy in copies:
                try:
                    if give(actions, connection, copy, record["verdict"], record.get("analyst") or "import", record.get("comment")):
                        given += 1
                        break
                except actions.ActionRefused:
                    continue
    return given


def give(actions, connection, alert, verdict, analyst, comment):
    if alert["status"] in actions.OPEN:
        return actions.apply(connection, alert["id"], "close", analyst, verdict, comment)
    if alert["status"] != "closed":
        return 0
    if verdict == "true_positive":
        actions.apply(connection, alert["id"], "reopen", analyst, comment=comment)
        return actions.apply(connection, alert["id"], "close", analyst, verdict, comment)
    if alert["triage_action"] == "close":
        return actions.apply(connection, alert["id"], "review", analyst, verdict, comment)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="The verdicts of the analysts, between the database and models/verdicts.json")
    parser.add_argument("what", choices=["export", "import"], help="export: database to file; import: file to database")
    arguments = parser.parse_args()
    with connect() as database:
        if arguments.what == "export":
            print(f"{export(database)} verdicts written to {PATH}")
        else:
            print(f"{read_back(database)} alerts got a verdict from {PATH}")

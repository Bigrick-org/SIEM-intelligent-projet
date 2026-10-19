"""Long jobs: the retraining of the classifier (ml/triage/retrain.py), the reports for management
(backend/management_report.py) and the evaluation of the language models (ml/evaluation/evaluate_llm.py).

A job runs in the background and says how it goes: its stage, its progress from 0 to 1, and messages that the page
reads from where it stopped (GET /api/jobs/{id}?after=...). Asking for a job of a kind that is already running gives
that job instead of starting a second one. A job that was running when the API stopped is marked as failed when it
starts again: what it did is in its messages.
"""

import json
import os
import subprocess
import sys
import threading
import traceback
from datetime import datetime, timezone
from pathlib import Path

from backend.db import connect

# Also the steps of the setup guide (backend/setup.py): the labelling, the training and a download of a model; and
# the verdicts of a model on the alerts (backend/ai_analyst.py)
KINDS = ("retrain", "report", "evaluate", "label", "train", "pull", "verdicts")
BASE_DIR = Path(__file__).parent.parent
_lock = threading.Lock()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


class Progress:
    """What a job tells about itself while it runs"""

    def __init__(self, job_id):
        self.job_id = job_id

    def stage(self, name, progress, message=None):
        with connect() as connection:
            connection.execute("UPDATE jobs SET stage = ?, progress = ? WHERE id = ?", [name, max(0.0, min(1.0, progress)),
                                                                                       self.job_id])
            if message:
                connection.execute("INSERT INTO job_events (job_id, at, message) VALUES (?, ?, ?)",
                                   [self.job_id, now(), message])

    def log(self, message):
        with connect() as connection:
            connection.execute("INSERT INTO job_events (job_id, at, message) VALUES (?, ?, ?)", [self.job_id, now(), message])


def row_of(connection, job_id):
    row = connection.execute("SELECT * FROM jobs WHERE id = ?", [job_id]).fetchone()
    if row is None:
        return None
    job = dict(row)
    job["params"] = json.loads(job.pop("params_json") or "null")
    job["result"] = json.loads(job.pop("result_json") or "null")
    return job


def get(job_id, after=0):
    """A job, and its messages after the one numbered after"""
    with connect() as connection:
        job = row_of(connection, job_id)
        if job is None:
            return None
        job["events"] = [dict(r) for r in connection.execute(
            "SELECT id, at, message FROM job_events WHERE job_id = ? AND id > ? ORDER BY id", [job_id, after])]
        return job


def recent(kind=None, limit=10):
    with connect() as connection:
        rows = connection.execute(
            "SELECT id FROM jobs WHERE (? IS NULL OR kind = ?) ORDER BY id DESC LIMIT ?", [kind, kind, limit]).fetchall()
        return [row_of(connection, row["id"]) for row in rows]


def start(kind, params, work):
    """Run work(progress, params) in the background, unless a job of this kind is running: return its id either way"""
    with _lock, connect() as connection:
        running = connection.execute(
            "SELECT id FROM jobs WHERE kind = ? AND status IN ('queued', 'running') ORDER BY id DESC LIMIT 1", [kind]).fetchone()
        if running:
            return running["id"]
        job_id = connection.execute(
            "INSERT INTO jobs (kind, status, created_at, params_json) VALUES (?, 'queued', ?, ?)",
            [kind, now(), json.dumps(params)]).lastrowid
        connection.commit()

    def run():
        with connect() as connection:
            connection.execute("UPDATE jobs SET status = 'running', started_at = ? WHERE id = ?", [now(), job_id])
        progress = Progress(job_id)
        try:
            result = work(progress, params)
            with connect() as connection:
                connection.execute("UPDATE jobs SET status = 'done', progress = 1, finished_at = ?, result_json = ?"
                                   " WHERE id = ?", [now(), json.dumps(result), job_id])
        except Exception as error:
            progress.log(f"{type(error).__name__}: {error}")
            print(traceback.format_exc(), flush=True)
            with connect() as connection:
                connection.execute("UPDATE jobs SET status = 'failed', finished_at = ?, error = ? WHERE id = ?",
                                   [now(), str(error)[:500], job_id])

    threading.Thread(target=run, name=f"job-{kind}-{job_id}", daemon=True).start()
    return job_id


def interrupted():
    """Mark as failed the jobs that were running when the API stopped"""
    with connect() as connection:
        connection.execute("UPDATE jobs SET status = 'failed', finished_at = ?, error = 'the API stopped during the job'"
                           " WHERE status IN ('queued', 'running')", [now()])


def run_module(progress, module, arguments):
    """
    Run a script of the project in another process (training would hold up the API) and follow what it prints:
    each line of JSON {"stage", "progress", "message"} moves the job on, {"result": ...} is its result.
    """
    process = subprocess.Popen(
        [sys.executable, "-m", module, *arguments], cwd=BASE_DIR, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, env={**os.environ, "PYTHONUNBUFFERED": "1"})
    result, last_line = None, None
    for line in process.stdout:
        line = line.strip()
        if not line:
            continue
        try:
            event = json.loads(line)
        except ValueError:
            progress.log(line[:300])
            last_line = line[:300]
            continue
        if "result" in event:
            result = event["result"]
        elif "stage" in event:
            progress.stage(event["stage"], event.get("progress", 0), event.get("message"))
        elif "message" in event:
            progress.log(event["message"])
    if process.wait() != 0:
        # What it printed last says why: the message of a SystemExit, the last line of a traceback
        raise RuntimeError(last_line or f"{module} stopped with code {process.returncode}")
    return result

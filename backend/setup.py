"""The setup guide of the Settings page: what the dashboard needs to work, whether each piece is in place, and the
steps the API can do itself. The others are commands for the machine, which the page shows to copy: Docker cannot
be driven from inside a container, and LM Studio runs on the host.

The checks read the files of the project (mounted at /app), the dataset folder (CIC_DIR, mounted at /cic), the
database of the alerts, and the status of the connector and of the models. Nothing here changes anything: the jobs
of backend/routes/work.py do the work (the labelling, the training, the evaluation, and pull_model below).
"""

import json
import sqlite3
import urllib.request
from datetime import datetime, timedelta, timezone

from backend import runtime
from backend.db import connect
from backend.llm import LOCAL_PROVIDERS
from backend.triage import MODEL_PATH
from ml.triage.label_alerts import CIC_DIR, FLOWS_DIR, SURICATA_DIR, TRAINING_DB_PATH

PCAPS_DIR = CIC_DIR / "PCAPs"
EVALUATION_PATH = MODEL_PATH.with_name("alert_triage_evaluation.json")
# The days of CIC-IDS-2017, Monday to Friday
EXPECTED_DAYS = 5
# Alerts count as flowing when the SIEM raised one in the last this many minutes
FLOWING_MINUTES = 3
# The model the guide offers to download on Ollama: the one tested here (Doc/assistant.md)
SUGGESTED_OLLAMA_MODEL = "qwen3.5:4b"
# How often the download reports its progress
PULL_STEP = 0.05


def labelled_alerts():
    """How many alerts the training database holds with a label, or None without the database"""
    if not TRAINING_DB_PATH.exists():
        return None
    try:
        with sqlite3.connect(f"file:{TRAINING_DB_PATH}?mode=ro", uri=True) as connection:
            return connection.execute("SELECT COUNT(*) FROM labelled_alerts WHERE Label IS NOT NULL").fetchone()[0]
    except sqlite3.Error:
        return None


def status():
    """Each piece the dashboard needs, and what is in place"""
    models, connector = runtime.models, runtime.connector
    model_status = models.status() if models else {"available": False, "error": "the API is starting"}
    with connect() as connection:
        stored, last = connection.execute("SELECT COUNT(*), MAX(detected_at) FROM alerts").fetchone()
        latest = {row["suite"]: dict(row) for row in connection.execute(
            "SELECT suite, model, score, cases, at FROM llm_evaluations"
            " WHERE id IN (SELECT MAX(id) FROM llm_evaluations GROUP BY suite)")}
        evaluated = {row[0] for row in connection.execute("SELECT DISTINCT model FROM llm_evaluations")}
    last_detected = datetime.fromisoformat(last) if last else None
    flowing = bool(last_detected and datetime.now(timezone.utc) - last_detected < timedelta(minutes=FLOWING_MINUTES))
    current = sorted({model_status.get("tier2_model"), model_status.get("tier3_model")} - {None})
    servers = {provider: models.servers[provider] for provider in LOCAL_PROVIDERS} if models else {}
    return {
        "dataset": {"flows_csv": len(list(FLOWS_DIR.glob("*.csv"))) if FLOWS_DIR.is_dir() else 0,
                    "pcaps": len(list(PCAPS_DIR.glob("*.pcap"))) if PCAPS_DIR.is_dir() else 0,
                    "folder": str(CIC_DIR)},
        "sensor": {"days": sorted(done.parent.name for done in SURICATA_DIR.glob("*/done")), "expected": EXPECTED_DAYS},
        "siem": {"configured": connector is not None, "status": connector.status if connector else "disabled"},
        "alerts": {"stored": stored, "last_detected": last, "flowing": flowing},
        "labels": {"present": TRAINING_DB_PATH.exists(), "alerts": labelled_alerts()},
        "classifier": {
            "present": MODEL_PATH.exists(),
            "trained_at": datetime.fromtimestamp(MODEL_PATH.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
            if MODEL_PATH.exists() else None,
            "evaluated": EVALUATION_PATH.exists(),
        },
        "language_models": {
            "available": model_status["available"],
            "error": model_status.get("error"),
            # Which local server answers, and what it offers
            "servers": {provider: {"answers": bool(server.offered()[0]), "models": server.offered()[0]}
                        for provider, server in servers.items()},
            "suggested_ollama_model": SUGGESTED_OLLAMA_MODEL,
            "tier2_model": model_status.get("tier2_model"),
            "tier3_model": model_status.get("tier3_model"),
            "anthropic_active": bool(models and models.anthropic and models.anthropic.describe()["active"]),
        },
        "evaluations": {"current_models": current, "missing": [m for m in current if m not in evaluated], "latest": latest},
    }


def pull_model(progress, params):
    """Download a model on Ollama through its API (POST /api/pull streams the progress). The job of the guide: with
    LM Studio, on the host, the download is done in the application."""
    server = runtime.models.servers.get("ollama") if runtime.models else None
    _, error = server.offered(again=True) if server else ([], "the API is starting")
    if error:
        raise RuntimeError(f"Ollama does not answer ({error})")
    name = (params.get("model") or SUGGESTED_OLLAMA_MODEL).strip()
    base = server.base_url[:-3] if server.base_url.endswith("/v1") else server.base_url
    request = urllib.request.Request(base + "/api/pull", data=json.dumps({"name": name, "stream": True}).encode(),
                                     headers={"Content-Type": "application/json"}, method="POST")
    progress.stage("pull", 0.0, f"Downloading {name}")
    reported, status_seen = 0.0, None
    with urllib.request.urlopen(request, timeout=3600) as response:
        for raw in response:
            event = json.loads(raw)
            if event.get("error"):
                raise RuntimeError(event["error"])
            total, completed = event.get("total"), event.get("completed")
            if total and completed is not None:
                fraction = completed / total
                if fraction - reported >= PULL_STEP or fraction >= 1.0 > reported:
                    progress.stage("pull", fraction, f"{event.get('status', 'downloading')}: {completed / 1e9:.1f} of {total / 1e9:.1f} GB")
                    reported = fraction
            elif event.get("status") and event["status"] != status_seen:
                status_seen = event["status"]
                progress.log(status_seen)
    offered, _ = server.offered(again=True)
    return {"model": name, "offered": name in offered}

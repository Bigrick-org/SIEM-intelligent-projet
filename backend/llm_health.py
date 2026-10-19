"""The record of every call to a language model (backend/llm.py), and what the pages show of it: the health of each
tier, and the evaluations of the models (ml/evaluation/).
"""

import json
from datetime import datetime, timedelta, timezone

from backend.db import connect

# The health of a tier is read on its calls of the last this many hours
HEALTH_HOURS = 24


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def record_call(call):
    """Keep one call (given to LocalModels as its recorder)"""
    try:
        with connect() as connection:
            connection.execute(
                "INSERT INTO llm_calls (at, tier, purpose, model, prompt_version, outcome, latency_ms, prompt_tokens,"
                " completion_tokens, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [now(), call["tier"], call["purpose"], call["model"], call["prompt_version"], call["outcome"],
                 call["latency_ms"], call["prompt_tokens"], call["completion_tokens"], call["detail"]])
    except Exception as error:  # the record must never break the call it describes
        print(f"LLM record: {error}", flush=True)


def health(connection, status):
    """Per tier: the calls of the last HEALTH_HOURS hours to the model that serves it now, by outcome, their mean time,
    its last failure, its pause. A model put in place of another starts with a clean record."""
    since = (datetime.now(timezone.utc) - timedelta(hours=HEALTH_HOURS)).isoformat(timespec="milliseconds")
    tiers = {}
    for tier in (2, 3):
        model = (status or {}).get(f"tier{tier}_model")
        # Without a model the calls of the tier are counted whatever model made them
        same = "AND model = ?" if model else ""
        values = [tier, since, model] if model else [tier, since]
        outcomes = dict(connection.execute(
            f"SELECT outcome, COUNT(*) FROM llm_calls WHERE tier = ? AND at >= ? {same} GROUP BY outcome", values).fetchall())
        calls = sum(outcomes.values())
        latency = connection.execute(
            f"SELECT AVG(latency_ms) FROM llm_calls WHERE tier = ? AND at >= ? {same} AND outcome = 'ok'", values).fetchone()[0]
        last_failure = connection.execute(
            f"SELECT at, outcome, detail, purpose FROM llm_calls WHERE tier = ? AND at >= ? {same}"
            " AND outcome NOT IN ('ok', 'stopped') ORDER BY id DESC LIMIT 1", values).fetchone()
        by_purpose = dict(connection.execute(
            f"SELECT purpose, COUNT(*) FROM llm_calls WHERE tier = ? AND at >= ? {same} GROUP BY purpose", values).fetchall())
        tiers[tier] = {
            "model": model,
            "context_tokens": (status or {}).get(f"tier{tier}_context"),
            "paused_until": (status or {}).get(f"tier{tier}_paused_until"),
            "calls": calls,
            "ok": outcomes.get("ok", 0),
            "outcomes": outcomes,
            "by_purpose": by_purpose,
            "mean_latency_ms": round(latency) if latency else None,
            "last_failure": dict(last_failure) if last_failure else None,
        }
    return {"hours": HEALTH_HOURS, "tiers": tiers}


def evaluations(connection, limit=12):
    """The latest runs of the evaluation, newest first"""
    rows = connection.execute(
        "SELECT id, at, tier, suite, model, prompt_version, cases, score, results_json FROM llm_evaluations"
        " ORDER BY id DESC LIMIT ?", [limit]).fetchall()
    return [{**{k: row[k] for k in row.keys() if k != "results_json"}, "results": json.loads(row["results_json"] or "{}")}
            for row in rows]


def save_evaluation(tier, suite, model, version, cases, score, results):
    with connect() as connection:
        connection.execute(
            "INSERT INTO llm_evaluations (at, tier, suite, model, prompt_version, cases, score, results_json)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [now(), tier, suite, model, version, cases, score, json.dumps(results)])

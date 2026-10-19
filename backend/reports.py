"""The figures of the pages of the web interface other than the alerts: the dashboard, the detection page (the
detection rules, the triage and its models), the journal.

Everything is counted from the alerts database (backend/db.py), so the figures follow the alerts as they arrive
and as the analysts deal with them. The evaluation of the classifier comes from the files train_alert_triage.py
writes in models/.
"""

import csv
import json
import threading
import time
from datetime import datetime, timedelta, timezone

import joblib

from backend.alert_features import FEATURES, internal
from backend.incidents import SEVERITY_OF_RANK, summaries_of
from backend.summaries import CURATED, titles
from backend.triage import (BURST_ALERTS, ESCALATION_THRESHOLD, MODEL_PATH, NEW_SIGNATURE_BELOW, NOISE_RULES, NOT_IP,
                            RETRAIN_MINIMUM_VERDICTS, SIGNATURE_COUNTS_PATH)

SCORES_PATH = MODEL_PATH.with_name("alert_triage_scores.csv")
EVALUATION_PATH = MODEL_PATH.with_name("alert_triage_evaluation.json")
INCIDENT_EVALUATION_PATH = MODEL_PATH.with_name("incident_evaluation.json")
# How many entries the lists of the dashboard show
TOP = 6
# The figures of the dashboard and of the triage page are counted again at most this often, however many pages are
# open: each count reads indexes of the whole table, and the database often sits on a slow disk
REPORT_LIFETIME = 30
# The figures of the detection rules read every alert: they are counted again at most this often
SIGNATURES_LIFETIME = 120

# What made the checkpoint escalate an alert, from the start of its reason (backend/triage.py, escalation())
REASON_KINDS = """CASE
    WHEN triage_reason LIKE 'looks like %' AND triage_action = 'escalate' THEN 'model'
    WHEN triage_reason LIKE 'signature new%' THEN 'new_signature'
    WHEN triage_reason LIKE 'burst%' THEN 'burst'
    ELSE 'other' END"""


def counts(rows):
    return [{"name": row[0], "count": row[1]} for row in rows]


def largest(found, limit=None):
    """{name: count} as a list, the largest count first"""
    ranked = sorted(found.items(), key=lambda item: -item[1])
    return [{"name": name, "count": count} for name, count in ranked[:limit]]


def escalated_figures(connection):
    """
    What the escalated alerts were, in one pass over them (all read from idx_alerts_escalated): their severity,
    what the triage recognized in them (an attack, or a reason to look anyway), and the addresses at their ends,
    those of the network apart from the others
    """
    severities, recognized, hosts = {}, {}, {True: {}, False: {}}
    for severity, kind, attack, src_ip, dest_ip, count in connection.execute(
            f"SELECT severity, {REASON_KINDS}, predicted_attack, src_ip, dest_ip, COUNT(*) FROM alerts"
            " WHERE triage_action = 'escalate' GROUP BY 1, 2, 3, 4, 5"):
        severities[severity] = severities.get(severity, 0) + count
        name = attack if kind == "model" else f"~{kind}"
        recognized[name] = recognized.get(name, 0) + count
        for ip in {src_ip, dest_ip} - {None}:
            side = hosts[bool(internal(ip))]
            side[ip] = side.get(ip, 0) + count
    return {
        "escalated_by_severity": largest(severities),
        "recognized": largest(recognized),
        "internal_hosts": largest(hosts[True], TOP),
        "external_hosts": largest(hosts[False], TOP),
    }


cache = {}
# Reentrant: a count kept in the cache may itself use a figure kept in it (the detection rules)
cache_lock = threading.RLock()


def cached(name, lifetime, count, connection):
    """What count(connection) returned less than lifetime seconds ago, or a new count"""
    with cache_lock:
        at, figures = cache.get(name, (0.0, None))
        if figures is None or time.monotonic() - at > lifetime:
            figures = count(connection)
            cache[name] = (time.monotonic(), figures)
        return dict(figures)


def forget():
    """Count everything again at the next request: an analyst changed alerts"""
    with cache_lock:
        cache.clear()


def dashboard(connection):
    return cached("dashboard", REPORT_LIFETIME, count_dashboard, connection)


def triage(connection):
    return cached("triage", REPORT_LIFETIME, count_triage, connection)


def count_dashboard(connection):
    """The dashboard: what came in, what the triage did with it, what reached the analysts and what they did"""
    by_outcome = {f"{tier}_{action}": count for tier, action, count in connection.execute(
        "SELECT triage_tier, triage_action, COUNT(*) FROM alerts GROUP BY triage_tier, triage_action")}
    closed_by_rules = by_outcome.get("rules_close", 0)
    closed_by_model = by_outcome.get("model_close", 0)
    escalated = by_outcome.get("model_escalate", 0)
    by_status = dict(connection.execute("SELECT status, COUNT(*) FROM alerts GROUP BY status").fetchall())
    total = sum(by_status.values())

    # One row per hour of the traffic, in the time of the capture. Of the escalated alerts, those in which the model
    # recognized an attack; the others were escalated for a reason to look anyway (a burst, a new signature).
    timeline = [
        {"hour": hour, "rules": rules, "model": model, "escalated": escalated_in_hour, "attack": attack}
        for hour, rules, model, escalated_in_hour, attack in connection.execute(
            "SELECT substr(event_time, 1, 13), SUM(triage_tier = 'rules'),"
            " SUM(triage_tier = 'model' AND triage_action = 'close'), SUM(triage_action = 'escalate'),"
            " SUM(triage_action = 'escalate' AND triage_reason LIKE 'looks like %')"
            " FROM alerts GROUP BY 1 ORDER BY 1")
    ]

    # Each from its own index (backend/db.py): an OR of the two would read the whole table
    acknowledged, time_to_acknowledge = connection.execute(
        "SELECT COUNT(*), AVG((julianday(acknowledged_at) - julianday(detected_at)) * 86400) FROM alerts"
        " WHERE acknowledged_at IS NOT NULL").fetchone()
    resolved, time_to_resolve, resolved_unacknowledged = connection.execute(
        "SELECT COUNT(*), AVG((julianday(resolved_at) - julianday(detected_at)) * 86400),"
        " SUM(acknowledged_at IS NULL) FROM alerts WHERE resolved_at IS NOT NULL").fetchone()
    oldest_waiting = connection.execute("SELECT MIN(detected_at) FROM alerts WHERE status = 'new'").fetchone()[0]
    last = connection.execute("SELECT MAX(detected_at) FROM alerts").fetchone()[0]
    hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="milliseconds")

    return {
        "total": total,
        "first_event": connection.execute("SELECT MIN(event_time) FROM alerts").fetchone()[0],
        "last_alert": last,
        "last_hour": connection.execute("SELECT COUNT(*) FROM alerts WHERE detected_at >= ?", [hour_ago]).fetchone()[0],
        "outcomes": {"rules": closed_by_rules, "model": closed_by_model, "escalated": escalated},
        "status": {name: by_status.get(name, 0) for name in ("new", "acknowledged", "closed")},
        "open_by_severity": counts(connection.execute(
            "SELECT severity, COUNT(*) FROM alerts WHERE status IN ('new', 'acknowledged') GROUP BY severity")),
        **escalated_figures(connection),
        "timeline": timeline,
        "incidents": incident_figures(connection),
        "review": dict(connection.execute(
            "SELECT CASE review WHEN 1 THEN 'waiting' ELSE 'checked' END, COUNT(*) FROM alerts WHERE review IS NOT NULL"
            " GROUP BY 1").fetchall()),
        "analysts": {
            "handled": acknowledged + (resolved_unacknowledged or 0),
            "resolved": resolved,
            "verdicts": counts(connection.execute(
                "SELECT verdict, COUNT(*) FROM alerts WHERE verdict IS NOT NULL GROUP BY verdict")),
            "time_to_acknowledge": time_to_acknowledge,
            "time_to_resolve": time_to_resolve,
            "oldest_waiting": oldest_waiting,
        },
    }


def incident_figures(connection):
    """How many incidents there are of each kind and how many are open, the open ones by severity (the attacks apart),
    the attacks the model recognized in them, and the open attacks to look at first"""
    listed = "merged_into IS NULL AND alerts > 0"
    by_kind = {kind: {"total": total, "open": open_} for kind, total, open_ in connection.execute(
        f"SELECT kind, COUNT(*), SUM(status != 'closed') FROM incidents WHERE {listed} GROUP BY kind")}
    open_by_severity = dict(connection.execute(
        f"SELECT severity, COUNT(*) FROM incidents WHERE {listed} AND status != 'closed' AND severity IS NOT NULL"
        " GROUP BY severity").fetchall())
    open_attacks_by_severity = dict(connection.execute(
        f"SELECT severity, COUNT(*) FROM incidents WHERE {listed} AND status != 'closed' AND kind = 'attack'"
        " AND severity IS NOT NULL GROUP BY severity").fetchall())
    by_attack = [{"name": name, "incidents": incidents, "open": open_, "alerts": alerts}
                 for name, incidents, open_, alerts in connection.execute(
                     f"SELECT attack, COUNT(*), SUM(status != 'closed'), SUM(alerts) FROM incidents WHERE {listed}"
                     " AND kind = 'attack' AND attack IS NOT NULL GROUP BY attack ORDER BY 4 DESC")]
    rows = connection.execute(
        "SELECT * FROM incidents WHERE merged_into IS NULL AND alerts > 0 AND status != 'closed' AND kind = 'attack'"
        " ORDER BY CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,"
        " alerts DESC LIMIT 5").fetchall()
    return {"by_kind": by_kind, "open_by_severity": open_by_severity, "open_attacks_by_severity": open_attacks_by_severity,
            "by_attack": by_attack, "top": summaries_of(connection, rows)}


def signature_figures(connection):
    """The detection rules: each signature that raised alerts, its alerts, what the triage did with them, what the
    analysts concluded, and how many of its alerts the classifier was trained on"""
    rows = connection.execute(
        "SELECT signature_id, signature, MAX(category) AS category,"
        " MAX(CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END) AS rank,"
        " COUNT(*) AS alerts, SUM(triage_tier = 'rules') AS rules,"
        " SUM(triage_tier = 'model' AND triage_action = 'close') AS model, SUM(triage_action = 'escalate') AS escalated,"
        " SUM(verdict = 'true_positive') AS true_positive, SUM(verdict = 'benign_positive') AS benign_positive,"
        " SUM(verdict = 'false_positive') AS false_positive, MAX(detected_at) AS last_detected"
        " FROM alerts GROUP BY signature_id, signature ORDER BY alerts DESC").fetchall()
    found = titles(connection, {(row["signature_id"], row["signature"]) for row in rows})
    trained = json.loads(SIGNATURE_COUNTS_PATH.read_text()) if SIGNATURE_COUNTS_PATH.exists() else {}
    figures = []
    for row in rows:
        title = found[row["signature_id"]]
        figures.append({
            "signature_id": row["signature_id"], "signature": row["signature"], "title_en": title["en"],
            "title_fr": title["fr"], "category": row["category"], "severity": SEVERITY_OF_RANK[row["rank"]],
            # A sum over alerts that all lack the value is NULL, not 0
            "alerts": row["alerts"], "rules": row["rules"] or 0, "model": row["model"] or 0,
            "escalated": row["escalated"] or 0,
            "verdicts": {verdict: row[verdict] or 0 for verdict in ("true_positive", "benign_positive", "false_positive")},
            "last_detected": row["last_detected"],
            "in_training": int(trained.get(str(row["signature_id"]), 0)),
        })
    return figures


# The identity card of the classifier, read again only when its file changes
classifier_card_cache = {"mtime": None, "card": None}


def classifier_card():
    """What the classifier is: its algorithm, its classes, its inputs, its size, and when it was trained"""
    if not MODEL_PATH.exists():
        return None
    mtime = MODEL_PATH.stat().st_mtime
    if classifier_card_cache["mtime"] != mtime:
        model = joblib.load(MODEL_PATH)
        classifier_card_cache.update(mtime=mtime, card={
            "algorithm": type(model).__name__,
            "library": type(model).__module__.split(".")[0],
            "classes": [str(label) for label in getattr(model, "classes_", [])],
            "features": int(getattr(model, "n_features_in_", len(FEATURES))),
            "iterations": int(getattr(model, "n_iter_", 0)) or None,
            "trained_at": datetime.fromtimestamp(mtime, timezone.utc).isoformat(timespec="seconds"),
        })
    return classifier_card_cache["card"]


def read_scores():
    """Precision and recall of the classifier per label, on its test alerts (train_alert_triage.py)"""
    if not SCORES_PATH.exists():
        return []
    with SCORES_PATH.open(encoding="utf-8") as file:
        number = lambda text: float(text.replace(",", "."))  # noqa: E731 - written with decimal commas
        return [{"label": row["label"], "precision": number(row["precision"]), "recall": number(row["recall"]),
                 "support": int(number(row["support"]))}
                for row in csv.DictReader(file, delimiter=";") if row["label"] not in ("macro avg", "weighted avg")]


def count_triage(connection):
    """The triage page: what each tier did, the settings of the checkpoint, how good the classifier is"""
    rule_names = {reason: family for family, reason in NOISE_RULES.items()}
    rule_names[NOT_IP] = "not_ip"
    rules = [{"name": rule_names.get(reason, reason), "reason": reason, "count": count} for reason, count in connection.execute(
        "SELECT triage_reason, COUNT(*) FROM alerts WHERE triage_action = 'close' AND triage_tier = 'rules'"
        " GROUP BY 1 ORDER BY 2 DESC")]
    escalations = counts(connection.execute(
        f"SELECT {REASON_KINDS}, COUNT(*) FROM alerts WHERE triage_action = 'escalate' GROUP BY 1 ORDER BY 2 DESC"))
    model_closed = connection.execute(
        "SELECT COUNT(*) FROM alerts WHERE triage_tier = 'model' AND triage_action = 'close'").fetchone()[0]
    # The analysts' verdicts on what the triage escalated, and the alerts it closed that they reopened.
    # The + keeps SQLite on the index of the verdicts, small, rather than on the one of the escalated alerts.
    verdicts = counts(connection.execute(
        "SELECT verdict, COUNT(*) FROM alerts WHERE verdict IS NOT NULL AND +triage_action = 'escalate' GROUP BY 1"))
    reopened = connection.execute(
        "SELECT COUNT(DISTINCT e.alert_id) FROM alert_events e JOIN alerts a ON a.id = e.alert_id"
        " WHERE e.action = 'reopen' AND a.triage_action = 'close'").fetchone()[0]
    trained_on = sum(json.loads(SIGNATURE_COUNTS_PATH.read_text()).values()) if SIGNATURE_COUNTS_PATH.exists() else None
    return {
        "rules": rules,
        "escalations": escalations,
        "model_closed": model_closed,
        "settings": {"escalation_threshold": ESCALATION_THRESHOLD, "new_signature_below": NEW_SIGNATURE_BELOW,
                     "burst_alerts": BURST_ALERTS},
        # A count over the whole table: kept longer than the other figures
        "signatures": cached("signatures", SIGNATURES_LIFETIME, lambda c: {"items": signature_figures(c)}, connection)["items"],
        "classifier": {
            "loaded": MODEL_PATH.exists(),
            "card": classifier_card(),
            "trained_on": trained_on,
            "signatures_in_training": len(json.loads(SIGNATURE_COUNTS_PATH.read_text())) if SIGNATURE_COUNTS_PATH.exists() else 0,
            "scores": read_scores(),
            "evaluation": json.loads(EVALUATION_PATH.read_text()) if EVALUATION_PATH.exists() else None,
        },
        "titles": {"by_hand": len(CURATED),
                   "by_model": connection.execute("SELECT COUNT(*) FROM signature_titles").fetchone()[0],
                   "given_up": connection.execute(
                       "SELECT COUNT(*) FROM title_failures WHERE attempts >= 3").fetchone()[0]},
        "incidents": {
            "named_by_model": connection.execute(
                "SELECT COUNT(*) FROM incidents WHERE merged_into IS NULL AND named_by IS NOT NULL").fetchone()[0],
            "total": connection.execute("SELECT COUNT(*) FROM incidents WHERE merged_into IS NULL AND alerts > 0").fetchone()[0],
            "evaluation": json.loads(INCIDENT_EVALUATION_PATH.read_text()) if INCIDENT_EVALUATION_PATH.exists() else None,
        },
        "feedback": {
            "verdicts": verdicts,
            "reopened": reopened,
            "review": dict(connection.execute(
                "SELECT CASE review WHEN 1 THEN 'waiting' ELSE 'checked' END, COUNT(*) FROM alerts WHERE review IS NOT NULL"
                " GROUP BY 1").fetchall()),
            # Verdicts the retraining can use: on alerts the model decided (ml/triage/retrain.py)
            "usable_verdicts": connection.execute(
                "SELECT COUNT(*) FROM alerts WHERE verdict IS NOT NULL AND triage_tier = 'model'").fetchone()[0],
            "minimum_verdicts": RETRAIN_MINIMUM_VERDICTS,
        },
        "retrainings": [{**{k: row[k] for k in row.keys() if k != "metrics_json"},
                         "metrics": json.loads(row["metrics_json"] or "{}")}
                        for row in connection.execute("SELECT * FROM retrainings ORDER BY id DESC LIMIT 5")],
    }


def activity(connection, limit, offset):
    """The journal: the actions of the analysts, newest first. An action applied to several alerts is one entry;
    one taken on a whole incident names it."""
    key = "COALESCE(batch, 'one-' || id)"
    total = connection.execute(f"SELECT COUNT(DISTINCT {key}) FROM alert_events").fetchone()[0]
    rows = connection.execute(
        f"SELECT e.at, e.analyst, e.action, e.verdict, e.comment, e.alert_id, e.incident_id, g.alerts FROM alert_events e"
        f" JOIN (SELECT MIN(id) AS first, COUNT(*) AS alerts FROM alert_events GROUP BY {key}) g"
        " ON g.first = e.id ORDER BY e.id DESC LIMIT ? OFFSET ?", [limit, offset]).fetchall()
    entries = [dict(row) for row in rows]
    ids = sorted({e["incident_id"] for e in entries if e["incident_id"]})
    incidents = {}
    if ids:
        rows = connection.execute(f"SELECT * FROM incidents WHERE id IN ({','.join('?' * len(ids))})", ids).fetchall()
        incidents = {incident["id"]: incident for incident in summaries_of(connection, rows)}
    for entry in entries:
        entry["incident"] = incidents.get(entry.pop("incident_id"))
    return total, entries

"""What the assistant is given about each page of the dashboard (backend/assistant.py).

A scope names the page the analyst is looking at, the item open on it (an alert, an incident, a report) and the
filters of its list. For each one, the code gathers what the page shows, from the same figures and rows the page
reads, and says what to help with there. The alert has its own pack, assistant.evidence(); the others are built
here. The model sees that pack and nothing else: it retrieves nothing itself.
"""

from datetime import datetime

from fastapi import HTTPException

from backend import assistant, management_report, reports, setup
from backend.db import connect
from backend.routes import settings as settings_routes

# How many rows of a list the model is given: the first of the page, in its order
ROWS = 30
# How many entries of the journal
ENTRIES = 40
# The last hours of the timeline of the dashboard
TIMELINE_HOURS = 12
# The signatures of the Detection page the model is given: those with most alerts
SIGNATURES = 25

# The filters of the list of the alerts the page can send, with what each accepts (backend/main.py list_alerts)
ALERT_SORTS = ("recent", "oldest", "severity", "confidence")
ALERT_TRIAGE = ("rules", "model", "escalated")
SEVERITIES = ("critical", "high", "medium", "low")
STATUSES = ("new", "acknowledged", "closed")
INCIDENT_KINDS = ("attack", "burst", "new_signature", "other")
INCIDENT_STATUSES = ("new", "acknowledged", "closed", "open")
INCIDENT_SORTS = ("recent", "severity", "alerts")

FOCUS = {
    "alerts": """An analyst is looking at the list of the alerts, with the filters below in force; the rows shown are
the first of the list, in its order, and the counts cover every alert. Help them read the list: what these alerts
are, which deserve attention first, what the triage made of them, how the filters could narrow the search. For one
alert in depth, they can open it and ask again.""",
    "incidents": """An analyst is looking at the list of the incidents, with the filters below in force; the rows
shown are the first of the list, in its order, and the counts cover every incident. An attack incident groups the
alerts the classifier recognized as one attack, a burst the alerts a source raised at once, a new-signature
incident the alerts of a signature the classifier never saw. Help them see which incidents matter most and what to
open first. For one incident in depth, they can open it and ask again.""",
    "incident": """An analyst asks you about the incident below. Help them understand what its alerts tell together:
which machines and signatures, whether it looks like an attack or ordinary activity and on what grounds, what the
classifier recognized (its own guess, often wrong on a few alerts), what the second opinion of the model said if
one is there, what the analysts did with it, and what to check next. The alerts of the incident can be listed on
the Alerts page, filtered on it.""",
    "dashboard": """An analyst is looking at the dashboard: the figures of the harness below, what came in, what the
triage did with it, what reached the analysts and what they did, and the state of the parts. Help them read the
figures, see what stands out, and know where to look next.""",
    "detection": """An analyst is looking at the Detection page below: the rules and what they closed, what each tier
of the triage did, the classifier with its scores and its evaluation day by day, the language models and their
evaluations, the feedback of the analysts and the retrainings, and what the team could do next. Help them judge
how well the triage works, what each figure means, and what the recommendations rest on.""",
    "reports": """An analyst is looking at the list of the reports written for the management, newest first, with
the gate each one passed (pass: the model's summary passed every check; warn: no model, the code wrote it; fail:
the model's text was refused, the code wrote it). Help them find the report they need and know what a report holds;
an open report can be discussed on its own page.""",
    "report": """An analyst is reading the report below, written for the management from the figures of a period.
Help them explain it, question its figures and its summary, and see what it leaves out.""",
    "journal": """An analyst is looking at the journal: the latest actions of the analysts on the alerts and the
incidents, newest first, with the verdicts and the notes they left. Help them see what was done, by whom, and what
it tells about the alerts and the work of the team.""",
    "settings": """An analyst is looking at the settings: the language models of each tier, the local servers and the
Claude API, the preferences, and the setup guide with the state of each piece the dashboard needs. Help them set
things up and understand what each setting does. Never ask for, guess or repeat an API key.""",
}


def pack_for(scope, lang):
    """The focus, the pack, the cuts and the prompt version for a scope; HTTPException 404 for an item not found"""
    if scope.page == "alert":
        return assistant.ALERT_FOCUS, alert_pack(scope.id, lang), assistant.ALERT_CUTS, assistant.PROMPT_VERSION
    builder = BUILDERS[scope.page]
    with connect() as connection:
        pack = builder(connection, scope, lang)
    return FOCUS[scope.page], pack, assistant.LIST_CUTS, assistant.version_for(FOCUS[scope.page])


def alert_pack(alert_id, lang):
    from backend.main import alert_detail

    detail = alert_detail(alert_id)
    with connect() as connection:
        return assistant.evidence(connection, detail, detail["summary_fr" if lang == "fr" else "summary_en"])


# ---- The lists

def given(filters, name, allowed=None, kind=str):
    """A filter the page sent, when it has a value the list accepts"""
    value = (filters or {}).get(name)
    if value is None or value == "":
        return None
    try:
        value = kind(value)
    except (TypeError, ValueError):
        return None
    return value if allowed is None or value in allowed else None


def moment(value):
    return datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def alert_row(alert, lang):
    """One alert as the list shows it, and what the triage made of it"""
    return {
        "number": alert["id"],
        "packet_seen_by_the_sensor_at": alert["event_time"],
        "signature": alert["signature"],
        "title": alert["summary_fr" if lang == "fr" else "summary_en"],
        "severity": alert["severity"],
        "status": alert["status"],
        "from": f"{alert['src_ip']}:{alert['src_port']}" if alert["src_ip"] else None,
        "to": f"{alert['dest_ip']}:{alert['destination_port']}",
        "protocol": alert["protocol"],
        "triage": {
            "decided_by": alert["triage_tier"],
            "decision": "closed" if alert["triage_action"] == "close" else "escalated to the analysts",
            "reason": alert["triage_reason"],
            "probability_that_the_alert_is_real": alert["confidence"],
            "closest_attack_of_the_training_data": alert["predicted_attack"],
        },
        "verdict_of_the_analyst": alert["verdict"],
        "incident": alert["incident_id"],
    }


def alerts_pack(connection, scope, lang):
    from backend.main import count_stats, list_alerts

    filters = scope.filters or {}
    chosen = {
        "signature": given(filters, "signature"),
        "severity": given(filters, "severity", SEVERITIES),
        "status": given(filters, "status", STATUSES),
        "incident": given(filters, "incident", kind=int),
        "review": given(filters, "review", ("waiting", "checked")),
        "sort": given(filters, "sort", ALERT_SORTS) or "recent",
        "triage": given(filters, "triage", ALERT_TRIAGE),
        "attack": given(filters, "attack"),
        "address": given(filters, "address"),
        "port": given(filters, "port", kind=int),
        "since": given(filters, "since", kind=moment),
        "until": given(filters, "until", kind=moment),
        "min_confidence": given(filters, "min_confidence", kind=float),
    }
    page = list_alerts(limit=ROWS, offset=0, **chosen)
    in_force = {name: (value.isoformat() if isinstance(value, datetime) else value)
                for name, value in chosen.items() if value is not None and name != "sort"}
    if in_force.get("review"):
        in_force["review"] = "closed alerts drawn for a check, " + ("waiting for it" if in_force["review"] == "waiting" else "checked")
    counts = reports.cached("stats", 5, count_stats, connection)
    return {
        "filters_in_force": in_force or "none: every alert",
        "order_of_the_list": chosen["sort"],
        "alerts_matching_the_filters": page["total"],
        "first_alerts_of_the_list": [alert_row(alert, lang) for alert in page["items"]],
        "counts_of_every_alert": {
            "total": counts["total"],
            "by_severity": counts["by_severity"],
            "by_status": counts["by_status"],
            "signatures_with_most_alerts": counts["by_signature"][:10],
        },
    }


def incident_row(incident, lang):
    chain = incident.get("main_chain")
    return {
        "number": incident["id"],
        "kind": incident["kind"],
        "status": incident["status"],
        "highest_severity": incident["severity"],
        "attack_recognized_in_most_alerts": incident["attack"],
        "title": incident["title_fr" if lang == "fr" else "title_en"],
        "alerts": incident["alerts"],
        "still_open": incident["new_alerts"] + incident["acknowledged_alerts"],
        "first_packet": incident["first_event"],
        "last_packet": incident["last_event"],
        "machines": incident["host_count"],
        "signatures": incident["signature_count"],
        "main_chain": {key: chain.get(key) for key in ("src", "dest", "signature", "alerts")} if chain else None,
    }


def incidents_pack(connection, scope, lang):
    from backend.routes.incidents import list_incidents

    filters = scope.filters or {}
    kind = given(filters, "kind", INCIDENT_KINDS)
    status = given(filters, "status", INCIDENT_STATUSES) or "open"
    sort = given(filters, "sort", INCIDENT_SORTS) or "recent"
    page = list_incidents(limit=ROWS, offset=0, kind=kind, status=None if status == "all" else status, sort=sort)
    return {
        "filters_in_force": {"kind": kind or "every kind", "state": status},
        "order_of_the_list": sort,
        "incidents_matching_the_filters": page["total"],
        "first_incidents_of_the_list": [incident_row(incident, lang) for incident in page["items"]],
        "counts_of_every_incident_by_kind_and_state": page["counts"],
    }


def incident_pack(connection, scope, lang):
    from backend.routes.incidents import incident_detail

    detail = incident_detail(connection, scope.id)
    opinion = detail.get("second_opinion")
    return {
        "incident": {
            **incident_row(detail, lang),
            "summary": detail["summary_fr" if lang == "fr" else "summary_en"],
            "chains_with_most_alerts": [
                {key: chain.get(key) for key in ("src", "dest", "signature", "alerts", "first", "last", "port")}
                for chain in detail["chains"]],
            "chains_in_all": detail["chain_count"],
            "machines_of_the_network": detail["internal_hosts"],
            "outside_addresses": detail["external_hosts"],
            "signatures_with_their_alerts": detail["signatures"],
            "what_the_classifier_recognized": detail["recognized"],
            "incidents_merged_into_this_one": detail["merged"],
        },
        "what_the_analysts_did_with_the_incident": [
            {"when": assistant.days_ago(event["at"]), "analyst": event["analyst"] or "an analyst", "action": event["action"],
             "verdict": event.get("verdict"), "note": event.get("comment"), "alerts": event.get("batch_size")}
            for event in detail["history"]] or "nothing yet",
        "second_opinion_of_the_language_model": {
            "verdict": opinion["verdict"],
            "reasons": opinion["reasons_fr" if lang == "fr" else "reasons_en"],
            "given_by": opinion.get("model"),
        } if opinion else "none",
    }


def dashboard_pack(connection, scope, lang):
    from backend.main import dashboard

    figures = dashboard()
    figures["timeline"] = figures.get("timeline", [])[-TIMELINE_HOURS:]
    models = figures["system"].pop("models", {})
    figures["system"]["language_models"] = {key: models.get(key) for key in ("available", "error", "tier2_model", "tier3_model")}
    return {"dashboard": figures}


def detection_pack(connection, scope, lang):
    from backend.main import triage_report

    report = triage_report()
    for key in ("models", "llm"):
        report.pop(key, None)
    # The evaluations without their cases, the signatures with most alerts and what the triage did with them
    report["llm_evaluations"] = [{key: value for key, value in evaluation.items() if key != "results"}
                                 for evaluation in report.get("llm_evaluations", [])]
    signatures = sorted(report.get("signatures", []), key=lambda item: -(item.get("alerts") or 0))[:SIGNATURES]
    report["signatures_with_most_alerts"] = [
        {key: item.get(key) for key in ("signature", "category", "severity", "alerts", "rules", "model", "escalated", "verdicts")}
        for item in signatures]
    report["signatures_in_all"] = len(report.pop("signatures", []))
    return {"detection": report}


def reports_pack(connection, scope, lang):
    return {"reports": management_report.listing(connection, 20) or "none written yet"}


def report_pack(connection, scope, lang):
    report = management_report.get(connection, scope.id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"report": report}


def journal_pack(connection, scope, lang):
    _, entries = reports.activity(connection, ENTRIES, 0)
    ids = sorted({entry["alert_id"] for entry in entries})
    signatures = {row["id"]: row["signature"] for row in connection.execute(
        f"SELECT id, signature FROM alerts WHERE id IN ({','.join('?' * len(ids))})", ids)} if ids else {}
    return {"latest_actions": [
        {"when": entry["at"], "analyst": entry["analyst"] or "an analyst", "action": entry["action"],
         "verdict": entry["verdict"], "note": entry["comment"], "alert": entry["alert_id"],
         "signature": signatures.get(entry["alert_id"]), "alerts_it_was_applied_to": entry["alerts"],
         "incident": {"number": entry["incident"]["id"], "kind": entry["incident"]["kind"],
                      "title": entry["incident"]["title_fr" if lang == "fr" else "title_en"]} if entry.get("incident") else None}
        for entry in entries] or "none yet"}


def settings_pack(connection, scope, lang):
    view = settings_routes.view()
    # The key itself is never in the view: only whether the API accepts one
    return {"settings": view, "setup_guide": setup.status()}


BUILDERS = {
    "alerts": alerts_pack,
    "incidents": incidents_pack,
    "incident": incident_pack,
    "dashboard": dashboard_pack,
    "detection": detection_pack,
    "reports": reports_pack,
    "report": report_pack,
    "journal": journal_pack,
    "settings": settings_pack,
}

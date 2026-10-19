"""HTTP API of the harness. The web interface reads the alerts through it.

The endpoints are described in Doc/api.md. Run it from the project folder:

    uvicorn backend.main:app --reload

With WAZUH_INDEXER_URL set, it also starts the connector that reads the alerts of the SIEM (backend/stream.py).
With LLM_PROVIDER set, it uses the language models of the machine (backend/llm.py): the assistant of the page of
an alert, the titles of new signatures, the names of the incidents and the second opinion on them.
In the background, it also groups the escalated alerts in incidents (backend/incidents.py) and draws the closed
alerts that the analysts check (backend/review.py).
"""

import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import StreamingResponse

from backend import actions, ai_analyst, assistant, assistant_scopes, jobs, llm_health, reports, runtime, second_opinion
from backend.db import connect
from backend.incidents import current, start_incident_builder, start_incident_namer, summaries_of
from backend.llm import TRUNCATED, CallFailed, models_from_settings
from backend.llm_health import record_call
from backend.recommendations import recommendations
from backend.review import start_review_sampler
from backend.routes import incidents as incident_routes
from backend.routes import settings as settings_routes
from backend.routes import work as work_routes
from backend.schemas import (ActionRequest, ActionResult, ActivityPage, AlertDetail, AlertPage, ChatRequest, ChatScope, Severity,
                             Stats, Status)
from backend.stream import start_from_environment
from backend.summaries import start_title_writer, with_titles


@asynccontextmanager
async def lifespan(_app):
    runtime.connector, stop_connector = start_from_environment()
    runtime.models = models_from_settings(recorder=record_call)
    # A job that was running when the API stopped will not finish
    jobs.interrupted()
    stops = [stop_connector, start_incident_builder(), start_review_sampler()]
    if runtime.models:
        stops += [start_title_writer(runtime.models), start_incident_namer(runtime.models),
                  second_opinion.start_opinion_writer(runtime.models)]
    yield
    for stop in stops:
        if stop:
            stop.set()


app = FastAPI(title="SIEM intelligent", lifespan=lifespan)
app.include_router(incident_routes.router)
app.include_router(settings_routes.router)
app.include_router(work_routes.router)


@app.get("/api/health")
def health():
    # siem: the state of the connector, "disabled" when the API was started without a SIEM
    return {"status": "ok", "siem": runtime.connector.status if runtime.connector else "disabled"}


# The orders of the list of the alerts. Each ends on the id, so that alerts raised at the same moment keep one order
# from one page to the next.
ALERT_ORDERS = {
    "recent": "detected_at DESC, id DESC",
    "oldest": "detected_at ASC, id ASC",
    "severity": "CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,"
                " detected_at DESC, id DESC",
    # The alerts the rules closed have no confidence: they come last
    "confidence": "confidence IS NULL, confidence DESC, detected_at DESC, id DESC",
}

# What the triage decided: closed by the rules, closed by the model, escalated to the analysts
TRIAGE_FILTERS = {
    "rules": "triage_tier = 'rules'",
    "model": "triage_tier = 'model' AND triage_action = 'close'",
    "escalated": "triage_action = 'escalate'",
}


def stored_moment(moment):
    """A moment as detected_at is written (UTC, to the millisecond), so that the two compare as text"""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).isoformat(timespec="milliseconds")


@app.get("/api/alerts", response_model=AlertPage)
def list_alerts(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    signature: str | None = None,
    severity: Severity | None = None,
    status: Status | None = None,
    # The alerts of an incident (or of the one it was merged into)
    incident: int | None = None,
    # The closed alerts drawn for a check (backend/review.py): waiting for it, or checked
    review: str | None = Query(None, pattern="^(waiting|checked)$"),
    # The order of the list, and the finer filters of the button "Filtres" of the interface
    sort: str = Query("recent", pattern="^(recent|oldest|severity|confidence)$"),
    triage: str | None = Query(None, pattern="^(rules|model|escalated)$"),
    attack: str | None = Query(None, max_length=80),
    # An address at either end of the alert
    address: str | None = Query(None, pattern=r"^[0-9A-Fa-f:.]{2,45}$"),
    port: int | None = Query(None, ge=0, le=65535),
    since: datetime | None = None,
    until: datetime | None = None,
    min_confidence: float | None = Query(None, ge=0, le=1),
):
    # Build the WHERE clause from the filters that were given
    filters = {"signature": signature, "severity": severity, "status": status, "predicted_attack": attack,
               "destination_port": port}
    conditions = [f"{column} = ?" for column, value in filters.items() if value is not None]
    values = [value for value in filters.values() if value is not None]
    if review:
        conditions.append("review = ?")
        values.append(1 if review == "waiting" else 2)
    if triage:
        conditions.append(TRIAGE_FILTERS[triage])
    if address:
        conditions.append("(src_ip = ? OR dest_ip = ?)")
        values += [address, address]
    if since:
        conditions.append("detected_at >= ?")
        values.append(stored_moment(since))
    if until:
        conditions.append("detected_at <= ?")
        values.append(stored_moment(until))
    if min_confidence is not None:
        conditions.append("confidence >= ?")
        values.append(min_confidence)

    with connect() as connection:
        if incident is not None:
            found = current(connection, incident)
            conditions.append("incident_id = ?")
            values.append(found["id"] if found else incident)
        where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        total = connection.execute(f"SELECT COUNT(*) FROM alerts {where}", values).fetchone()[0]
        rows = connection.execute(
            f"SELECT * FROM alerts {where} ORDER BY {ALERT_ORDERS[sort]} LIMIT ? OFFSET ?",
            values + [limit, offset],
        ).fetchall()
        return {"total": total, "items": with_titles(connection, rows)}


def alert_detail(alert_id):
    with connect() as connection:
        row = connection.execute(
            "SELECT alerts.*, raw_json, features_json FROM alerts LEFT JOIN alert_details ON alert_id = alerts.id"
            " WHERE alerts.id = ?", [alert_id]).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Alert not found")
        detail = with_titles(connection, [row])[0]
        detail["history"] = actions.history(connection, alert_id)
        detail["similar_open"] = actions.count_similar_open(connection, row)
        detail["incident"] = None
        if row["incident_id"]:
            incident = current(connection, row["incident_id"])
            if incident is not None:
                detail["incident"] = summaries_of(connection, [incident])[0]
                # What it is made of, for the assistant (the page only shows the summary)
                detail["incident"]["facts"] = json.loads(incident["facts_json"] or "{}")
    detail["siem"] = json.loads(detail.pop("raw_json") or "null")
    detail["features"] = json.loads(detail.pop("features_json") or "null")
    return detail


@app.get("/api/alerts/{alert_id}", response_model=AlertDetail)
def get_alert(alert_id: int):
    return alert_detail(alert_id)


@app.post("/api/alerts/{alert_id}/actions", response_model=ActionResult)
def act_on_alert(alert_id: int, request: ActionRequest):
    """Take the alert, close it with a verdict, reopen it, comment on it, or confirm the check of a closed one
    (backend/actions.py)"""
    with connect() as connection:
        try:
            applied = actions.apply(connection, alert_id, request.action, request.analyst.strip(), request.verdict,
                                    request.comment, request.similar)
        except LookupError:
            raise HTTPException(status_code=404, detail="Alert not found")
        except actions.ActionRefused as refusal:
            raise HTTPException(status_code=409, detail=str(refusal))
    reports.forget()
    return {"applied": applied, "alert": alert_detail(alert_id)}


@app.get("/api/assistant")
def assistant_status():
    """Whether the assistant can answer, and the models of tiers 2 and 3"""
    return runtime.assistant_status()


@app.post("/api/chat")
def chat(request: ChatRequest):
    """
    The answer of the assistant to the last question about what the analyst is looking at (request.scope), as it is
    written: one JSON object per line, {"type": "text", "text": ...} for each piece, then {"type": "done"}
    ({"type": "done", "truncated": true} when the length limit cut the answer), or {"type": "error", "message": ...}
    """
    if request.scope is None:
        raise HTTPException(status_code=422, detail="The question needs a scope: the page the analyst is looking at")
    return answer_about(request.scope, request)


@app.post("/api/alerts/{alert_id}/chat")
def chat_about_alert(alert_id: int, request: ChatRequest):
    """The same, about one alert"""
    return answer_about(ChatScope(page="alert", id=alert_id), request)


def answer_about(scope, request):
    models = runtime.models
    if models is None:
        raise HTTPException(status_code=503, detail="No language model: LLM_PROVIDER is not set")
    if request.messages[-1].role != "user":
        raise HTTPException(status_code=422, detail="The conversation must end with a question")
    messages = [message.model_dump() for message in request.messages]
    # What the model is given about the page and what to help with there (backend/assistant_scopes.py)
    focus, pack, cuts, version = assistant_scopes.pack_for(scope, request.lang)

    def lines():
        truncated = False
        # While the analyst waits, the work in the background (titles, incidents) does not use the model
        with models.foreground():
            try:
                for text in assistant.answer(models, pack, messages, request.lang, focus, cuts, version):
                    if text is TRUNCATED:
                        truncated = True
                        continue
                    yield json.dumps({"type": "text", "text": text}, ensure_ascii=False) + "\n"
                yield json.dumps({"type": "done", "truncated": truncated}) + "\n"
            except CallFailed as error:
                yield json.dumps({"type": "error", "message": str(error)}) + "\n"
            except Exception as error:  # the model server stopped mid-answer, or answered something unreadable
                yield json.dumps({"type": "error", "message": f"{type(error).__name__}: {error}"}) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


def count_by(connection, column):
    rows = connection.execute(
        f"SELECT {column} AS name, COUNT(*) AS count FROM alerts GROUP BY {column} ORDER BY count DESC"
    ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/dashboard")
def dashboard():
    """The figures of the dashboard (backend/reports.py), and the state of the parts of the harness"""
    status = runtime.assistant_status()
    with connect() as connection:
        figures = reports.dashboard(connection)
        figures["system"] = {
            "siem": runtime.connector.status if runtime.connector else "disabled",
            "classifier": reports.MODEL_PATH.exists(),
            "models": status,
            "llm": llm_health.health(connection, status),
        }
    return figures


@app.get("/api/triage")
def triage_report():
    """The detection page: the detection rules, what each tier of the triage did, its settings, the classifier and its
    evaluation, the health and the evaluations of the language models, and what the team could do next"""
    status = runtime.assistant_status()
    with connect() as connection:
        report = reports.triage(connection)
        report["models"] = status
        report["llm"] = llm_health.health(connection, status)
        report["llm_evaluations"] = llm_health.evaluations(connection)
        report["second_opinion"] = second_opinion.status(connection, status.get("tier3_model"))
        report["ai_analyst"] = ai_analyst.status(connection, status.get("tier3_model"))
        report["recommendations"] = recommendations(
            report, reports.dashboard(connection), runtime.connector.status if runtime.connector else "disabled")
    return report


@app.get("/api/activity", response_model=ActivityPage)
def activity(limit: int = Query(30, ge=1, le=200), offset: int = Query(0, ge=0)):
    """The journal: the actions of the analysts on the alerts and the incidents, newest first"""
    with connect() as connection:
        total, entries = reports.activity(connection, limit, offset)
        ids = sorted({entry["alert_id"] for entry in entries})
        rows = connection.execute(
            f"SELECT id, signature_id, signature, severity FROM alerts WHERE id IN ({','.join('?' * len(ids))})",
            ids).fetchall() if ids else []
        alerts = {alert["id"]: alert for alert in with_titles(connection, rows)}
    for entry in entries:
        alert = alerts[entry["alert_id"]]
        entry.update(signature=alert["signature"], summary_en=alert["summary_en"], summary_fr=alert["summary_fr"],
                     severity=alert["severity"])
    return {"total": total, "items": entries}


def count_stats(connection):
    by_status = count_by(connection, "status")
    return {
        "total": sum(item["count"] for item in by_status),
        "by_signature": count_by(connection, "signature"),
        "by_severity": count_by(connection, "severity"),
        "by_status": by_status,
    }


@app.get("/api/stats", response_model=Stats)
def stats():
    # Every open page asks for these every few seconds: they are counted again at most every 5 seconds
    with connect() as connection:
        return reports.cached("stats", 5, count_stats, connection)

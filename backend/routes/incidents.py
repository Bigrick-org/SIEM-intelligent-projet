"""The incidents (backend/incidents.py): the list the analysts work from, the page of one, and the actions on all its
alerts at once"""

from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from backend import actions, reports, second_opinion
from backend.db import connect
from backend.incidents import current, detail_of, summaries_of
from backend.schemas import IncidentActionRequest, IncidentActionResult, IncidentDetail, IncidentKind, IncidentPage

router = APIRouter(prefix="/api/incidents")

SEVERITY = "CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END"
ORDERS = {
    # Those that received alerts last first
    "recent": "last_detected DESC, id DESC",
    "severity": f"{SEVERITY} DESC, last_detected DESC, id DESC",
    "alerts": "alerts DESC, id DESC",
}
# An incident is listed once it holds alerts, and under the one it was merged into
LISTED = "merged_into IS NULL AND alerts > 0"


@router.get("", response_model=IncidentPage)
def list_incidents(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    kind: IncidentKind | None = None,
    # open: new or acknowledged
    status: Literal["new", "acknowledged", "closed", "open"] | None = None,
    sort: Literal["recent", "severity", "alerts"] = "recent",
):
    conditions, values = [LISTED], []
    if kind:
        conditions.append("kind = ?")
        values.append(kind)
    if status == "open":
        conditions.append("status != 'closed'")
    elif status:
        conditions.append("status = ?")
        values.append(status)
    where = " AND ".join(conditions)
    with connect() as connection:
        total = connection.execute(f"SELECT COUNT(*) FROM incidents WHERE {where}", values).fetchone()[0]
        rows = connection.execute(
            f"SELECT * FROM incidents WHERE {where} ORDER BY {ORDERS[sort]} LIMIT ? OFFSET ?",
            [*values, limit, offset]).fetchall()
        counts = {}
        for kind_, status_, count in connection.execute(
                f"SELECT kind, status, COUNT(*) FROM incidents WHERE {LISTED} GROUP BY kind, status"):
            counts.setdefault(kind_, {})[status_] = count
        return {"total": total, "counts": counts, "items": summaries_of(connection, rows)}


def incident_detail(connection, incident_id):
    row = current(connection, incident_id)
    if row is None or not row["alerts"]:
        raise HTTPException(status_code=404, detail="Incident not found")
    detail = detail_of(connection, row)
    detail["history"] = actions.incident_history(connection, row["id"])
    detail["second_opinion"] = second_opinion.shown(connection, row)
    return detail


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(incident_id: int):
    """The incident, or the one it was merged into (its id then differs from the one asked for)"""
    with connect() as connection:
        return incident_detail(connection, incident_id)


@router.post("/{incident_id}/actions", response_model=IncidentActionResult)
def act_on_incident(incident_id: int, request: IncidentActionRequest):
    """Take, close with a verdict or reopen every alert of the incident in a state to be, or comment on it"""
    with connect() as connection:
        try:
            applied, incident_id = actions.apply_to_incident(
                connection, incident_id, request.action, request.analyst.strip(), request.verdict, request.comment)
        except LookupError:
            raise HTTPException(status_code=404, detail="Incident not found")
        except actions.ActionRefused as refusal:
            raise HTTPException(status_code=409, detail=str(refusal))
    reports.forget()
    with connect() as connection:
        return {"applied": applied, "incident": incident_detail(connection, incident_id)}

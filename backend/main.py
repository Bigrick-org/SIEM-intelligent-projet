"""HTTP API of the SIEM. The web interface reads the alerts through it.

The endpoints are described in Doc/api.md. Run it from the project folder:

    uvicorn backend.main:app --reload
"""

from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel

from backend.db import connect

Severity = Literal["low", "medium", "high", "critical"]
Status = Literal["new", "acknowledged", "closed"]


class Alert(BaseModel):
    id: int
    detected_at: str
    attack_type: str
    severity: Severity
    confidence: float
    destination_port: int
    status: Status


class AlertPage(BaseModel):
    total: int
    items: list[Alert]


class Count(BaseModel):
    name: str
    count: int


class Stats(BaseModel):
    total: int
    by_attack_type: list[Count]
    by_severity: list[Count]
    by_status: list[Count]


app = FastAPI(title="SIEM intelligent")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/alerts", response_model=AlertPage)
def list_alerts(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    attack_type: str | None = None,
    severity: Severity | None = None,
    status: Status | None = None,
):
    # Build the WHERE clause from the filters that were given
    filters = {"attack_type": attack_type, "severity": severity, "status": status}
    conditions = [f"{column} = ?" for column, value in filters.items() if value is not None]
    values = [value for value in filters.values() if value is not None]
    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with connect() as connection:
        total = connection.execute(f"SELECT COUNT(*) FROM alerts {where}", values).fetchone()[0]
        rows = connection.execute(
            f"SELECT * FROM alerts {where} ORDER BY detected_at DESC, id DESC LIMIT ? OFFSET ?",
            values + [limit, offset],
        ).fetchall()
    return {"total": total, "items": [dict(row) for row in rows]}


@app.get("/api/alerts/{alert_id}", response_model=Alert)
def get_alert(alert_id: int):
    with connect() as connection:
        row = connection.execute("SELECT * FROM alerts WHERE id = ?", [alert_id]).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    return dict(row)


def count_by(connection, column):
    rows = connection.execute(
        f"SELECT {column} AS name, COUNT(*) AS count FROM alerts GROUP BY {column} ORDER BY count DESC"
    ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/stats", response_model=Stats)
def stats():
    with connect() as connection:
        return {
            "total": connection.execute("SELECT COUNT(*) FROM alerts").fetchone()[0],
            "by_attack_type": count_by(connection, "attack_type"),
            "by_severity": count_by(connection, "severity"),
            "by_status": count_by(connection, "status"),
        }

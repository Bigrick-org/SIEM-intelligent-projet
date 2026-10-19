"""What the analysts do with the alerts: take one, close it with their verdict, reopen it, comment on it, and check
an alert that the triage closed.

These are the only writes of the harness besides the connector's, and they stay in its own database: the SIEM is
never changed (the connector reads it with a user that cannot write). Every action is kept in alert_events, which
is the history of an alert and the journal of the activity.

An action can be applied to more than one alert at once:
  - to the alerts like the one the analyst is looking at: the open alerts with the same signature from the same
    source. An attack raises thousands of near-identical alerts, which are dealt with at once.
  - to a whole incident (backend/incidents.py): every alert of it in a state the action applies to.
"""

from datetime import datetime, timezone
from uuid import uuid4

from backend import verdicts_file
from backend.incidents import refresh as refresh_incidents

ACTIONS = ("acknowledge", "close", "reopen", "comment", "review")
# true_positive: a real attack. benign_positive: real activity, but expected or authorized (a test, administration).
# false_positive: the rule fired without the activity it describes.
VERDICTS = ("true_positive", "benign_positive", "false_positive")
# The states an alert can be in for each action. review: an analyst confirms that an alert the triage closed was
# indeed no attack (backend/review.py draws such alerts); one that was an attack is reopened instead.
ALLOWED_FROM = {
    "acknowledge": ("new",),
    "close": ("new", "acknowledged"),
    "reopen": ("closed",),
    "comment": ("new", "acknowledged", "closed"),
    "review": ("closed",),
}
REVIEW_VERDICTS = ("benign_positive", "false_positive")
OPEN = ("new", "acknowledged")
# An action applied to thousands of alerts is written this many at a time, each chunk in its own transaction:
# the database stays locked a few seconds each time, so the connector and the pages wait for it instead of failing
CHUNK = 10000


class ActionRefused(Exception):
    """The action does not apply to the alert in its state, or lacks what it needs"""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def similar_to(alert, statuses):
    """The condition that selects the other alerts with the signature and the source of this one, in these states"""
    marks = ",".join("?" * len(statuses))
    return (f"signature = ? AND src_ip IS ? AND status IN ({marks}) AND id != ?",
            [alert["signature"], alert["src_ip"], *statuses, alert["id"]])


def count_similar_open(connection, alert):
    """How many open alerts are like this one"""
    condition, values = similar_to(alert, OPEN)
    return connection.execute(f"SELECT COUNT(*) FROM alerts WHERE {condition}", values).fetchone()[0]


def check(action, verdict, comment):
    """Refuse an action that lacks what it needs"""
    if action not in ACTIONS:
        raise ActionRefused(f"unknown action: {action}")
    if action == "close" and verdict not in VERDICTS:
        raise ActionRefused("closing an alert needs a verdict")
    if action == "review" and verdict not in REVIEW_VERDICTS:
        raise ActionRefused("a check confirms that the alert was no attack: an attack is reopened instead")
    if action == "comment" and not (comment or "").strip():
        raise ActionRefused("a comment needs a text")


def apply(connection, alert_id, action, analyst, verdict=None, comment=None, similar=False):
    """
    Apply the action to the alert, and to the alerts like it if similar is true (not for a comment or a check).
    Return the number of alerts it was applied to. Raise LookupError for an unknown alert, ActionRefused otherwise.
    """
    alert = connection.execute(
        "SELECT id, status, signature, src_ip, triage_action, verdict FROM alerts WHERE id = ?", [alert_id]).fetchone()
    if alert is None:
        raise LookupError(alert_id)
    check(action, verdict, comment)
    if alert["status"] not in ALLOWED_FROM[action]:
        raise ActionRefused(f"cannot {action} an alert that is {alert['status']}")
    if action == "review" and (alert["triage_action"] != "close" or alert["verdict"]):
        raise ActionRefused("only an alert the triage closed, without a verdict yet, is checked")

    others = []
    if similar and action not in ("comment", "review"):
        condition, values = similar_to(alert, ALLOWED_FROM[action])
        others = [row[0] for row in connection.execute(f"SELECT id FROM alerts WHERE {condition} ORDER BY id", values)]
    moment = now()
    batch = uuid4().hex if others else None
    verdict = verdict if action in ("close", "review") else None

    # The alert the analyst acted on first, with the comment, then the alerts like it a chunk at a time
    applied = record(connection, [alert_id], action, analyst, verdict, (comment or "").strip() or None, batch, moment)
    for start in range(0, len(others), CHUNK):
        applied += record(connection, others[start:start + CHUNK], action, analyst, verdict, None, batch, moment)
    return applied


def apply_to_incident(connection, incident_id, action, analyst, verdict=None, comment=None):
    """
    Apply the action to the alerts of an incident that are in a state it applies to; a comment is noted once.
    Return the number of alerts it was applied to and the incident (the one it was merged into, if it was).
    """
    incident = connection.execute("SELECT id, merged_into FROM incidents WHERE id = ?", [incident_id]).fetchone()
    if incident is None:
        raise LookupError(incident_id)
    incident_id = incident["merged_into"] or incident["id"]
    check(action, verdict, comment)
    if action == "review":
        raise ActionRefused("an incident holds escalated alerts: it is closed, not checked")
    moment = now()
    if action == "comment":
        first = connection.execute("SELECT MIN(id) FROM alerts WHERE incident_id = ?", [incident_id]).fetchone()[0]
        if first is None:
            raise ActionRefused("this incident has no alert")
        connection.execute(
            "INSERT INTO alert_events (alert_id, at, analyst, action, comment, incident_id) VALUES (?, ?, ?, ?, ?, ?)",
            [first, moment, analyst, action, comment.strip(), incident_id])
        connection.commit()
        return 1, incident_id
    states = ",".join("?" * len(ALLOWED_FROM[action]))
    ids = [row[0] for row in connection.execute(
        f"SELECT id FROM alerts WHERE incident_id = ? AND status IN ({states}) ORDER BY id",
        [incident_id, *ALLOWED_FROM[action]])]
    if not ids:
        raise ActionRefused(f"no alert of this incident is in a state to {action}")
    batch = uuid4().hex
    verdict = verdict if action == "close" else None
    applied = 0
    for start in range(0, len(ids), CHUNK):
        applied += record(connection, ids[start:start + CHUNK], action, analyst, verdict,
                          (comment or "").strip() or None if start == 0 else None, batch, moment, incident_id)
    return applied, incident_id


def record(connection, ids, action, analyst, verdict, comment, batch, moment, incident=None):
    """Change these alerts and write their history, those still in a state the action applies to. Return how many."""
    marks = ",".join("?" * len(ids))
    states = ",".join("?" * len(ALLOWED_FROM[action]))
    target, target_values = f"id IN ({marks}) AND status IN ({states})", [*ids, *ALLOWED_FROM[action]]
    # The history first, while the alerts are still in the state that selects them. The comment goes with the
    # first alert only.
    connection.execute(
        "INSERT INTO alert_events (alert_id, at, analyst, action, verdict, comment, batch, incident_id)"
        f" SELECT id, ?, ?, ?, ?, CASE WHEN id = ? THEN ? END, ?, ? FROM alerts WHERE {target} ORDER BY id",
        [moment, analyst, action, verdict, ids[0], comment, batch, incident, *target_values])
    touched = {row[0] for row in connection.execute(
        f"SELECT DISTINCT incident_id FROM alerts WHERE {target} AND incident_id IS NOT NULL", target_values)}
    if action == "acknowledge":
        changed = connection.execute(
            "UPDATE alerts SET status = 'acknowledged', assignee = ?, acknowledged_at = COALESCE(acknowledged_at, ?)"
            f" WHERE {target}", [analyst, moment, *target_values])
    elif action == "close":
        changed = connection.execute(
            "UPDATE alerts SET status = 'closed', verdict = ?, resolved_at = ?, assignee = COALESCE(assignee, ?)"
            f" WHERE {target}", [verdict, moment, analyst, *target_values])
    elif action == "reopen":
        # A reopened alert of the sample to check has been checked: the triage closed an attack
        changed = connection.execute(
            "UPDATE alerts SET status = 'new', verdict = NULL, resolved_at = NULL,"
            f" review = CASE WHEN review IS NULL THEN NULL ELSE 2 END WHERE {target}", target_values)
    elif action == "review":
        changed = connection.execute(
            "UPDATE alerts SET verdict = ?, resolved_at = ?, assignee = COALESCE(assignee, ?), review = 2"
            f" WHERE {target}", [verdict, moment, analyst, *target_values])
    else:
        changed = None
    # The incidents of these alerts show their new state
    refresh_incidents(connection, touched)
    connection.commit()
    if verdict or action == "reopen":
        verdicts_file.export(connection)
    return changed.rowcount if changed else len(ids)


def history(connection, alert_id):
    """What the analysts did with the alert, oldest first. batch_size counts the alerts each action was applied to."""
    rows = connection.execute(
        "SELECT e.at, e.analyst, e.action, e.verdict, e.comment, e.incident_id,"
        " CASE WHEN e.batch IS NULL THEN 1 ELSE (SELECT COUNT(*) FROM alert_events b WHERE b.batch = e.batch) END"
        " AS batch_size FROM alert_events e WHERE e.alert_id = ? ORDER BY e.id", [alert_id]).fetchall()
    return [dict(row) for row in rows]


def incident_history(connection, incident_id):
    """What the analysts did with an incident as a whole, oldest first, one entry per action"""
    rows = connection.execute(
        "SELECT MIN(at) AS at, analyst, action, verdict, MAX(comment) AS comment, COUNT(*) AS batch_size"
        " FROM alert_events WHERE incident_id = ? GROUP BY COALESCE(batch, 'one-' || id) ORDER BY MIN(id)",
        [incident_id]).fetchall()
    return [dict(row) for row in rows]

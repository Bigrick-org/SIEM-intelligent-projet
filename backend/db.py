"""SQLite storage for the alerts shown in the web interface.

The alerts come from the SIEM through the connector (backend/stream.py), with the decision of the triage
(backend/triage.py), grouped in incidents (backend/incidents.py). What the analysts do with them is kept here too
(backend/actions.py), never in the SIEM, and so are the records of the language models, the long jobs, the reports
and the retrainings of the classifier.
They live in their own database file, so the web application runs without the CIC-IDS-2017 tables.
"""

import os
import sqlite3
import threading
from pathlib import Path

BASE_DIR = Path(__file__).parent.parent
# ALERTS_DB names another file: a copy to try things on, without touching the alerts of the dashboard
ALERTS_DB_PATH = Path(os.environ.get("ALERTS_DB") or BASE_DIR / "data" / "alerts.sqlite")

SCHEMA = """
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- The identifier of the alert in the SIEM: an alert read twice is stored once
    source_id TEXT NOT NULL UNIQUE,
    -- When the SIEM raised the alert, and when the sensor saw the packet (in the time of the capture)
    detected_at TEXT NOT NULL,
    event_time TEXT NOT NULL,
    signature_id INTEGER,
    signature TEXT NOT NULL,
    category TEXT NOT NULL,
    severity TEXT NOT NULL,
    src_ip TEXT,
    src_port INTEGER,
    dest_ip TEXT,
    destination_port INTEGER NOT NULL,
    protocol TEXT NOT NULL,
    -- What the triage decided: the tier (rules or model), why, and what the model said
    triage_tier TEXT NOT NULL,
    triage_reason TEXT NOT NULL,
    confidence REAL,
    predicted_attack TEXT,
    -- new, acknowledged or closed. It starts from the decision of the triage, then follows the analysts.
    status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_alerts_detected_at ON alerts (detected_at);
-- The counts of the dashboard read these instead of the whole table
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts (severity);
CREATE INDEX IF NOT EXISTS idx_alerts_signature ON alerts (signature);

-- For the page of one alert: the alert as the SIEM stored it, and the numbers the classifier read (JSON).
-- Kept apart: these are large, and the list and the counts never read them.
CREATE TABLE IF NOT EXISTS alert_details (
    alert_id INTEGER PRIMARY KEY REFERENCES alerts (id),
    raw_json TEXT NOT NULL,
    features_json TEXT
);

-- What the analysts did with the alerts, in order: the history of an alert and the journal of the activity.
-- action is acknowledge, close, reopen or comment. An action applied at once to an alert and to the ones like it
-- is one row per alert, with the same batch; the row of the alert the analyst acted on comes first.
CREATE TABLE IF NOT EXISTS alert_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL REFERENCES alerts (id),
    at TEXT NOT NULL,
    analyst TEXT NOT NULL,
    action TEXT NOT NULL,
    verdict TEXT,
    comment TEXT,
    batch TEXT,
    -- Set when the action was taken on a whole incident
    incident_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_alert_events_alert ON alert_events (alert_id);
CREATE INDEX IF NOT EXISTS idx_alert_events_batch ON alert_events (batch);

-- Incidents (backend/incidents.py): the escalated alerts that tell one story, grouped by code
CREATE TABLE IF NOT EXISTS incidents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- attack (alerts the model recognized as one attack), burst (a source raising many alerts at once) or
    -- new_signature (alerts of a signature the model never saw)
    kind TEXT NOT NULL,
    -- The pass of the traffic: a replay that starts the capture again starts a new pass, whose incidents are new
    pass INTEGER NOT NULL DEFAULT 0,
    -- An incident merged into another one points to it, so that its address still leads somewhere
    merged_into INTEGER,
    first_event TEXT,
    last_event TEXT,
    first_detected TEXT,
    last_detected TEXT,
    alerts INTEGER NOT NULL DEFAULT 0,
    new_alerts INTEGER NOT NULL DEFAULT 0,
    acknowledged_alerts INTEGER NOT NULL DEFAULT 0,
    -- new while one of its alerts is new, acknowledged while one is being handled, closed when all are
    status TEXT NOT NULL DEFAULT 'new',
    severity TEXT,
    -- The attack the model recognized in most of its alerts, if any
    attack TEXT,
    -- What it is made of (JSON), for its page and for the model that names it: its hosts, its signatures, what
    -- the triage recognized, and its chains (a source, a destination, a signature, how many alerts and when)
    facts_json TEXT,
    -- The title and summary that tier 2 wrote, the model, and a print of the facts they were written from
    title_en TEXT,
    title_fr TEXT,
    summary_en TEXT,
    summary_fr TEXT,
    named_by TEXT,
    named_from TEXT,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_incidents_list ON incidents (merged_into, kind, status, last_detected);

-- Every call to a language model and its outcome (backend/llm_health.py)
CREATE TABLE IF NOT EXISTS llm_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    tier INTEGER NOT NULL,
    -- title, incident, chat, report, evaluation
    purpose TEXT NOT NULL,
    model TEXT,
    prompt_version TEXT,
    -- ok, truncated, empty, invalid_json, rejected, timeout, unavailable, error, stopped (backend/llm.py)
    outcome TEXT NOT NULL,
    latency_ms INTEGER,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_llm_calls_at ON llm_calls (at);

-- The evaluations of the language models (ml/evaluation/): one row per run of a suite of cases
CREATE TABLE IF NOT EXISTS llm_evaluations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    tier INTEGER NOT NULL,
    suite TEXT NOT NULL,
    model TEXT,
    prompt_version TEXT,
    cases INTEGER NOT NULL,
    score REAL,
    results_json TEXT
);

-- The signatures that tier 2 failed to title: one that keeps failing is given up (backend/summaries.py)
CREATE TABLE IF NOT EXISTS title_failures (
    signature_id INTEGER PRIMARY KEY,
    attempts INTEGER NOT NULL,
    last_at TEXT NOT NULL,
    last_error TEXT
);

-- Long jobs (backend/jobs.py) and what each one reported as it went
CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- retrain or report
    kind TEXT NOT NULL,
    -- queued, running, done or failed
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    started_at TEXT,
    finished_at TEXT,
    stage TEXT,
    progress REAL NOT NULL DEFAULT 0,
    params_json TEXT,
    result_json TEXT,
    error TEXT
);
CREATE TABLE IF NOT EXISTS job_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL REFERENCES jobs (id),
    at TEXT NOT NULL,
    message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_job_events_job ON job_events (job_id, id);

-- The reports for management (backend/management_report.py): their sections, and the checks of what the model wrote
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER,
    created_at TEXT NOT NULL,
    lang TEXT NOT NULL,
    content_json TEXT,
    -- pass, warn or fail
    gate TEXT,
    gate_json TEXT,
    model TEXT
);

-- The retrainings of the classifier with the verdicts of the analysts (ml/triage/retrain.py)
CREATE TABLE IF NOT EXISTS retrainings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER,
    created_at TEXT NOT NULL,
    verdicts INTEGER NOT NULL,
    promoted INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    metrics_json TEXT,
    -- Where the model it replaced was kept
    kept_as TEXT
);

-- Titles written by the tier 2 model for the signatures that have none by hand (backend/summaries.py)
CREATE TABLE IF NOT EXISTS signature_titles (
    signature_id INTEGER PRIMARY KEY,
    signature TEXT NOT NULL,
    en TEXT NOT NULL,
    fr TEXT NOT NULL,
    model TEXT NOT NULL
);

-- Where the connector stopped reading the SIEM
CREATE TABLE IF NOT EXISTS connector_state (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- What the Settings page of the dashboard set (backend/settings.py): the key of the Claude API, the model of each tier
CREATE TABLE IF NOT EXISTS settings (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""

# Columns added to tables after their first version, with their type. A database made before them gets them when it
# is opened.
LATER_COLUMNS = {
    "alerts": {
        # escalate or close: what the triage decided, whatever the analysts did since
        "triage_action": "TEXT",
        # The analyst who took the alert
        "assignee": "TEXT",
        # The conclusion of the analyst who closed it: true_positive, benign_positive or false_positive
        "verdict": "TEXT",
        # When an analyst first took it, and when an analyst closed it (empty when the triage closed it)
        "acknowledged_at": "TEXT",
        "resolved_at": "TEXT",
        # The incident of an escalated alert (backend/incidents.py)
        "incident_id": "INTEGER",
        # 1 for an alert the triage closed that was drawn for an analyst to check (backend/review.py)
        "review": "INTEGER",
    },
    "alert_events": {
        "incident_id": "INTEGER",
    },
    "incidents": {
        # The second opinion of tier 3 (backend/second_opinion.py): the opinion (JSON: verdict, reasons), the model
        # that gave it, and a print of the facts it was given
        "opinion_json": "TEXT",
        "opinion_by": "TEXT",
        "opinion_from": "TEXT",
    },
}

LATER_INDEXES = """
CREATE INDEX IF NOT EXISTS idx_alerts_triage ON alerts (triage_action, triage_tier);
-- The alerts like an alert: the same signature from the same source
CREATE INDEX IF NOT EXISTS idx_alerts_signature_source ON alerts (signature, src_ip, status);
-- The figures of the dashboard (backend/reports.py) are read from these, never from the whole table.
-- The state of an alert changes with the analysts, and every index that holds it is rewritten with it: there are
-- as few as possible (the one on status alone is covered by these two)
DROP INDEX IF EXISTS idx_alerts_status;
CREATE INDEX IF NOT EXISTS idx_alerts_status_severity ON alerts (status, severity);
CREATE INDEX IF NOT EXISTS idx_alerts_status_detected ON alerts (status, detected_at);
CREATE INDEX IF NOT EXISTS idx_alerts_event_time ON alerts (event_time, triage_tier, triage_action);
DROP INDEX IF EXISTS idx_alerts_escalated;
CREATE INDEX IF NOT EXISTS idx_alerts_decisions ON alerts (triage_action, triage_tier, triage_reason, severity,
                                                           predicted_attack, src_ip, dest_ip);
CREATE INDEX IF NOT EXISTS idx_alerts_verdict ON alerts (verdict, triage_action) WHERE verdict IS NOT NULL;
-- How long the analysts took: only the alerts they handled, with the moment each one was raised
DROP INDEX IF EXISTS idx_alerts_acknowledged;
DROP INDEX IF EXISTS idx_alerts_resolved;
CREATE INDEX IF NOT EXISTS idx_alerts_acknowledged_at ON alerts (acknowledged_at, detected_at)
    WHERE acknowledged_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_alerts_resolved_at ON alerts (resolved_at, detected_at, acknowledged_at)
    WHERE resolved_at IS NOT NULL;
-- The alerts of an incident, in order; and the escalated alerts not yet put in one (backend/incidents.py)
CREATE INDEX IF NOT EXISTS idx_alerts_incident ON alerts (incident_id, event_time) WHERE incident_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_alerts_unassigned ON alerts (id) WHERE triage_action = 'escalate' AND incident_id IS NULL;
-- The alerts of one address, at either end (the filter of the list of the alerts)
CREATE INDEX IF NOT EXISTS idx_alerts_src_ip ON alerts (src_ip);
CREATE INDEX IF NOT EXISTS idx_alerts_dest_ip ON alerts (dest_ip);
-- The sample of closed alerts left for the analysts to check (backend/review.py)
CREATE INDEX IF NOT EXISTS idx_alerts_review ON alerts (review, status) WHERE review IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_alert_events_incident ON alert_events (incident_id) WHERE incident_id IS NOT NULL;
"""

# What the triage decided, read back from its reason: the rules only close, and the model closes only what looks
# like a false alarm (backend/triage.py). It fills the column for the alerts stored before it existed.
TRIAGE_ACTION = "CASE WHEN triage_tier = 'rules' OR triage_reason = 'looks like a false alarm' THEN 'close' ELSE 'escalate' END"


# The databases this process has already set up. The connector and the requests open the database at the same
# time when the API starts: the first one sets it up, which can take a while on a large database (it builds the
# indexes), and the others wait for it here rather than on the locks of SQLite, which would give up.
prepared = set()
preparing = threading.Lock()


def connect(db_path=ALERTS_DB_PATH):
    """
    Open the alerts database, after creating its tables and bringing them up to date the first time
    """
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    # The connector writes while the API reads: a reader waits for the writer instead of failing
    connection = sqlite3.connect(db_path, timeout=10)
    connection.row_factory = sqlite3.Row
    # With WAL (prepare()), a commit waits for the disk only at checkpoints: a crash loses no committed write,
    # a power cut at most the last ones
    connection.execute("PRAGMA synchronous=NORMAL")
    with preparing:
        if db_path not in prepared:
            prepare(connection)
            prepared.add(db_path)
    return connection


def prepare(connection):
    """Create the tables, and add what later versions added to a database made before them"""
    # Readers never wait for the writer, nor the writer for them. It needs a disk of the machine that runs SQLite:
    # in Docker, the volume of the database (compose.yaml), never a folder of Windows or macOS mounted in a container.
    connection.execute("PRAGMA journal_mode=WAL")
    # The first table held random example alerts, without a link to the SIEM: it is replaced
    columns = {row["name"] for row in connection.execute("PRAGMA table_info(alerts)")}
    if columns and "source_id" not in columns:
        connection.execute("DROP TABLE alerts")
    connection.executescript(SCHEMA)
    for table, later in LATER_COLUMNS.items():
        present = {row["name"] for row in connection.execute(f"PRAGMA table_info({table})")}
        for name, kind in later.items():
            if name in present:
                continue
            try:
                connection.execute(f"ALTER TABLE {table} ADD COLUMN {name} {kind}")
            except sqlite3.OperationalError as error:
                # Another program (a script run beside the API) opened the database at the same time and added it
                if "duplicate column" not in str(error):
                    raise
    connection.executescript(LATER_INDEXES)
    connection.execute(f"UPDATE alerts SET triage_action = {TRIAGE_ACTION} WHERE triage_action IS NULL")
    connection.commit()

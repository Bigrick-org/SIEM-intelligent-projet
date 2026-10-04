"""SQLite storage for the alerts shown in the web interface.

The alerts live in their own database file, so the web application runs
without the 1 GB CIC-IDS-2017 table.
"""

import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).parent.parent
ALERTS_DB_PATH = BASE_DIR / "data" / "alerts.sqlite"

SCHEMA = """
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    detected_at TEXT NOT NULL,
    attack_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    confidence REAL NOT NULL,
    destination_port INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_alerts_detected_at ON alerts (detected_at);
"""


def connect(db_path=ALERTS_DB_PATH):
    """
    Open the alerts database and create the table if it does not exist
    """
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(db_path)
    connection.row_factory = sqlite3.Row
    connection.executescript(SCHEMA)
    return connection

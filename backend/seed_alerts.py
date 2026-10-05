"""Fill the alerts table with random sample alerts.

The detector does not exist yet. This script lets the web interface be built
and tested in the meantime. Run it from the project folder:

    python -m backend.seed_alerts
"""

import random
from datetime import datetime, timedelta, timezone

from backend.db import connect

NUMBER_OF_ALERTS = 500

# Attack labels of CIC-IDS-2017 (see Doc/CIC-IDS-2017-attaques.md) with a severity chosen for the demo
# and the port the attack usually targets.
ATTACKS = [
    ("DoS Hulk", "high", 80),
    ("PortScan", "low", None),
    ("DDoS", "critical", 80),
    ("DoS GoldenEye", "high", 80),
    ("FTP-Patator", "medium", 21),
    ("SSH-Patator", "medium", 22),
    ("DoS slowloris", "high", 80),
    ("DoS Slowhttptest", "high", 80),
    ("Bot", "high", 8080),
    ("Web Attack - Brute Force", "medium", 80),
    ("Web Attack - XSS", "medium", 80),
    ("Infiltration", "critical", 444),
    ("Web Attack - Sql Injection", "critical", 80),
    ("Heartbleed", "critical", 444),
]

STATUSES = ["new", "new", "new", "acknowledged", "closed"]


def make_alert(now):
    attack_type, severity, port = random.choice(ATTACKS)
    detected_at = now - timedelta(seconds=random.randint(0, 7 * 24 * 3600))
    return (
        detected_at.isoformat(timespec="seconds"),
        attack_type,
        severity,
        round(random.uniform(0.55, 1.0), 2),
        port if port is not None else random.randint(1, 65535),
        random.choice(STATUSES),
    )


def seed(number=NUMBER_OF_ALERTS):
    now = datetime.now(timezone.utc)
    alerts = [make_alert(now) for _ in range(number)]
    with connect() as connection:
        connection.execute("DELETE FROM alerts")
        connection.executemany(
            "INSERT INTO alerts (detected_at, attack_type, severity, confidence, destination_port, status)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            alerts,
        )
    print(f"Saved {number} sample alerts")


if __name__ == "__main__":
    seed()

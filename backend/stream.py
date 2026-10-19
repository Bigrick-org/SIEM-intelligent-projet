"""The connector of the harness: reads the new alerts of the SIEM (Wazuh) and puts them through the triage.

It only reads. It sends search requests to the Wazuh indexer, with a user that has no right to write
(WAZUH_INDEXER_USER, see compose.yaml), and never changes anything in the SIEM.
It keeps its place in the table connector_state, so after a restart it carries on where it stopped.
The API starts it (backend/main.py) when WAZUH_INDEXER_URL is set.
"""

import base64
import json
import os
import ssl
import threading
import urllib.request
from datetime import datetime, timedelta

from backend.alert_features import read_alert
from backend.db import connect
from backend.triage import Triage, severity

# The indices where Wazuh writes its alerts, one per day
ALERT_INDICES = "wazuh-alerts-*"
POLL_SECONDS = 2
PAGE_SIZE = 500
# At most this many pages per poll, so the API stays responsive while it catches up on a backlog
PAGES_PER_POLL = 10
# Alerts reach the index a little out of order: each search goes back this far, and alerts already stored are skipped
OVERLAP = timedelta(seconds=30)
CURSOR = "wazuh_cursor"


class WazuhIndexer:
    """The read-only access to the alerts of Wazuh"""

    def __init__(self, url, user, password, ca_file):
        self.url = url.rstrip("/")
        self.authorization = "Basic " + base64.b64encode(f"{user}:{password}".encode()).decode()
        self.tls = ssl.create_default_context(cafile=ca_file if ca_file and os.path.exists(ca_file) else None)
        # The certificates of the simulated SIEM name its containers, and the API may reach it as localhost.
        # The certificate is still checked against the authority made on this machine.
        self.tls.check_hostname = False

    def search(self, body):
        request = urllib.request.Request(
            f"{self.url}/{ALERT_INDICES}/_search",
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "Authorization": self.authorization},
            method="POST",
        )
        with urllib.request.urlopen(request, context=self.tls, timeout=15) as response:
            return json.load(response)


def iso(moment_text):
    """2026-10-17T21:59:40.715+0000, as Wazuh writes it, in the ISO 8601 form browsers read"""
    return datetime.strptime(moment_text, "%Y-%m-%dT%H:%M:%S.%f%z").isoformat(timespec="milliseconds")


class Connector:
    def __init__(self, indexer, triage=None):
        self.indexer = indexer
        self.triage = triage or Triage()
        self.status = "starting"

    def query(self, since, search_after=None):
        filters = [{"term": {"rule.groups": "suricata"}}, {"term": {"data.event_type": "alert"}}]
        if since:
            filters.append({"range": {"timestamp": {"gte": since}}})
        body = {
            "size": PAGE_SIZE,
            "sort": [{"timestamp": "asc"}, {"id": "asc"}],
            "query": {"bool": {"filter": filters}},
        }
        if search_after:
            body["search_after"] = search_after
        return body

    def fetch(self, connection):
        """The alerts indexed since the last poll that are not stored yet, oldest first"""
        row = connection.execute("SELECT value FROM connector_state WHERE name = ?", [CURSOR]).fetchone()
        since = None
        if row:
            since = (datetime.fromisoformat(row["value"]) - OVERLAP).isoformat(timespec="milliseconds")
        hits, search_after = [], None
        for _ in range(PAGES_PER_POLL):
            page = self.indexer.search(self.query(since, search_after))["hits"]["hits"]
            hits.extend(page)
            if len(page) < PAGE_SIZE:
                break
            search_after = page[-1]["sort"]
        ids = [hit["_source"]["id"] for hit in hits]
        stored = set()
        for start in range(0, len(ids), 500):
            chunk = ids[start:start + 500]
            stored.update(r["source_id"] for r in connection.execute(
                f"SELECT source_id FROM alerts WHERE source_id IN ({','.join('?' * len(chunk))})", chunk))
        return [hit for hit in hits if hit["_source"]["id"] not in stored]

    def poll(self):
        """Read the new alerts, decide on them and store them. Return how many were stored."""
        with connect() as connection:
            hits = self.fetch(connection)
            pairs = [(hit, read_alert(hit["_source"]["data"])) for hit in hits]
            pairs = [(hit, alert) for hit, alert in pairs if alert is not None]
            if not pairs:
                return 0
            decisions = self.triage.decide([alert for _, alert in pairs])
            for (hit, alert), decision in zip(pairs, decisions):
                inserted = connection.execute(
                    "INSERT OR IGNORE INTO alerts (source_id, detected_at, event_time, signature_id, signature, category,"
                    " severity, src_ip, src_port, dest_ip, destination_port, protocol, triage_tier, triage_reason,"
                    " confidence, predicted_attack, triage_action, status)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        hit["_source"]["id"], iso(hit["_source"]["timestamp"]), alert.timestamp.isoformat(),
                        alert.signature_id, alert.signature, alert.category, severity(alert), alert.src_ip,
                        alert.src_port, alert.dest_ip, alert.dest_port, alert.protocol, decision.tier, decision.reason,
                        decision.confidence, decision.predicted_attack, decision.action,
                        "new" if decision.action == "escalate" else "closed",
                    ),
                )
                # The whole alert, for its page, apart from the list
                if inserted.rowcount:
                    connection.execute(
                        "INSERT INTO alert_details (alert_id, raw_json, features_json) VALUES (?, ?, ?)",
                        (inserted.lastrowid, json.dumps(hit["_source"], ensure_ascii=False), json.dumps(decision.features)),
                    )
            latest = iso(pairs[-1][0]["_source"]["timestamp"])
            connection.execute(
                "INSERT INTO connector_state (name, value) VALUES (?, ?)"
                " ON CONFLICT(name) DO UPDATE SET value = excluded.value", [CURSOR, latest])
        return len(pairs)

    def run(self, stop):
        """Poll until stop is set. A failure (SIEM stopped, network) is reported and retried."""
        while not stop.is_set():
            try:
                stored = self.poll()
                self.status = "connected"
                if stored:
                    print(f"Connector: {stored} alerts", flush=True)
            except Exception as error:  # the SIEM being down must not stop the API
                self.status = f"unreachable: {error}"
            stop.wait(POLL_SECONDS)


def start_from_environment():
    """Start the connector in the background if WAZUH_INDEXER_URL is set. Return it (None if not) and its stop event."""
    url = os.environ.get("WAZUH_INDEXER_URL")
    if not url:
        return None, None
    indexer = WazuhIndexer(url, os.environ.get("WAZUH_INDEXER_USER", ""), os.environ.get("WAZUH_INDEXER_PASSWORD", ""),
                           os.environ.get("WAZUH_INDEXER_CA"))
    connector, stop = Connector(indexer), threading.Event()
    threading.Thread(target=connector.run, args=(stop,), name="connector", daemon=True).start()
    return connector, stop

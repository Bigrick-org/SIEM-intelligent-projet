"""The sample of closed alerts that the analysts check.

The analysts only see what the triage escalates, so their verdicts only say how good the escalations are: the
classifier retrained on them alone would never learn from its misses (ml/triage/retrain.py). A small random share
of what the triage closed is therefore set apart for an analyst to check (review = 1): they confirm it was no attack
(the action "review", with a verdict), or reopen it, and the triage is counted as having missed it.

More of what the model closed is drawn than of what the rules closed: the families of the rules were checked on the
labels of CIC-IDS-2017 and closed no attack, while the misses of the model are what this sample is for.
"""

import threading

from backend.db import connect

# Out of every this many closed alerts, about one is drawn, per tier of the triage that closed it
ONE_IN = {"model": 200, "rules": 1000}
STATE = "review_last_alert"
# How often the sampler looks for newly closed alerts
POLL_SECONDS = 30


def sample(connection):
    """Draw the sample among the alerts closed since the last draw. Return how many were drawn."""
    row = connection.execute("SELECT value FROM connector_state WHERE name = ?", [STATE]).fetchone()
    last = int(row["value"]) if row else 0
    newest = connection.execute("SELECT MAX(id) FROM alerts").fetchone()[0] or 0
    if newest <= last:
        return 0
    drawn = 0
    for tier, one_in in ONE_IN.items():
        drawn += connection.execute(
            "UPDATE alerts SET review = 1 WHERE id > ? AND id <= ? AND triage_action = 'close' AND triage_tier = ?"
            " AND review IS NULL AND verdict IS NULL AND status = 'closed' AND abs(random() % ?) = 0",
            [last, newest, tier, one_in]).rowcount
    connection.execute(
        "INSERT INTO connector_state (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value",
        [STATE, str(newest)])
    connection.commit()
    return drawn


def counts(connection):
    """How many alerts of the sample wait for a check, and how many were checked"""
    return dict(connection.execute(
        "SELECT CASE review WHEN 1 THEN 'waiting' ELSE 'checked' END, COUNT(*) FROM alerts WHERE review IS NOT NULL"
        " GROUP BY 1").fetchall())


def draw_now():
    with connect() as connection:
        return sample(connection)


def start_review_sampler():
    """Draw the sample in the background, as the closed alerts arrive. Return the stop event."""
    stop = threading.Event()

    def run():
        while not stop.is_set():
            try:
                draw_now()
            except Exception as error:  # the sample must not stop the API
                print(f"Review sample: {error}", flush=True)
            stop.wait(POLL_SECONDS)

    threading.Thread(target=run, name="review-sample", daemon=True).start()
    return stop

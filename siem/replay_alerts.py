"""Send the alerts written by Suricata to the SIEM as if the sensor were watching the network now.

Runs in the replay service (see compose.yaml). Reads data/suricata/<day>/eve.json, puts the alerts in the order of
their packets, and appends them to /stream/eve.json, the file the Wazuh manager reads (siem/wazuh/wazuh_manager.conf).
The lines are written as Suricata wrote them: the SIEM receives exactly what the sensor produced.

Settings, as environment variables:
  REPLAY_SPEED     how many times faster than the capture (default 60: an hour of traffic per minute)
  REPLAY_MAX_RATE  at most this many alerts per second, so a burst does not swamp the SIEM (default 50)
  REPLAY_FROM      start at this moment of the capture, in UTC (e.g. 2017-07-06T12:00), rather than at the beginning

When the last alert is sent, the replay starts again from the beginning. A replay that was stopped (the containers
restarted) carries on after the last alert it sent, so the SIEM does not receive the same alerts twice.
"""

import json
import os
import socket
import time
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).parent.parent
SURICATA_DIR = BASE_DIR / "data" / "suricata"
STREAM = Path("/stream/eve.json")
# The moment, in the capture, of the last alert sent: where a stopped replay carries on
POSITION = Path("/stream/position")

SPEED = float(os.environ.get("REPLAY_SPEED") or 60)
MAX_RATE = float(os.environ.get("REPLAY_MAX_RATE") or 50)
START = os.environ.get("REPLAY_FROM") or ""

# A quiet spell longer than this (a night, a weekend) is skipped rather than waited for
LONGEST_WAIT = 5.0


def load():
    """Every alert of every processed day, as (moment of the packet, line), in order"""
    alerts = []
    for day in sorted(SURICATA_DIR.glob("*/done")):
        with (day.parent / "eve.json").open(encoding="utf-8") as lines:
            for line in lines:
                moment = datetime.strptime(json.loads(line)["timestamp"], "%Y-%m-%dT%H:%M:%S.%f%z")
                alerts.append((moment, line if line.endswith("\n") else line + "\n"))
    alerts.sort(key=lambda alert: alert[0])
    return alerts


def wait_for_manager():
    """The manager reads only the lines written after it started: wait until it runs"""
    while True:
        try:
            socket.create_connection(("wazuh.manager", 55000), timeout=3).close()
            break
        except OSError:
            print("Waiting for the Wazuh manager...", flush=True)
            time.sleep(5)
    # Its log reader starts a little after its API
    time.sleep(20)


def replay(alerts, stream):
    previous = None
    sent_this_second, second = 0, int(time.time())
    noted = time.time()
    for moment, line in alerts:
        if previous is not None:
            time.sleep(min((moment - previous).total_seconds() / SPEED, LONGEST_WAIT))
        previous = moment
        # At most MAX_RATE alerts in any second of real time
        if int(time.time()) != second:
            sent_this_second, second = 0, int(time.time())
        if sent_this_second >= MAX_RATE:
            time.sleep(max(0.0, second + 1 - time.time()))
            sent_this_second, second = 0, int(time.time())
        stream.write(line)
        stream.flush()
        sent_this_second += 1
        if time.time() - noted > 5:
            POSITION.write_text(moment.isoformat())
            noted = time.time()


def main():
    alerts = load()
    if not alerts:
        raise SystemExit(f"No alerts in {SURICATA_DIR}. Run first: docker compose run --rm suricata")
    if START:
        start = datetime.fromisoformat(START).replace(tzinfo=timezone.utc)
        alerts = [alert for alert in alerts if alert[0] >= start] or alerts
    print(f"{len(alerts)} alerts, from {alerts[0][0]:%Y-%m-%d %H:%M} to {alerts[-1][0]:%Y-%m-%d %H:%M} UTC, "
          f"at {SPEED:g} times the real pace, at most {MAX_RATE:g} per second", flush=True)
    wait_for_manager()
    STREAM.parent.mkdir(parents=True, exist_ok=True)
    # A replay that was stopped carries on after the last alert it sent
    remaining = alerts
    if POSITION.exists():
        stopped_at = datetime.fromisoformat(POSITION.read_text().strip())
        remaining = [alert for alert in alerts if alert[0] > stopped_at] or alerts
        print(f"Carrying on after {stopped_at:%Y-%m-%d %H:%M:%S} UTC", flush=True)
    while True:
        # Emptied at each pass, so the file does not grow without end; the manager notices and reads it again
        with STREAM.open("w", encoding="utf-8") as stream:
            print("Replay started", flush=True)
            replay(remaining, stream)
        POSITION.unlink(missing_ok=True)
        remaining = alerts
        print("Replay finished, starting again", flush=True)


if __name__ == "__main__":
    main()

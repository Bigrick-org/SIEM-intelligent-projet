"""
Label the alerts of Suricata with the CIC-IDS-2017 flow each one belongs to.

An alert whose flow is labelled as an attack is a real alert; one whose flow is BENIGN is a false alarm.
That is what the triage model learns (train_alert_triage.py).

Reads:
  - data/suricata/<day>/eve.json, written by: docker compose run --rm suricata
  - the labelled flows of GeneratedLabelledFlows.zip (TrafficLabelling), in CIC_DIR (default ../CIC-IDS-2017)
Writes data/alerts_training.sqlite:
  - labelled_alerts: one row per alert, what it says, the rule that closes it if any (backend/triage.py),
    and the label of its flow (empty when no flow was found)
  - alert_features: for the alerts with a flow that no rule closes, the numbers the model reads
    (backend/alert_features.py) and Label. These are the alerts the model decides on in the stream.

The steps and their reasons are in Doc/flux-alertes.md.
"""

import json
import os
import sqlite3
from pathlib import Path

import numpy as np
import pandas as pd

from backend.alert_features import AlertContext, alert_features, read_alert
from backend.triage import noise_rule
from ml.flows.build_dataset import BASE_DIR, drop_invalid_rows, find_files, normalize_labels, read_raw_csv

SURICATA_DIR = BASE_DIR / "data" / "suricata"
CIC_DIR = Path(os.environ.get("CIC_DIR", BASE_DIR.parent / "CIC-IDS-2017"))
FLOWS_DIR = CIC_DIR / "GeneratedLabelledFlows" / "TrafficLabelling_"
TRAINING_DB_PATH = BASE_DIR / "data" / "alerts_training.sqlite"
LABEL = "Label"

FLOW_COLUMNS = ["Source IP", "Source Port", "Destination IP", "Destination Port", "Protocol",
                "Timestamp", "Flow Duration", LABEL]

# The flows are timed in the local time of the laboratory (New Brunswick, UTC-3 in July 2017), on a 12-hour clock
# without AM or PM: "3:30" in the afternoon. The captures, and so the alerts, are in UTC.
CIC_UTC_OFFSET = pd.Timedelta(hours=3)
# The recordings run from about 8:40 to 17:10: an hour before 8 is in the afternoon
FIRST_MORNING_HOUR = 8
# Most files give the start of a flow to the minute only: it began within the following minute
START_RESOLUTION = pd.Timedelta(seconds=60)
# Margin around a flow for the small differences between the clock of CICFlowMeter and that of the capture
SLACK = pd.Timedelta(seconds=2)

PROTOCOL_NUMBERS = {"TCP": 6, "UDP": 17, "ICMP": 1}


def load_alerts(suricata_dir=SURICATA_DIR):
    """Read every alert of every processed day into a DataFrame, in the order of their timestamps"""
    days = sorted(day for day in Path(suricata_dir).iterdir() if (day / "done").exists())
    if not days:
        raise FileNotFoundError(f"No processed day in {suricata_dir}. Run: docker compose run --rm suricata")
    rows = []
    for day in days:
        with (day / "eve.json").open(encoding="utf-8") as lines:
            for line in lines:
                alert = read_alert(json.loads(line))
                if alert is not None:
                    rows.append({"day": day.name, "alert": alert})
        print(f"{day.name}: {sum(1 for row in rows if row['day'] == day.name)} alerts")
    alerts = pd.DataFrame(rows)
    alerts["timestamp"] = pd.to_datetime([row.timestamp for row in alerts["alert"]], utc=True)
    alerts = alerts.sort_values("timestamp", kind="stable", ignore_index=True)
    alerts.index.name = "alert_index"
    return alerts


def flow_start(timestamps):
    """The start of each flow, in UTC, from the Timestamp column of the labelled flows"""
    moments = pd.to_datetime(timestamps, format="%d/%m/%Y %H:%M", errors="coerce")
    # Monday's file also gives the seconds
    with_seconds = pd.to_datetime(timestamps, format="%d/%m/%Y %H:%M:%S", errors="coerce")
    moments = moments.fillna(with_seconds)
    afternoon = moments.dt.hour < FIRST_MORNING_HOUR
    moments = moments + pd.to_timedelta(afternoon.astype(int) * 12, unit="h")
    return (moments + CIC_UTC_OFFSET).dt.tz_localize("UTC")


def load_flows(flows_dir=FLOWS_DIR):
    """Read the labelled flows of every day, with their start and end in UTC"""
    files = find_files(flows_dir)
    if not files:
        raise FileNotFoundError(f"No CSV files in {flows_dir}. Extract GeneratedLabelledFlows.zip in {CIC_DIR}")
    flows = pd.concat([drop_invalid_rows(read_raw_csv(file, FLOW_COLUMNS)) for file in files], ignore_index=True)
    flows[LABEL] = normalize_labels(flows[LABEL])
    flows["start"] = flow_start(flows["Timestamp"])
    flows = flows.dropna(subset=["start"])
    # A few flows have a negative duration: they are counted as instantaneous
    duration = pd.to_timedelta(flows["Flow Duration"].clip(lower=0), unit="us")
    flows["end"] = flows["start"] + duration
    print(f"{len(flows)} labelled flows")
    return flows


def connection_key(ip_a, port_a, ip_b, port_b, protocol):
    """
    The same text for both directions of a connection: CICFlowMeter and Suricata do not always agree on which
    side is the source
    """
    side_a = ip_a.astype(str) + ":" + port_a.astype(int).astype(str)
    side_b = ip_b.astype(str) + ":" + port_b.astype(int).astype(str)
    first = np.where(side_a <= side_b, side_a, side_b)
    second = np.where(side_a <= side_b, side_b, side_a)
    return pd.Series(first, index=ip_a.index) + "|" + second + "|" + protocol.astype(int).astype(str)


def match_flows(alerts, flows):
    """
    For each alert, the label of the flow it belongs to: same connection, and a flow that was open at the moment of
    the alert. When several are, the one that started last. NaN when no flow fits.
    """
    with_address = alerts[alerts["src_ip"].notna()]
    keys = pd.DataFrame({
        "key": connection_key(with_address["src_ip"], with_address["src_port"], with_address["dest_ip"],
                              with_address["dest_port"], with_address["protocol"].map(PROTOCOL_NUMBERS).fillna(0)),
        "timestamp": with_address["timestamp"],
    })
    flow_keys = pd.DataFrame({
        "key": connection_key(flows["Source IP"], flows["Source Port"], flows["Destination IP"],
                              flows["Destination Port"], flows["Protocol"]),
        "start": flows["start"], "end": flows["end"], LABEL: flows[LABEL],
    })
    candidates = keys.reset_index().merge(flow_keys, on="key")
    open_then = (candidates["timestamp"] >= candidates["start"] - SLACK) & (
        candidates["timestamp"] <= candidates["end"] + START_RESOLUTION + SLACK)
    candidates = candidates[open_then].sort_values(["alert_index", "start"])
    best = candidates.groupby("alert_index").tail(1).set_index("alert_index")
    return best[LABEL].reindex(alerts.index)


def main():
    alerts = load_alerts()
    for field in ["src_ip", "src_port", "dest_ip", "dest_port", "protocol"]:
        alerts[field] = [getattr(alert, field) for alert in alerts["alert"]]
    flows = load_flows()

    alerts[LABEL] = match_flows(alerts, flows)
    matched = alerts[LABEL].notna()
    print(f"\nAlerts with a flow: {matched.sum()} of {len(alerts)} ({matched.mean():.1%})")
    print("Alerts without an address (not IP traffic):", alerts["src_ip"].isna().sum())

    context = AlertContext()
    features = pd.DataFrame([alert_features(alert, context.observe(alert)) for alert in alerts["alert"]],
                            index=alerts.index)
    features[LABEL] = alerts[LABEL]

    labelled = pd.DataFrame({
        "timestamp": alerts["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%S.%f%z"),
        "day": alerts["day"],
        "signature_id": [alert.signature_id for alert in alerts["alert"]],
        "signature": [alert.signature for alert in alerts["alert"]],
        "category": [alert.category for alert in alerts["alert"]],
        "src_ip": alerts["src_ip"], "src_port": alerts["src_port"],
        "dest_ip": alerts["dest_ip"], "dest_port": alerts["dest_port"],
        "protocol": alerts["protocol"],
        "flow_id": [alert.flow_id for alert in alerts["alert"]],
        "rule": [noise_rule(alert) for alert in alerts["alert"]],
        LABEL: alerts[LABEL],
    })

    real = labelled[LABEL].notna() & (labelled[LABEL] != "BENIGN")
    print(f"Real alerts: {real.sum()}, false alarms: {(labelled[LABEL] == 'BENIGN').sum()}")
    print("\nAlerts per label of their flow:")
    print(labelled[LABEL].fillna("(no flow)").value_counts().to_string())

    # The rules must not close real alerts: what each one closed
    closed = labelled["rule"].notna()
    print(f"\nClosed by the rules: {closed.sum()} of {len(labelled)} ({closed.mean():.1%})")
    print(labelled[closed].assign(real=real[closed]).groupby("rule")["real"].agg(alerts="count", real="sum").to_string())

    for_model = matched & ~closed
    TRAINING_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(TRAINING_DB_PATH) as connection:
        labelled.to_sql("labelled_alerts", connection, if_exists="replace", index=False)
        features[for_model].to_sql("alert_features", connection, if_exists="replace", index=False)
    print(f"\nSaved {len(labelled)} alerts, {for_model.sum()} for the model, to {TRAINING_DB_PATH}")


if __name__ == "__main__":
    main()

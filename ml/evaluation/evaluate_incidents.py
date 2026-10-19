"""
How well the incidents (backend/incidents.py) follow the attacks of CIC-IDS-2017.

Each escalated alert of the alerts database is matched to its labelled alert of the training data (the same packet:
moment, signature, addresses and ports, as written by ml/triage/label_alerts.py), so its label says which attack it
belongs to, or none. Then, per pass of the traffic (a replay that starts the capture again is a new pass):
  - how many incidents there are, of each kind, and how many are mostly real attacks
  - purity: the share of alerts that carry the label most common in their incident
  - for each attack: in how many incidents it is split, and the share of its alerts in the largest one
  - incidents that mix two attacks

Run from the project folder, in the container of the API (the database is in its volume):
    docker compose exec api python -m ml.evaluation.evaluate_incidents
Writes models/incident_evaluation.json, shown on the triage page.
"""

import json
import sqlite3
from collections import Counter, defaultdict

from backend.db import connect
from backend.triage import MODEL_PATH
from ml.triage.label_alerts import TRAINING_DB_PATH

RESULT_PATH = MODEL_PATH.with_name("incident_evaluation.json")
BENIGN = "BENIGN"


def labels():
    """{(moment, signature, source, port, destination, port): label} of the labelled alerts"""
    with sqlite3.connect(TRAINING_DB_PATH) as connection:
        return {(ts.replace("+0000", "+00:00"), sig, src, sport, dst, dport): label or BENIGN
                for ts, sig, src, sport, dst, dport, label in connection.execute(
                    "SELECT timestamp, signature_id, src_ip, src_port, dest_ip, dest_port, Label FROM labelled_alerts")}


def evaluate():
    known = labels()
    with connect() as connection:
        rows = connection.execute(
            "SELECT a.event_time, a.signature_id, a.src_ip, a.src_port, a.dest_ip, a.destination_port, a.incident_id,"
            " i.kind, i.pass FROM alerts a JOIN incidents i ON i.id = a.incident_id"
            " WHERE a.triage_action = 'escalate'").fetchall()
    members = defaultdict(list)
    kinds, passes = {}, set()
    unlabelled = 0
    for row in rows:
        label = known.get((row["event_time"], row["signature_id"], row["src_ip"], row["src_port"], row["dest_ip"],
                           row["destination_port"]))
        if label is None:
            unlabelled += 1
            label = "?"
        members[row["incident_id"]].append((label, row["pass"]))
        kinds[row["incident_id"]] = row["kind"]
        passes.add(row["pass"])
    real = lambda label: label not in (BENIGN, "?")  # noqa: E731
    count = len(passes) or 1
    alerts = sum(len(m) for m in members.values())
    pure = sum(Counter(label for label, _ in m).most_common(1)[0][1] for m in members.values())
    mostly_real = sum(1 for m in members.values() if sum(real(label) for label, _ in m) * 2 > len(m))
    mixed = sum(1 for m in members.values()
                if len([l for l, n in Counter(label for label, _ in m if real(label)).items() if n >= 3]) > 1)
    by_attack = defaultdict(Counter)
    for incident, m in members.items():
        for label, number in m:
            if real(label):
                by_attack[(label, number)][incident] += 1
    attacks = defaultdict(list)
    for (label, _), spread in by_attack.items():
        attacks[label].append((len(spread), spread.most_common(1)[0][1] / sum(spread.values())))
    return {
        "passes": len(passes),
        "alerts": alerts,
        "unlabelled": unlabelled,
        "incidents_per_pass": round(len(members) / count, 1),
        "by_kind_per_pass": {kind: round(n / count, 1) for kind, n in Counter(kinds.values()).items()},
        "mostly_real_per_pass": round(mostly_real / count, 1),
        "purity": round(pure / alerts, 4) if alerts else None,
        "mixing_attacks_per_pass": round(mixed / count, 1),
        "attacks": {label: {"incidents_per_pass": round(sum(v[0] for v in values) / len(values), 1),
                            "share_in_largest": round(sum(v[1] for v in values) / len(values), 4)}
                    for label, values in sorted(attacks.items())},
    }


def main():
    result = evaluate()
    if not result["alerts"]:
        raise SystemExit("No escalated alert is in an incident yet: the API groups them as they arrive.")
    print(f"{result['alerts']} escalated alerts in {result['passes']} passes of the traffic"
          f" ({result['unlabelled']} without a label)")
    print(f"Incidents per pass: {result['incidents_per_pass']} {result['by_kind_per_pass']},"
          f" mostly real attacks: {result['mostly_real_per_pass']}")
    print(f"Purity {result['purity']:.1%}, incidents mixing two attacks per pass: {result['mixing_attacks_per_pass']}")
    print(f"\n{'attack':28s} {'incidents per pass':>18s} {'in the largest':>15s}")
    for label, values in result["attacks"].items():
        print(f"{label:28s} {values['incidents_per_pass']:18.1f} {values['share_in_largest']:15.1%}")
    RESULT_PATH.write_text(json.dumps(result, indent=1))
    print(f"\nSaved to {RESULT_PATH}")


if __name__ == "__main__":
    main()

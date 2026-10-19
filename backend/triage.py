"""The triage of the harness: the tiers an alert goes through, and the checkpoint after them.

1. Rules, free: close the alerts that are noise by construction (NOISE_RULES).
2. Classifier: the model trained by ml/triage/train_alert_triage.py gives the probability that the alert is real.
3. Checkpoint, plain code (escalation()): the alert goes to the analysts if the model finds it real enough,
   if its signature is new to the model, or if it is part of a burst. Otherwise it is closed.

The model only gives a number; this code decides. Nothing here writes to the SIEM.
The tiers and their choices are described in Doc/flux-alertes.md.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import json

import joblib
import pandas as pd

from backend.alert_features import FEATURES, AlertContext, alert_features, signature_family

BASE_DIR = Path(__file__).parent.parent
MODEL_PATH = BASE_DIR / "models" / "alert_triage.joblib"
# How many alerts of each signature the model was trained on (written by ml/triage/train_alert_triage.py)
SIGNATURE_COUNTS_PATH = BASE_DIR / "models" / "alert_triage_signatures.json"

# The label of a false alarm in CIC-IDS-2017
BENIGN = "BENIGN"

# The alerts that the rules close, by family of signature, with the reason shown to the analyst.
# Each family was checked on the labelled alerts (ml/triage/label_alerts.py): none of its alerts belongs to an attack.
NOISE_RULES = {
    "ET INFO": "informational rule: describes normal activity",
    "ET JA3": "TLS fingerprint shared by many ordinary programs",
    "ET DNS": "DNS query to a top-level domain, without a known threat",
    "ET USER_AGENTS": "ordinary software identifying itself",
    "SURICATA Kerberos": "Kerberos protocol anomaly",
    "SURICATA Applayer": "application protocol anomaly",
    "SURICATA QUIC": "QUIC protocol anomaly",
    "SURICATA SMB": "SMB protocol anomaly",
    "SURICATA ICMPv4": "ICMP protocol anomaly",
}
NOT_IP = "not IP traffic: the sensor could not decode the frame"

# The checkpoint. train_alert_triage.py prints what these values give, on the test alerts and on days whose
# attacks the model never saw.
# An alert whose probability of being real is at least this much is escalated: the model closes an alert only when
# it gives it less than one chance in a hundred of being real. Lowering it from 0.5 costs little (train_alert_triage.py,
# days held out: 89.1% of the false alarms closed instead of 89.4%, 99.6% of the real alerts escalated instead of
# 99.4%) and escalates every real alert of the test, where 0.5 missed one in 3,000. The real alerts still missed get
# under 0.01: no threshold reaches them; the checks below and the retraining with the verdicts can.
ESCALATION_THRESHOLD = 0.01
# The model only knows the signatures it was trained on: one it saw fewer times than this is escalated.
# Without it, a new kind of attack looks like a false alarm to the model.
NEW_SIGNATURE_BELOW = 20
# A source that raised at least this many alerts in the last minute is escalated: a burst of ordinary-looking
# alerts (TCP anomalies during a denial of service) is not ordinary.
BURST_ALERTS = 50
# The classifier is retrained with the verdicts of the analysts (ml/triage/retrain.py) once it has at least this
# many, on alerts the model decided
RETRAIN_MINIMUM_VERDICTS = 50

# Severity given by the authors of an ET Open rule, then by the priority of the rule (1 is the highest)
SEVERITY_BY_SIGNATURE_SEVERITY = {"Critical": "critical", "Major": "high", "Minor": "medium", "Informational": "low"}
SEVERITY_BY_RULE_SEVERITY = {1: "high", 2: "medium", 3: "low"}


@dataclass(frozen=True)
class Decision:
    """What the triage decided for one alert, and why"""
    action: Literal["escalate", "close"]
    tier: Literal["rules", "model"]
    reason: str
    # Probability that the alert is real, given by the model; None when a rule decided
    confidence: float | None = None
    # The CIC-IDS-2017 attack the model finds closest; None when a rule decided
    predicted_attack: str | None = None
    # What the classifier read (backend/alert_features.py), and the inputs of the checkpoint
    features: dict | None = None


def noise_rule(alert):
    """The reason a rule closes this alert, or None if it goes on to the model"""
    if alert.src_ip is None:
        return NOT_IP
    return NOISE_RULES.get(signature_family(alert.signature))


def escalation(confidence, predicted_attack, times_seen, src_alerts):
    """
    The checkpoint after the model: the reason to escalate an alert, or None to close it.
    confidence: probability that the alert is real; times_seen: alerts of its signature in the training;
    src_alerts: alerts of its source in the last minute, itself included.
    """
    if confidence >= ESCALATION_THRESHOLD:
        return f"looks like {predicted_attack}"
    if times_seen < NEW_SIGNATURE_BELOW:
        return f"signature new to the model ({times_seen} alerts of it in the training)"
    if src_alerts >= BURST_ALERTS:
        return f"burst: {src_alerts} alerts from this source in the last minute"
    return None


def severity(alert):
    """The severity shown on the dashboard: the one the authors of the rule gave"""
    if alert.signature_severity in SEVERITY_BY_SIGNATURE_SEVERITY:
        return SEVERITY_BY_SIGNATURE_SEVERITY[alert.signature_severity]
    return SEVERITY_BY_RULE_SEVERITY.get(alert.rule_severity, "low")


class Triage:
    """
    Decides alert after alert. It keeps the context of the recent alerts (backend/alert_features.py), so it must
    see every alert, in order.
    """

    def __init__(self, model_path=MODEL_PATH, signature_counts_path=SIGNATURE_COUNTS_PATH):
        self.model_path, self.counts_path = Path(model_path), Path(signature_counts_path)
        self.loaded = None
        self.load()
        self.context = AlertContext()

    def load(self):
        """The model and the counts of its training. The retraining (ml/triage/retrain.py) may replace them: they are
        read again when their files change."""
        stamp = tuple(path.stat().st_mtime if path.exists() else None for path in (self.model_path, self.counts_path))
        if stamp == self.loaded:
            return
        self.model = joblib.load(self.model_path) if self.model_path.exists() else None
        self.signature_counts = ({int(k): v for k, v in json.loads(self.counts_path.read_text()).items()}
                                 if self.counts_path.exists() else {})
        self.loaded = stamp

    def decide(self, alerts):
        """One Decision per alert, in the same order"""
        self.load()
        # Every alert counts in the context, those closed by a rule too, as in the training
        rows = [alert_features(alert, self.context.observe(alert)) for alert in alerts]
        rules = [noise_rule(alert) for alert in alerts]
        decisions = [Decision("close", "rules", rule, features=rows[i]) if rule else None for i, rule in enumerate(rules)]

        to_score = [i for i, rule in enumerate(rules) if rule is None]
        if not to_score:
            return decisions
        if self.model is None:
            for i in to_score:
                decisions[i] = Decision("escalate", "model", "no model trained yet: the analysts see every alert",
                                        features=rows[i])
            return decisions

        probabilities = self.model.predict_proba(pd.DataFrame([rows[i] for i in to_score], columns=FEATURES))
        classes = list(self.model.classes_)
        attacks = [c for c in classes if c != BENIGN]
        for i, row in zip(to_score, probabilities):
            by_class = dict(zip(classes, row))
            confidence = 1.0 - by_class.get(BENIGN, 0.0)
            predicted = max(attacks, key=by_class.get) if attacks else None
            times_seen = self.signature_counts.get(alerts[i].signature_id, 0)
            reason = escalation(confidence, predicted, times_seen, rows[i]["src_alerts"])
            features = {**rows[i], "signature_times_in_training": times_seen}
            if reason:
                decisions[i] = Decision("escalate", "model", reason, confidence, predicted, features)
            else:
                decisions[i] = Decision("close", "model", "looks like a false alarm", confidence, predicted, features)
        return decisions

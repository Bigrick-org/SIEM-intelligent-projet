"""
Retrain the classifier of the triage with the verdicts of the analysts, and keep the new model only if it does no
worse than the current one: the gate.

Run by the API as a long job (backend/jobs.py, the "Réentraîner" button of the triage page), or by hand:
    docker compose exec api python -m ml.triage.retrain
It prints its progress as lines of JSON, which the job shows.

The training data are the labelled alerts of CIC-IDS-2017 (ml/triage/label_alerts.py), and the alerts that the
analysts gave a verdict on, with the numbers the classifier read for each one when it decided (alert_details):
  - false_positive and benign_positive are BENIGN;
  - true_positive is the attack the model found closest, or ANALYST_ATTACK when it found none.
Only the alerts the model decided count: those the rules closed are not part of its training (label_alerts.py).
An action applied at once to thousands of near-identical alerts would outweigh everything else: each signature
brings at most MOST_PER_SIGNATURE alerts of each label.

The candidate is trained as ml/triage/train_alert_triage.py trains the current model, with the verdicts added. It
replaces the current model only if both hold:
  - on each day of CIC-IDS-2017, with a model trained on the other days (and on the verdicts about other days), it
    escalates as many of the real alerts as the reference, within RECALL_TOLERANCE, and closes as many of the false
    alarms, within CLOSED_TOLERANCE. The reference is the same test without the verdicts, as saved by
    train_alert_triage.py (models/alert_triage_evaluation.json).
  - on a fifth of the verdicts held out, the checkpoint agrees with the analysts at least as often as with the
    current model.
The model it replaces is kept in models/history/, and the triage of the API takes the new one at its next alerts.
"""

import argparse
import json
import shutil
import sqlite3
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.utils.class_weight import compute_sample_weight

from backend import verdicts_file
from backend.alert_features import FEATURES
from backend.db import connect
from backend.triage import BENIGN, MODEL_PATH, RETRAIN_MINIMUM_VERDICTS, SIGNATURE_COUNTS_PATH
from ml.flows.train_threat_detection import LABEL, RANDOM_STATE, fit_model, load_logs
from ml.triage.label_alerts import TRAINING_DB_PATH
from ml.triage.train_alert_triage import EVALUATION_PATH, FEATURES_TABLE, MODEL_NAME, checkpoint, new_model

MINIMUM_VERDICTS = RETRAIN_MINIMUM_VERDICTS
MOST_PER_SIGNATURE = 200
HELD_OUT = 0.2
RECALL_TOLERANCE = 0.005
CLOSED_TOLERANCE = 0.01
ANALYST_ATTACK = "Attack confirmed by an analyst"
HISTORY_DIR = MODEL_PATH.parent / "history"
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def say(**event):
    """One line for the job: {"stage", "progress", "message"}, or {"result"}"""
    print(json.dumps(event, ensure_ascii=False), flush=True)


def weekday_of(day):
    """Monday-WorkingHours -> Monday"""
    return day.split("-")[0].capitalize()


def verdict_rows():
    """The alerts the analysts gave a verdict on, as training rows (FEATURES, LABEL), with the day of their traffic"""
    with connect() as connection:
        rows = connection.execute(
            "SELECT a.event_time, a.verdict, a.predicted_attack, a.signature_id, d.features_json FROM alerts a"
            " JOIN alert_details d ON d.alert_id = a.id WHERE a.verdict IS NOT NULL AND a.triage_tier = 'model'"
            " AND d.features_json IS NOT NULL").fetchall()
    records = []
    for row in rows:
        features = json.loads(row["features_json"])
        if not all(name in features for name in FEATURES):
            continue
        label = BENIGN if row["verdict"] in ("false_positive", "benign_positive") else (row["predicted_attack"] or ANALYST_ATTACK)
        records.append({**{name: features[name] for name in FEATURES}, LABEL: label,
                        "weekday": WEEKDAYS[datetime.fromisoformat(row["event_time"]).weekday()]})
    frame = pd.DataFrame(records, columns=[*FEATURES, LABEL, "weekday"])
    if frame.empty:
        return frame
    # At most MOST_PER_SIGNATURE alerts of each signature and label, drawn at random: shuffled, then the first of
    # each group (an apply on the groups would drop the grouping columns since pandas 3)
    shuffled = frame.sample(frac=1, random_state=RANDOM_STATE)
    return shuffled.groupby(["signature_id", LABEL], sort=False).head(MOST_PER_SIGNATURE).reset_index(drop=True)


def train(x, y):
    model = new_model()
    fit_model(MODEL_NAME, model, x, y, compute_sample_weight("balanced", y))
    return model, x["signature_id"].value_counts().to_dict()


def rates(model, counts, x, y):
    """The share of real alerts escalated and of false alarms closed by the checkpoint"""
    escalated, _ = checkpoint(model, counts, x)
    real = (y != BENIGN).to_numpy()
    return (float((escalated & real).sum() / real.sum()) if real.any() else None,
            float((~escalated & ~real).sum() / max((~real).sum(), 1)))


def agreement(model, counts, rows):
    """How often the checkpoint escalates exactly the alerts the analysts found real"""
    escalated, _ = checkpoint(model, counts, rows[FEATURES])
    return float((escalated == (rows[LABEL] != BENIGN).to_numpy()).mean())


def main(job=None):
    say(stage="verdicts", progress=0.02, message="Reading the verdicts of the analysts")
    with connect() as connection:
        read_back = verdicts_file.read_back(connection)
    if read_back:
        say(message=f"{read_back} alerts got their verdict back from {verdicts_file.PATH.name}")
    verdicts = verdict_rows()
    if len(verdicts) < MINIMUM_VERDICTS:
        count = len(verdicts)
        raise SystemExit(f"Only {count} verdict{'' if count == 1 else 's'} on alerts decided by the model: at least"
                         f" {MINIMUM_VERDICTS} are needed")
    real_verdicts = int((verdicts[LABEL] != BENIGN).sum())
    say(message=f"{len(verdicts)} verdicts kept ({real_verdicts} real attacks, {len(verdicts) - real_verdicts} not)")

    say(stage="data", progress=0.06, message="Reading the labelled alerts of CIC-IDS-2017")
    logs = load_logs(TRAINING_DB_PATH, FEATURES_TABLE)
    with sqlite3.connect(TRAINING_DB_PATH) as connection:
        days = pd.read_sql("SELECT day FROM labelled_alerts WHERE Label IS NOT NULL AND rule IS NULL", connection)["day"]
    x, y = logs[FEATURES], logs[LABEL]

    reference = {d["day"]: d for d in json.loads(EVALUATION_PATH.read_text())["unseen_days"]} if EVALUATION_PATH.exists() else {}
    day_names = sorted(days.unique())
    by_day, worse = {}, []
    for index, day in enumerate(day_names):
        say(stage="days", progress=0.1 + 0.6 * index / len(day_names), message=f"Testing on {day}, without training on it")
        test = (days == day).to_numpy()
        other_days = verdicts[verdicts["weekday"] != weekday_of(day)]
        train_x = pd.concat([x[~test], other_days[FEATURES]], ignore_index=True)
        train_y = pd.concat([y[~test], other_days[LABEL]], ignore_index=True)
        model, counts = train(train_x, train_y)
        recall, closed = rates(model, counts, x[test], y[test])
        if day not in reference:
            base_model, base_counts = train(x[~test], y[~test])
            base_recall, base_closed = rates(base_model, base_counts, x[test], y[test])
        else:
            base_recall, base_closed = reference[day]["real_escalated"], reference[day]["false_alarms_closed"]
        by_day[day] = {"real_escalated": recall, "false_alarms_closed": closed,
                       "reference_real_escalated": base_recall, "reference_false_alarms_closed": base_closed}
        if recall is not None and base_recall is not None and recall < base_recall - RECALL_TOLERANCE:
            worse.append(f"{day}: {recall:.1%} of the real alerts escalated instead of {base_recall:.1%}")
        if closed < base_closed - CLOSED_TOLERANCE:
            worse.append(f"{day}: {closed:.1%} of the false alarms closed instead of {base_closed:.1%}")

    say(stage="candidate", progress=0.75, message="Training the candidate on all the data")
    held = verdicts.sample(frac=HELD_OUT, random_state=RANDOM_STATE)
    kept = verdicts.drop(held.index)
    candidate, candidate_counts = train(pd.concat([x, kept[FEATURES]], ignore_index=True),
                                        pd.concat([y, kept[LABEL]], ignore_index=True))
    current = joblib.load(MODEL_PATH)
    current_counts = {int(k): v for k, v in json.loads(SIGNATURE_COUNTS_PATH.read_text()).items()}
    candidate_agrees = agreement(candidate, candidate_counts, held)
    current_agrees = agreement(current, current_counts, held)
    say(message=f"Agreement with the analysts on {len(held)} held-out verdicts: candidate {candidate_agrees:.1%},"
                f" current model {current_agrees:.1%}")
    if candidate_agrees < current_agrees:
        worse.append(f"agrees with the analysts on {candidate_agrees:.1%} of the held-out verdicts instead of {current_agrees:.1%}")

    promoted = not worse
    kept_as = None
    if promoted:
        say(stage="promotion", progress=0.9, message="The candidate passes the gate: it replaces the current model")
        HISTORY_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
        kept_as = str(HISTORY_DIR / f"alert_triage-{stamp}.joblib")
        shutil.copy2(MODEL_PATH, kept_as)
        shutil.copy2(SIGNATURE_COUNTS_PATH, HISTORY_DIR / f"alert_triage_signatures-{stamp}.json")
        joblib.dump(candidate, MODEL_PATH)
        SIGNATURE_COUNTS_PATH.write_text(json.dumps({str(k): int(v) for k, v in candidate_counts.items()}, indent=1))
    else:
        say(stage="promotion", progress=0.9, message="The candidate does not pass the gate: the current model stays")

    metrics = {"days": by_day, "held_out": len(held), "candidate_agreement": candidate_agrees,
               "current_agreement": current_agrees, "verdicts": len(verdicts), "real_verdicts": real_verdicts}
    reason = "passed every check" if promoted else "; ".join(worse)
    with connect() as connection:
        connection.execute(
            "INSERT INTO retrainings (job_id, created_at, verdicts, promoted, reason, metrics_json, kept_as)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            [job, datetime.now(timezone.utc).isoformat(timespec="seconds"), len(verdicts), int(promoted), reason,
             json.dumps(metrics), kept_as])
    say(stage="done", progress=1.0)
    say(result={"promoted": promoted, "reason": reason, **metrics})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Retrain the classifier of the triage with the verdicts of the analysts")
    parser.add_argument("--job", type=int, help="the job of the API that runs the retraining (backend/jobs.py)")
    np.random.seed(RANDOM_STATE)
    main(parser.parse_args().job)

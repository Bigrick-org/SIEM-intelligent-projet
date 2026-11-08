"""
Train the triage model on the labelled alerts, with the functions of train_threat_detection.py.

The model reads an alert of the SIEM (backend/alert_features.py) and gives the probability of each label:
BENIGN for a false alarm, or the CIC-IDS-2017 attack the alert belongs to. The probability that the alert is
real is 1 - P(BENIGN). The checkpoint of backend/triage.py then decides whether the alert is escalated.

Reads the alert_features table written by label_alerts.py. Writes, in models/:
  - alert_triage.joblib: the model used by the stream
  - alert_triage_signatures.json: how many alerts of each signature it was trained on (for the checkpoint)
  - alert_triage_scores.csv: precision and recall per label
  - alert_triage_confusion_matrix.png: real alerts and false alarms, as escalated or closed by the checkpoint
  - alert_triage_evaluation.json: the two evaluations below, shown on the triage page of the dashboard

It also prints the two evaluations (see Doc/flux-alertes.md):
  - on test alerts drawn at random, as train_threat_detection.py does. Optimistic: an attack raises bursts of
    near-identical alerts, so the test alerts have near-copies among the training ones.
  - on each day in turn, with a model trained on the other days. Each day of CIC-IDS-2017 has its own attacks,
    so this measures what the triage does with a kind of attack it has never seen.
"""

import json
import sqlite3

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder
from sklearn.utils.class_weight import compute_sample_weight

from backend.alert_features import CATEGORICAL_FEATURES
from backend.triage import BENIGN, ESCALATION_THRESHOLD, MODEL_PATH, SIGNATURE_COUNTS_PATH, escalation
from ml.confusion_matrix import plot_confusion_matrix
from ml.triage.label_alerts import TRAINING_DB_PATH
from ml.flows.train_threat_detection import (LABEL, RANDOM_STATE, fit_model, load_logs, save_model, save_scores, score_model,
                                    split_logs)

FEATURES_TABLE = "alert_features"
MODEL_NAME = "hist_gradient_boosting"
SCORES_PATH = MODEL_PATH.with_name("alert_triage_scores.csv")
CONFUSION_MATRIX_PATH = MODEL_PATH.with_name("alert_triage_confusion_matrix.png")
EVALUATION_PATH = MODEL_PATH.with_name("alert_triage_evaluation.json")


def new_model():
    """
    The classifier behind an encoder of the codes of names (CATEGORICAL_FEATURES): a tree has no business ordering
    them, so the model reads them as categories, and a code it never saw is a missing value. l2_regularization keeps
    the boosting from diverging under the balanced weights, where a rare attack weighs thousands of alerts; the early
    stopping of scikit-learn (on by itself above 10,000 alerts) keeps the iterations that help. Compared with
    LightGBM, XGBoost and CatBoost on the days held out: none did better (Doc/flux-alertes.md).
    """
    encoder = ColumnTransformer(
        [("categories", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=np.nan), CATEGORICAL_FEATURES)],
        remainder="passthrough")
    classifier = HistGradientBoostingClassifier(
        max_iter=200, l2_regularization=1.0, categorical_features=list(range(len(CATEGORICAL_FEATURES))),
        random_state=RANDOM_STATE)
    return Pipeline([("encode", encoder), ("classify", classifier)])


def checkpoint(model, signature_counts, x):
    """For each alert of x: True if the checkpoint escalates it, as backend/triage.py does in the stream"""
    classes = list(model.classes_)
    probabilities = model.predict_proba(x)
    attacks = [i for i, c in enumerate(classes) if c != BENIGN]
    confidence = 1.0 - probabilities[:, classes.index(BENIGN)]
    predicted = [classes[attacks[j]] for j in probabilities[:, attacks].argmax(axis=1)]
    times_seen = x["signature_id"].map(signature_counts).fillna(0).astype(int)
    return np.array([
        escalation(c, p, t, s) is not None
        for c, p, t, s in zip(confidence, predicted, times_seen, x["src_alerts"])
    ]), confidence


def print_thresholds(real, confidence):
    """What the model alone would do at a few thresholds, without the novelty and burst checks"""
    print("\nModel alone, threshold  escalated  real alerts escalated  false alarms escalated")
    for threshold in [0.5, 0.3, 0.1, 0.05, 0.01]:
        escalated = confidence >= threshold
        mark = "  <- ESCALATION_THRESHOLD" if threshold == ESCALATION_THRESHOLD else ""
        print(f"{threshold:22.2f}  {escalated.mean():9.1%}  {(escalated & real).sum() / max(real.sum(), 1):21.1%}"
              f"  {(escalated & ~real).sum() / max((~real).sum(), 1):22.1%}{mark}")


def evaluate_unseen_days(logs):
    """Train on all the days but one and test on that one, for each day. Return one dict per day."""
    with sqlite3.connect(TRAINING_DB_PATH) as connection:
        days = pd.read_sql("SELECT day, Label FROM labelled_alerts WHERE Label IS NOT NULL AND rule IS NULL",
                           connection)
    # label_alerts.py writes the rows of both tables in the same order
    assert (days[LABEL].to_numpy() == logs[LABEL].to_numpy()).all()
    x, y = logs.drop(columns=[LABEL]), logs[LABEL]
    print("\nEach day tested with a model trained on the other days:")
    print(f"{'day':24s} {'alerts':>7s} {'real':>6s}  {'real escalated':>14s}  {'false alarms closed':>19s}  attacks")
    results = []
    for day in sorted(days["day"].unique()):
        test = (days["day"] == day).to_numpy()
        model = new_model()
        fit_model(MODEL_NAME, model, x[~test], y[~test], compute_sample_weight("balanced", y[~test]))
        counts = x[~test]["signature_id"].value_counts().to_dict()
        escalated, _ = checkpoint(model, counts, x[test])
        real = (y[test] != BENIGN).to_numpy()
        caught = f"{(escalated & real).sum() / real.sum():.1%}" if real.any() else "-"
        closed = (~escalated & ~real).sum() / max((~real).sum(), 1)
        attacks = ", ".join(sorted(set(y[test]) - {BENIGN})) or "none"
        print(f"{day:24s} {test.sum():7d} {real.sum():6d}  {caught:>14s}  {closed:19.1%}  {attacks}")
        results.append({
            "day": day, "alerts": int(test.sum()), "real": int(real.sum()),
            "real_escalated": float((escalated & real).sum() / real.sum()) if real.any() else None,
            "false_alarms_closed": float(closed), "attacks": sorted(set(y[test]) - {BENIGN}),
        })
    return results


def main():
    logs = load_logs(TRAINING_DB_PATH, FEATURES_TABLE)
    print(f"{len(logs)} alerts, {logs.shape[1] - 1} features")

    x_train, x_test, y_train, y_test = split_logs(logs)
    sample_weight = compute_sample_weight(class_weight="balanced", y=y_train)
    model = new_model()
    fit_model(MODEL_NAME, model, x_train, y_train, sample_weight)
    signature_counts = x_train["signature_id"].value_counts().to_dict()

    # The decision of the checkpoint on the test alerts
    escalated, confidence = checkpoint(model, signature_counts, x_test)
    real = (y_test != BENIGN).to_numpy()
    binary_true = np.where(real, "ATTACK", "BENIGN")
    binary_pred = np.where(escalated, "ATTACK", "BENIGN")
    plot_confusion_matrix(binary_true, binary_pred, ["BENIGN", "ATTACK"], (binary_true == binary_pred).mean(),
                          fname=str(CONFUSION_MATRIX_PATH))
    print_thresholds(real, confidence)
    print(f"\nCheckpoint (model, new signatures, bursts): {escalated.mean():.1%} escalated, "
          f"{(escalated & real).sum() / real.sum():.1%} of the real alerts, "
          f"{(~escalated & ~real).sum() / (~real).sum():.1%} of the false alarms closed")

    save_model(model, MODEL_PATH)
    SIGNATURE_COUNTS_PATH.write_text(json.dumps({str(k): int(v) for k, v in signature_counts.items()}, indent=1))
    save_scores(score_model(MODEL_NAME, model, x_test, y_test), SCORES_PATH)

    days = evaluate_unseen_days(logs)
    EVALUATION_PATH.write_text(json.dumps({
        "random_test": {
            "alerts": int(len(x_test)),
            "real_escalated": float((escalated & real).sum() / real.sum()),
            "false_alarms_closed": float((~escalated & ~real).sum() / (~real).sum()),
        },
        "unseen_days": days,
    }, indent=1))


if __name__ == "__main__":
    main()

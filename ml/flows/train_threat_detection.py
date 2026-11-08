"""
Train a CIC-IDS-2017 threat detector from the SQLite flows table.

The table is created by build_dataset.py. Each row is one flow. The Label
column is the class: BENIGN or the attack name.

Reference : Attack Detection with CIC-IDS-2017
            https://www.kaggle.com/code/piyush295/attack-detection-with-cic-ids-2017
            https://www.kaggle.com/code/piyush295/attack-detection-with-cic-ids-2017/notebook
"""

import sqlite3
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.utils.class_weight import compute_sample_weight

from ml.confusion_matrix import plot_confusion_matrix

from ml.flows.build_dataset import BASE_DIR, DB_PATH, TABLE_NAME, normalize_labels
from ml.flows.labelled_xgboost import LabelledXGBClassifier

LABEL = "Label"
MODEL_PATH = BASE_DIR / "models" / "threat_detector.joblib"
# The scores are kept with the code (models/ is not versioned): the team reads them without retraining
SCORES_PATH = BASE_DIR / "ml" / "flows" / "model_scores.csv"
RANDOM_STATE = 42


def load_logs(db_path=DB_PATH, table_name=TABLE_NAME):
    db_path = Path(db_path)
    if not db_path.is_file():
        raise FileNotFoundError(
            f"{db_path} was not found. Run build_dataset.py to build it."
        )
    with sqlite3.connect(db_path) as connection:
        # In chunks: the rows of a whole table are first held as Python objects, several times their final size
        logs = pd.concat(pd.read_sql_query(f'SELECT * FROM "{table_name}"', connection, chunksize=200_000),
                         ignore_index=True)
    if LABEL not in logs.columns:
        raise ValueError(f"The {table_name} table has no {LABEL} column.")
    # A table built by the old read_csv.py still has "Web Attack � XSS".
    # The labels are cleaned again so the model always predicts the names the dashboard uses.
    logs[LABEL] = normalize_labels(logs[LABEL])
    return logs

# Keep only the classes with at least 2 logs
def trainable_logs(logs):
    counts = logs[LABEL].value_counts()
    kept = counts[counts >= 2].index
    rare = counts[counts < 2]
    if not rare.empty:
        print("Skipped classes with fewer than 2 logs:")
        print(rare.to_string())
    return logs[logs[LABEL].isin(kept)].copy()


# Split the logs into training and test sets
def split_logs(logs):
    logs = trainable_logs(logs)
    features = logs.drop(columns=[LABEL])
    labels = logs[LABEL]
    return train_test_split(
        features,
        labels,
        test_size=0.2,
        random_state=RANDOM_STATE,
        stratify=labels,
    )


def fit_model(name, model, x_train, y_train, sample_weight):
    # The random forest is balanced by its class_weight instead of the sample weights
    if name == "random_forest":
        model.fit(x_train, y_train)
    elif isinstance(model, Pipeline):
        # The weights go to the last step, the classifier (ml/triage/train_alert_triage.py puts an encoder before it)
        model.fit(x_train, y_train, **{f"{model.steps[-1][0]}__sample_weight": sample_weight})
    else:
        model.fit(x_train, y_train, sample_weight=sample_weight)
    return model


def score_model(name, model, x_test, y_test):
    predictions = model.predict(x_test)
    print(f"\n{name}")
    print(classification_report(y_test, predictions, zero_division=0))
    report = classification_report(
        y_test, predictions, zero_division=0, output_dict=True
    )
    summary = {
        "accuracy": accuracy_score(y_test, predictions),
        "macro_f1": f1_score(y_test, predictions, average="macro", zero_division=0),
        "weighted_f1": f1_score(
            y_test, predictions, average="weighted", zero_division=0
        ),
    }
    rows = []
    for label, metrics in report.items():
        if label == "accuracy":
            continue
        rows.append(
            {
                "model": name,
                "label": label,
                "precision": metrics["precision"],
                "recall": metrics["recall"],
                "f1-score": metrics["f1-score"],
                "support": metrics["support"],
                **summary,
            }
        )
    return rows


def save_scores(rows, path=SCORES_PATH):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    frame = pd.DataFrame(rows)
    metric_columns = frame.select_dtypes(include="number").columns.difference(["support"])
    frame[metric_columns] = frame[metric_columns].round(2)
    frame["support"] = frame["support"].round().astype(int)
    frame.to_csv(path, index=False, sep=";", decimal=",", float_format="%.2f")
    print(f"Saved scores to {path}")


def save_model(model, path=MODEL_PATH):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, path)
    print(f"Saved model to {path}")


def main():
    logs = load_logs()
    print(f"{len(logs)} rows, {logs.shape[1] - 1} features")

    x_train, x_test, y_train, y_test = split_logs(logs)
    sample_weight = compute_sample_weight(class_weight="balanced", y=y_train)
    scores = []
    model_name = "xgboost"
    # XGBoost rather than HistGradientBoostingClassifier: on the same split, macro F1 0.915 instead of 0.889, and
    # 0.11 % of the BENIGN flows flagged instead of 0.17 % (Doc/nettoyage-et-evaluation.md). With the balanced weights
    # a rare attack weighs up to 15,000 times a BENIGN flow, and a boosting without l2 regularization (LightGBM,
    # HistGradientBoosting as it comes) falls apart after about 50 rounds; XGBoost regularizes by default.
    model = LabelledXGBClassifier(n_estimators=200, random_state=RANDOM_STATE)
    fit_model(model_name, model, x_train, y_train, sample_weight)
    y_pred = model.predict(x_test)
 
    # Keep BENIGN and change  all others to ATTACK
    binary_true = np.where(y_test == "BENIGN", "BENIGN", "ATTACK")
    binary_pred = np.where(y_pred == "BENIGN", "BENIGN", "ATTACK")
    plot_confusion_matrix(
        binary_true, 
        binary_pred, 
        ["BENIGN", "ATTACK"], 
        accuracy_score(binary_true, binary_pred)
    )

    save_model(model,MODEL_PATH.with_name(f"threat_detector_{model_name}.joblib"))
    scores.extend(score_model(model_name, model, x_test, y_test))

    model_name = "random_forest"
    model = RandomForestClassifier(
            n_estimators=100,
            max_depth=20,
            n_jobs=-1,
            class_weight="balanced_subsample",
            random_state=RANDOM_STATE,
        )
    fit_model(model_name, model, x_train, y_train, sample_weight)
    save_model(model,MODEL_PATH.with_name(f"threat_detector_{model_name}.joblib"))
    scores.extend(score_model(model_name, model, x_test, y_test))
    save_scores(scores)
   


if __name__ == "__main__":
    main()

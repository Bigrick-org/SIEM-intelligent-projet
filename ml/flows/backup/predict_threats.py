"""Score flows with the saved threat detector.

The model is models/threat_detector_hist_gradient_boosting.joblib, trained by
train_threat_detection.py.
Each row needs the same feature columns used in training. Label is optional:
when it is present it is printed beside the prediction and is not used as a feature.
"""

import sqlite3

import joblib
import pandas as pd

from ml.flows.build_dataset import DB_PATH, TABLE_NAME
from ml.flows.train_threat_detection import LABEL, MODEL_PATH

# Rows read from the database when this file is run directly.
SAMPLE_LIMIT = 5


def load_model(path=MODEL_PATH):
    return joblib.load(path)


def predict_logs(model, logs):
    features = logs.drop(columns=[LABEL], errors="ignore")
    return model.predict(features)


# Example how to use model hist_gradient_boosting to predict the threats
def main():
    model_name = "hist_gradient_boosting"
    model = load_model( MODEL_PATH.with_name(f"threat_detector_{model_name}.joblib"))
    with sqlite3.connect(DB_PATH) as connection:
        logs = pd.read_sql_query(
            f'SELECT * FROM "{TABLE_NAME}" LIMIT {SAMPLE_LIMIT}',
            connection,
        )
    predicted = predict_logs(model, logs)
    for true_label, prediction in zip(logs[LABEL], predicted):
        print(f"{true_label} -> {prediction}")


if __name__ == "__main__":
    main()

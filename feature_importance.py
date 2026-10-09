"""Score flows with the saved threat detector.

The model is models/threat_detector.joblib, trained by train_threat_detection.py.
Each row needs the same feature columns used in training. Label is optional:
when it is present it is printed beside the prediction and is not used as a feature.
"""

import sqlite3

import joblib
import pandas as pd

from build_dataset import DB_PATH, TABLE_NAME
from train_threat_detection import LABEL, MODEL_PATH

# Rows read from the database when this file is run directly.
SAMPLE_LIMIT = 5


def load_model(path=MODEL_PATH):
    return joblib.load(path)


def predict_logs(model, logs):
    features = logs.drop(columns=[LABEL], errors="ignore")
    return model.predict(features)


def main():
    model_name = "random_forest"
    model = load_model( MODEL_PATH.with_name(f"threat_detector_{model_name}.joblib"))
    importance = pd.Series(model.feature_importances_, index=model.feature_names_in_).sort_values()
    print(importance.tail(15))
    


if __name__ == "__main__":
    main()

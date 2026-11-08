"""Print the 15 features the saved Random Forest relies on most.

The model is models/threat_detector_random_forest.joblib, trained by
train_threat_detection.py.
"""

import joblib
import pandas as pd

from ml.flows.train_threat_detection import LABEL, MODEL_PATH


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

"""Split the cleaned CIC-IDS-2017 table into a training set and a test set.

Every script that trains or evaluates a model should call load_train_test(),
so that every member of the team works with the same split.
The choices made here are described in Doc/nettoyage-et-evaluation.md.
"""

import sqlite3

import pandas as pd
from sklearn.model_selection import train_test_split

from ml.flows.build_dataset import DB_PATH, TABLE_NAME

TARGET_COLUMN = "Label"

# Columns kept in the table for the analyst but hidden from the model.
# With Destination Port a model can learn "port 21 means FTP-Patator" instead of the behaviour of the flow.
NON_FEATURE_COLUMNS = [
    "Destination Port",
]

TEST_SIZE = 0.2
RANDOM_STATE = 42


def load_logs(db_path=DB_PATH, table_name=TABLE_NAME):
    """
    Read the cleaned table written by build_dataset.py
    """
    with sqlite3.connect(db_path) as connection:
        return pd.read_sql(f'SELECT * FROM "{table_name}"', connection)


def load_train_test(db_path=DB_PATH, test_size=TEST_SIZE, random_state=RANDOM_STATE):
    """
    Return X_train, X_test, y_train, y_test.
    The split is stratified: each class keeps the same share in both sets.
    """
    df = load_logs(db_path)
    y = df[TARGET_COLUMN]
    X = df.drop(columns=[TARGET_COLUMN] + NON_FEATURE_COLUMNS)
    return train_test_split(
        X,
        y,
        test_size=test_size,
        random_state=random_state,
        stratify=y,
    )


if __name__ == "__main__":
    X_train, X_test, y_train, y_test = load_train_test()
    print(f"Features: {X_train.shape[1]}")
    print(f"Training rows: {len(X_train)}")
    print(f"Test rows: {len(X_test)}")

    counts = pd.DataFrame({
        "train": y_train.value_counts(),
        "test": y_test.value_counts(),
    }).fillna(0).astype(int).sort_values("train", ascending=False)
    print("\nRows per class:")
    print(counts.to_string())

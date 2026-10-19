'''
Build the cleaned CIC-IDS-2017 dataset from the raw CSV files.

The cleaning steps are described in Doc/nettoyage-et-evaluation.md.

Reference : Attack Detection with CIC-IDS-2017
            https://www.kaggle.com/code/piyush295/attack-detection-with-cic-ids-2017

'''

import sqlite3
from pathlib import Path

import pandas as pd
import numpy as np
import time

# The folder of the project: this file is in ml/flows/
BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data" / "CIC-IDS-2017"
DB_PATH = BASE_DIR / "data" / "cic_ids_2017.sqlite"
CSV_PATH = BASE_DIR / "data" / "cic_ids_2017_nettoye.csv"
TABLE_NAME = "logs"

# The 13 columns the feature-relevance note says to drop.
# See Doc/CIC-IDS-2017-pertinence-colonnes.md.
IRRELEVANT_COLUMNS = [
    "Bwd PSH Flags",
    "Bwd URG Flags",
    "Fwd Avg Bytes/Bulk",
    "Fwd Avg Packets/Bulk",
    "Fwd Avg Bulk Rate",
    "Bwd Avg Bytes/Bulk",
    "Bwd Avg Packets/Bulk",
    "Bwd Avg Bulk Rate",
    "Fwd Header Length.1",
    "Subflow Fwd Packets",
    "Subflow Bwd Packets",
    "Subflow Fwd Bytes",
    "Avg Fwd Segment Size",
]

def find_files(data_dir):
    return sorted(Path(data_dir).glob("*.csv"))

def read_raw_csv(file, columns=None):
    """
    Read one raw CSV file and strip the spaces around the column names.
    columns: read only these columns (names without their spaces), to save memory.
    One file of GeneratedLabelledFlows is in Windows-1252 rather than UTF-8: it is read as such.
    """
    usecols = (lambda name: name.strip() in columns) if columns else None
    try:
        data = pd.read_csv(file, low_memory=False, usecols=usecols)
    except UnicodeDecodeError:
        data = pd.read_csv(file, low_memory=False, usecols=usecols, encoding="cp1252")
    data.columns = data.columns.str.strip()
    return data

def drop_invalid_rows(df):
    """
    Drop the rows that contain inf, -inf or NaN
    """
    return df.replace([np.inf, -np.inf], np.nan).dropna()

def normalize_labels(labels):
    """
    Strip the spaces around each label and replace the unreadable character
    of the Web Attack labels by a hyphen: "Web Attack - Brute Force"
    """
    return labels.str.strip().str.replace(r"\s*[^\x00-\x7F]+\s*", " - ", regex=True)

def drop_irrelevant_columns(df):
    """
    Drop irrelavant columns if they exist
    """
    present = [column for column in IRRELEVANT_COLUMNS if column in df.columns]
    return df.drop(columns=present)

def save_to_sqlite(df, db_path=DB_PATH, table_name=TABLE_NAME):
    """
    Save the DataFrame to a SQLite database
    """
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as connection:
        df.to_sql(
            table_name,
            connection,
            if_exists="replace",
            index=False,
            chunksize=50_000,
        )
    print(f"Saved {len(df)} rows to {db_path} table {table_name}")

def save_to_csv(df, csv_path=CSV_PATH):
    """
    Save the DataFrame to a CSV file
    """
    csv_path = Path(csv_path)
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(csv_path, index=False)
    print(f"Saved {len(df)} rows to {csv_path}")

def read_all_csv(data_dir=DATA_DIR):
    files = find_files(data_dir)
    if not files:
        raise FileNotFoundError(f"No CSV files in {data_dir}")

    # Assemble all the files into a single DataFrame
    df = pd.concat([read_raw_csv(file) for file in files], ignore_index=True)
    print(f"Raw rows: {len(df)}")

    before = len(df)
    df = drop_invalid_rows(df)
    print(f"Rows with inf or NaN removed: {before - len(df)}")

    df["Label"] = normalize_labels(df["Label"])
    df = drop_irrelevant_columns(df)

    # Identical flows would end up in both the training set and the test set.
    # Checked after columns are dropped, so two rows that only differed in a dropped column count.
    before = len(df)
    df = df.drop_duplicates(ignore_index=True)
    print(f"Duplicate rows removed: {before - len(df)}")

    total = len(df)
    print("\nAttack types present:")
    for attack, nb in df["Label"].value_counts().items():
        percentage = (nb / total) * 100
        print(f"{attack}: {nb} on {total} ({percentage:.2f} %)")

    return df

if __name__ == "__main__":
    print("Reading CSV files...")
    df = read_all_csv()
    print(f"{len(df)} rows, {len(df.columns)} columns")
    print("Saving to SQLite database...")
    start = time.time()
    save_to_sqlite(df)
    fin = time.time()
    print(f"SQLite database saved in {(fin - start):.1f} seconds")
    print("Saving to CSV...")
    start = time.time()
    save_to_csv(df)
    fin = time.time()
    print(f"CSV file saved in {(fin - start):.1f} seconds")
    print("Done!")
